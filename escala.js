import { db } from "./firebase-config.js";
import { exigirLogin, sair } from "./auth.js";
import { initPerfil } from "./perfil.js";
import { aplicarModoVisitante } from "./visitante.js";
import { iniciarMenuMais } from "./menu-mais.js";
import { confirmarExclusao } from "./confirm.js";
import { registrarAtividade } from "./atividade.js";
import { botoesStatusHTML, ligarBotoesStatus } from "./escala-status.js";
import { dispararNotificacao } from "./notificar.js";
import {
  collection, query, where, orderBy, onSnapshot,
  addDoc, updateDoc, deleteDoc, doc, serverTimestamp, Timestamp,
  setDoc, getDoc, getDocs
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const MESES = ["janeiro","fevereiro","março","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
const DIAS_LONGO = ["Domingo","Segunda-feira","Terça-feira","Quarta-feira","Quinta-feira","Sexta-feira","Sábado"];

let usuarioAtual = null;
let filtro = "todas"; // "minhas" | "todas"
const norm = (s) => (s || "").toString().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
function ehMinha(pessoa, nomeUsuario) {
  const p = norm(pessoa), u = norm(nomeUsuario);
  if (!p || !u) return false;
  return p === u || (p.split(/\s+/)[0] === u.split(/\s+/)[0] && p.split(/\s+/).length === 1);
}
let mesAtual = new Date();
mesAtual.setDate(1);
let escalasPorDia = new Map(); // "YYYY-MM-DD" -> [{id, funcao, pessoa}]
let cultosDisponiveis = [];
let escalaParaVincular = null;
let diaSelecionado = null; // Date do dia aberto no modal

const calendarGrid = document.getElementById("calendarGrid");
const monthLabel = document.getElementById("monthLabel");

function escapeHtml(texto) {
  if (!texto) return "";
  const div = document.createElement("div");
  div.textContent = texto;
  return div.innerHTML;
}

function chaveDia(d) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}

iniciarMenuMais();
exigirLogin((usuario) => {
  usuarioAtual = usuario;
  filtro = usuario.papel === "membro" ? "minhas" : "todas";
  aplicarFiltroUI();
  initPerfil(usuario);
  aplicarModoVisitante(usuario);
  carregarEscalaDoMes();
  carregarCultosDisponiveis();
  marcarVisita();
  carregarRotacoes();
});

document.getElementById("logoutBtn").addEventListener("click", sair);

document.getElementById("prevMonth").addEventListener("click", () => {
  mesAtual.setMonth(mesAtual.getMonth() - 1);
  carregarEscalaDoMes();
});
document.getElementById("nextMonth").addEventListener("click", () => {
  mesAtual.setMonth(mesAtual.getMonth() + 1);
  carregarEscalaDoMes();
});

// ADICIONE AQUI
function mostrarToast(mensagem) {
  // Cria o overlay
  const overlay = document.createElement("div");
  overlay.style.cssText = `
    position: fixed;
    left: 16px;
    right: 16px;
    bottom: calc(84px + env(safe-area-inset-bottom));
    background: transparent;
    z-index: 55;
    display: flex;
    align-items: flex-end;
    justify-content: center;
    padding: 0;
    pointer-events: none;
  `;
  
  // Cria o card
  const card = document.createElement("div");
  card.style.cssText = `
    background: #1B1F2A;
    border: 1px solid #333a49;
    border-radius: 16px;
    padding: 24px 20px;
    max-width: 340px;
    width: 100%;
    text-align: center;
    box-shadow: 0 20px 40px rgba(0,0,0,0.6);
    animation: modalPop 0.25s cubic-bezier(0.2, 0.8, 0.2, 1);
    font-family: 'Inter', sans-serif;
    pointer-events: auto;
  `;
  
  card.innerHTML = `
    <div style="font-size:32px; margin-bottom:12px;">${mensagem.includes("✅") ? "✅" : "⚠️"}</div>
    <div style="color:#F5F6F8; font-size:14px; font-weight:600; line-height:1.5;">${mensagem}</div>
    <button style="
      margin-top:16px;
      background: linear-gradient(135deg, #FFC454, #FFB020);
      border: none;
      border-radius: 8px;
      padding: 10px 24px;
      color: #17130A;
      font-weight: 700;
      font-size: 14px;
      cursor: pointer;
      font-family: 'Inter', sans-serif;
    ">OK</button>
  `;
  
  overlay.appendChild(card);
  document.body.appendChild(overlay);
  
  // Fecha ao clicar no OK ou no overlay
  const fechar = () => {
    overlay.style.opacity = "0";
    overlay.style.transition = "opacity 0.2s ease";
    setTimeout(() => overlay.remove(), 200);
  };
  
  card.querySelector("button").addEventListener("click", fechar);
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) fechar();
  });
  
  // Fecha automaticamente após 3 segundos
  setTimeout(fechar, 7000);
}

function atualizarLabelMes() {
  monthLabel.textContent = `${MESES[mesAtual.getMonth()]} ${mesAtual.getFullYear()}`;
}

let unsubscribe = null;

function carregarEscalaDoMes() {
  atualizarLabelMes();
  const inicio = new Date(mesAtual.getFullYear(), mesAtual.getMonth(), 1);
  const fim = new Date(mesAtual.getFullYear(), mesAtual.getMonth() + 1, 1);

  const q = query(
    collection(db, "escalas"),
    where("data", ">=", Timestamp.fromDate(inicio)),
    where("data", "<", Timestamp.fromDate(fim)),
    orderBy("data", "asc")
  );

  if (unsubscribe) unsubscribe();
  unsubscribe = onSnapshot(q, (snapshot) => {
    escalasPorDia.clear();
    snapshot.docs.forEach((docSnap) => {
      const d = docSnap.data();
      const dia = d.data.toDate();
      const chave = chaveDia(dia);
      if (!escalasPorDia.has(chave)) escalasPorDia.set(chave, []);
      escalasPorDia.get(chave).push({ id: docSnap.id, ...d });
    });
    renderCalendario();
    renderListaMes();
    if (diaSelecionado) renderModalDia(diaSelecionado);
  }, (erro) => console.error("Erro ao carregar escala:", erro));
}

const MESES_ABR = ["JAN","FEV","MAR","ABR","MAI","JUN","JUL","AGO","SET","OUT","NOV","DEZ"];
function aplicarFiltroUI() {
  document.querySelectorAll("#filtroEscala .seg-btn").forEach((b) => { const on = b.dataset.filtro === filtro; b.classList.toggle("ativo", on); b.setAttribute("aria-selected", on); });
  const t = document.getElementById("tituloLista"); if (t) t.textContent = filtro === "minhas" ? "Minhas escalas neste mês" : "Neste mês";
}
document.getElementById("filtroEscala")?.addEventListener("click", (e) => {
  const b = e.target.closest("[data-filtro]"); if (!b) return;
  filtro = b.dataset.filtro; aplicarFiltroUI(); renderListaMes();
});

function renderListaMes() {
  const container = document.getElementById("listaEscalaMes");
  const empty = document.getElementById("emptyStateMes");
  container.innerHTML = "";

  const hojeChave = chaveDia(new Date());
  const chavesOrdenadas = [...escalasPorDia.keys()].sort();
  let mostrou = 0;

  chavesOrdenadas.forEach((chave) => {
    const todos = escalasPorDia.get(chave);
    const itens = filtro === "minhas" ? todos.filter((it) => ehMinha(it.pessoa, usuarioAtual?.nome)) : todos;
    if (!itens.length) return;
    mostrou++;
    const dataObj = todos[0].data.toDate();

    const bloco = document.createElement("div");
    bloco.className = `escala-dia ${chave === hojeChave ? "hoje" : ""}`;
    bloco.innerHTML = `
      <div class="esc-data"><small>${DIAS_LONGO[dataObj.getDay()].slice(0,3).toUpperCase()}</small><b>${String(dataObj.getDate()).padStart(2,"0")}</b><small>${MESES_ABR[dataObj.getMonth()]}</small></div>
      <div class="esc-corpo">
        <div class="escala-dia-header">${DIAS_LONGO[dataObj.getDay()]}${chave === hojeChave ? " · hoje" : ""}</div>
        ${itens.map((item) => `
        <div class="escala-item ${ehMinha(item.pessoa, usuarioAtual?.nome) ? "minha" : ""}">
          <div class="escala-quem"><span class="escala-funcao-tag">${escapeHtml(item.funcao)}</span><span class="escala-pessoa">${escapeHtml(item.pessoa)}</span></div>
          <div class="escala-acoes">${botoesStatusHTML(item)}${(!item.cultoId || !item.departamentoId) ? `<button class="escala-link" data-vincular="${item.id}" type="button">Vincular ao culto</button>` : `<small class="escala-vinculada">${escapeHtml(item.cultoTipo || "Culto vinculado")}</small>`}<button class="escala-del" data-id="${item.id}" title="Remover" aria-label="Remover">✕</button></div>
        </div>`).join("")}
      </div>`;
    container.appendChild(bloco);
  });

  empty.style.display = mostrou ? "none" : "block";
  empty.querySelector("p").textContent = filtro === "minhas" ? "Você não está escalado neste mês. Veja a aba Todas pra conferir a escala completa." : "Nenhuma escala cadastrada nesse mês ainda.";
  if (!mostrou) return;

  ligarBotoesStatus(container, usuarioAtual, (id) => [...escalasPorDia.values()].flat().find((x) => x.id === id));

  container.querySelectorAll("[data-vincular]").forEach((btn) => btn.addEventListener("click", () => abrirVinculacaoEscala(btn.dataset.vincular)));

  container.querySelectorAll(".escala-del").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const confirmar = await confirmarExclusao("Remover essa pessoa da escala desse dia?");
      if (!confirmar) return;
      await deleteDoc(doc(db, "escalas", btn.dataset.id));
    });
  });
}

async function toggleConfirmacao(id, jaConfirmado) {
  await updateDoc(doc(db, "escalas", id), {
    confirmado: !jaConfirmado,
    confirmadoEm: !jaConfirmado ? serverTimestamp() : null,
    atualizadoEm: serverTimestamp()
  });

  if (!jaConfirmado) {
    const item = [...escalasPorDia.values()].flat().find((it) => it.id === id);
    if (item) registrarAtividade(usuarioAtual, `confirmou presença em ${item.funcao} (${item.pessoa})`);
  }
}

function renderCalendario() {
  calendarGrid.innerHTML = "";
  const ano = mesAtual.getFullYear();
  const mes = mesAtual.getMonth();
  const primeiroDiaSemana = new Date(ano, mes, 1).getDay();
  const totalDias = new Date(ano, mes + 1, 0).getDate();
  const hoje = new Date();

  for (let i = 0; i < primeiroDiaSemana; i++) {
    const vazio = document.createElement("div");
    vazio.className = "cal-day vazio";
    calendarGrid.appendChild(vazio);
  }

  for (let dia = 1; dia <= totalDias; dia++) {
    const dataObj = new Date(ano, mes, dia);
    const chave = chaveDia(dataObj);
    const itens = escalasPorDia.get(chave) || [];
    const isHoje = chaveDia(hoje) === chave;

    const celula = document.createElement("div");
    celula.className = `cal-day ${itens.length ? "tem-culto" : ""} ${isHoje ? "hoje" : ""}`;
    celula.style.animationDelay = `${dia * 0.01}s`;

    const nomesVisiveis = itens.slice(0, 2);
    const resto = itens.length - nomesVisiveis.length;

    celula.innerHTML = `
      <div class="cal-day-num">${dia}</div>
      <div class="cal-day-nomes">
        ${nomesVisiveis.map(it => `<div class="cal-day-nome">${escapeHtml(it.pessoa)}</div>`).join("")}
        ${resto > 0 ? `<div class="cal-day-mais">+${resto}</div>` : ""}
      </div>
    `;
    celula.addEventListener("click", () => abrirModalDia(dataObj));
    calendarGrid.appendChild(celula);
  }
}

// ---------- Modal de detalhe do dia ----------
const diaModalOverlay = document.getElementById("diaModalOverlay");
const diaModalTitle = document.getElementById("diaModalTitle");
const diaModalLista = document.getElementById("diaModalLista");

function abrirModalDia(dataObj) {
  diaSelecionado = dataObj;
  renderModalDia(dataObj);
  diaModalOverlay.classList.add("active");
}

function renderModalDia(dataObj) {
  const chave = chaveDia(dataObj);
  const itens = escalasPorDia.get(chave) || [];
  diaModalTitle.textContent = `${DIAS_LONGO[dataObj.getDay()]}, ${String(dataObj.getDate()).padStart(2,"0")}/${String(dataObj.getMonth()+1).padStart(2,"0")}`;

  diaModalLista.innerHTML = itens.length === 0
    ? `<p style="color:var(--text-faint); font-size:13px;">Ninguém escalado ainda pra esse dia.</p>`
    : itens.map(it => `
        <div class="dia-item">
          <span class="escala-funcao-tag">${escapeHtml(it.funcao)}</span>
          <span class="escala-pessoa">${escapeHtml(it.pessoa)}</span>
          ${botoesStatusHTML(it)}
          ${(!it.cultoId || !it.departamentoId) ? `<button class="escala-link" data-vincular="${it.id}" type="button">Vincular ao culto</button>` : `<small class="escala-vinculada">${escapeHtml(it.cultoTipo || "Culto vinculado")}</small>`}
          <button class="escala-del" data-id="${it.id}" title="Remover">✕</button>
        </div>
      `).join("");

  ligarBotoesStatus(diaModalLista, usuarioAtual, (id) => [...escalasPorDia.values()].flat().find((x) => x.id === id));

  diaModalLista.querySelectorAll("[data-vincular]").forEach((btn) => btn.addEventListener("click", () => abrirVinculacaoEscala(btn.dataset.vincular)));

  diaModalLista.querySelectorAll(".escala-del").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const confirmar = await confirmarExclusao("Remover essa pessoa da escala desse dia?");
      if (!confirmar) return;
      await deleteDoc(doc(db, "escalas", btn.dataset.id));
    });
  });
}

diaModalOverlay.addEventListener("click", (e) => {
  if (e.target === diaModalOverlay) fecharModalDia();
});

function fecharModalDia() {
  diaModalOverlay.classList.remove("active");
  diaSelecionado = null;
}

document.getElementById("diaAddBtn").addEventListener("click", () => {
  const dataInput = document.getElementById("eData");
  if (diaSelecionado) {
    dataInput.value = chaveDia(diaSelecionado);
  }
  const cultoSelect = document.getElementById("eCulto"); if (cultoSelect) cultoSelect.value = "";
  modalOverlay.classList.add("active");
});

// ---------- Modal: nova escala ----------
const modalOverlay = document.getElementById("modalOverlay");
const escalaForm = document.getElementById("escalaForm");
const vincularOverlay = document.getElementById("vincularEscalaOverlay");
function abrirVinculacaoEscala(id) {
  if (!cultosDisponiveis.length) { mostrarToast("⚠️ Não há cultos carregados para vincular. Confira se existem cultos cadastrados neste mês."); return; }
  escalaParaVincular = id;
  const campo = document.getElementById("vincularCultoSelect");
  const item = [...escalasPorDia.values()].flat().find((x) => x.id === id);
  const dataItem = item?.data?.toDate?.();
  campo.innerHTML = '<option value="">Selecione o culto</option>' + cultosDisponiveis.map((c) => {
    const d = c.data?.toDate?.(); const data = d ? d.toLocaleDateString("pt-BR", { day:"2-digit", month:"2-digit" }) : "Data";
    const nome = c.tipo || c.nome || "Culto"; const dep = c.departamentoNome ? ` · ${c.departamentoNome}` : " · Geral";
    const selecionado = item?.cultoId === c.id ? "selected" : "";
    return `<option value="${escapeHtml(c.id)}" ${selecionado}>${escapeHtml(data + " · " + nome + dep)}</option>`;
  }).join("");
  if (!cultosDisponiveis.length) campo.innerHTML = '<option value="">Nenhum culto encontrado a partir deste mês</option>';
  vincularOverlay.classList.add("active");
}
document.getElementById("cancelVincularEscala")?.addEventListener("click", () => { vincularOverlay.classList.remove("active"); escalaParaVincular = null; });
vincularOverlay?.addEventListener("click", (e) => { if (e.target === vincularOverlay) { vincularOverlay.classList.remove("active"); escalaParaVincular = null; } });
document.getElementById("salvarVincularEscala")?.addEventListener("click", async () => {
  const cultoId = document.getElementById("vincularCultoSelect").value;
  const culto = cultosDisponiveis.find((x) => x.id === cultoId);
  if (!escalaParaVincular || !culto?.data?.toDate) { mostrarToast("⚠️ Selecione um culto válido."); return; }
  const botao = document.getElementById("salvarVincularEscala"); botao.disabled = true; botao.textContent = "Vinculando…";
  try {
    await updateDoc(doc(db, "escalas", escalaParaVincular), { cultoId: culto.id, departamentoId: culto.departamentoId || "", cultoTipo: culto.tipo || null, data: Timestamp.fromDate(culto.data.toDate()), atualizadoEm: serverTimestamp() });
    mostrarToast("✅ Escala vinculada ao culto."); vincularOverlay.classList.remove("active"); escalaParaVincular = null;
  } catch (e) { console.error("Erro ao vincular escala:", e); mostrarToast("⚠️ Não foi possível vincular. Confira as permissões."); }
  botao.disabled = false; botao.textContent = "Vincular";
});

async function carregarCultosDisponiveis() {
  const campo = document.getElementById("eCulto"); if (!campo) return;
  campo.disabled = true; campo.innerHTML = '<option value="">Carregando cultos…</option>';
  try {
    const inicio = new Date(); inicio.setDate(1); inicio.setHours(0,0,0,0);
    const snap = await getDocs(query(collection(db, "cultos"), where("data", ">=", Timestamp.fromDate(inicio)), orderBy("data", "asc")));
    cultosDisponiveis = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    campo.innerHTML = '<option value="">Escala geral (não aparece na agenda dos departamentos)</option>' + cultosDisponiveis.map((c) => {
      const d = c.data?.toDate?.(); const data = d ? d.toLocaleDateString("pt-BR", { day:"2-digit", month:"2-digit" }) : "Data";
      const nome = c.tipo || c.nome || "Culto"; const dep = c.departamentoNome ? ` · ${c.departamentoNome}` : " · Geral";
      return `<option value="${escapeHtml(c.id)}">${escapeHtml(data + " · " + nome + dep)}</option>`;
    }).join("");
    campo.disabled = false;
  } catch (e) { console.error("Erro ao carregar cultos para vincular escala:", e); campo.innerHTML = '<option value="">Não foi possível carregar cultos</option>'; campo.disabled = true; }
}

document.getElementById("eCulto")?.addEventListener("change", (e) => {
  const culto = cultosDisponiveis.find((c) => c.id === e.target.value);
  if (culto?.data?.toDate) {
    const d = culto.data.toDate();
    document.getElementById("eData").value = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
  }
});

document.getElementById("cancelBtn").addEventListener("click", () => {
  modalOverlay.classList.remove("active");
});
modalOverlay.addEventListener("click", (e) => {
  if (e.target === modalOverlay) modalOverlay.classList.remove("active");
});

escalaForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const dataInput = document.getElementById("eData").value;
  const [ano, mes, dia] = dataInput.split("-").map(Number);
  const dataEscala = new Date(ano, mes - 1, dia, 12, 0);
  const cultoId = document.getElementById("eCulto")?.value || "";
  const culto = cultosDisponiveis.find((c) => c.id === cultoId);
  if (cultoId && !culto) { mostrarToast("⚠️ Não foi possível identificar o culto selecionado. Atualize a página e tente novamente."); return; }
  if (culto?.data?.toDate && chaveDia(culto.data.toDate()) !== dataInput) { mostrarToast("⚠️ A data foi alterada. Selecione novamente o culto correspondente."); return; }

  await addDoc(collection(db, "escalas"), {
    data: Timestamp.fromDate(dataEscala),
    funcao: document.getElementById("eFuncao").value,
    pessoa: document.getElementById("ePessoa").value,
    cultoId: culto?.id || "",
    departamentoId: culto?.departamentoId || "",
    cultoTipo: culto?.tipo || null,
    criadoPor: usuarioAtual.uid,
    atualizadoEm: serverTimestamp()
  });

  escalaForm.reset();
  modalOverlay.classList.remove("active");
});

document.getElementById("addBtn").addEventListener("click", () => {
  document.getElementById("eData").value = "";
  const cultoSelect = document.getElementById("eCulto"); if (cultoSelect) cultoSelect.value = "";
  modalOverlay.classList.add("active");
});

// ---------- Baixar escala como imagem (pra compartilhar no zap) ----------
document.getElementById("baixarEscalaBtn").addEventListener("click", gerarImagemEscala);

async function gerarImagemEscala() {
  const todos = [];
  [...escalasPorDia.keys()].sort().forEach((chave) => {
    escalasPorDia.get(chave).forEach((item) => todos.push(item));
  });

  if (todos.length === 0) {
    mostrarToast("⚠️ Não tem escala cadastrada nesse mês ainda.");
    return;
  }

  const DIAS_ABREV = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
  const DIAS_MINI = ["D", "S", "T", "Q", "Q", "S", "S"];
  const largura = 520;
  const margem = 32;
  const ESCALA_RESOLUCAO = 2.5; // renderiza em alta resolução pra não perder qualidade no zoom

  const PALETA_FUNCAO = ["#FFB020", "#2EE896", "#5B9DFF", "#FF7AC6", "#B98CFF", "#38D9E0", "#FF5C5C"];

  // Cada dia (não cada função) recebe uma cor diferente do vizinho, em ordem cíclica
  const coresPorDia = new Map();
  [...escalasPorDia.keys()].sort().forEach((chave, i) => {
    coresPorDia.set(chave, PALETA_FUNCAO[i % PALETA_FUNCAO.length]);
  });
  function corDoDia(chaveDia) {
    return coresPorDia.get(chaveDia) || "#FFB020";
  }

  const ano = mesAtual.getFullYear();
  const mesIdx = mesAtual.getMonth();
  const primeiroDiaSemana = new Date(ano, mesIdx, 1).getDay();
  const totalDiasMes = new Date(ano, mesIdx + 1, 0).getDate();
  const totalLinhasCal = Math.ceil((primeiroDiaSemana + totalDiasMes) / 7);

  const celulaLargura = (largura - margem * 2) / 7;
  const celulaAltura = celulaLargura * 0.86; // proporção mais quadrada, sem achatar
  const alturaHeader = 116;
  const alturaLabelsDias = 28;
  const alturaCalendario = totalLinhasCal * celulaAltura;
  const alturaSeparadorCal = 46;
  const alturaLinha = 58;
  const alturaFooter = 46;

  const topoCalendario = alturaHeader + alturaLabelsDias;
  const topoLista = topoCalendario + alturaCalendario + alturaSeparadorCal;
  const altura = topoLista + todos.length * alturaLinha + alturaFooter;

  const canvas = document.createElement("canvas");
  canvas.width = largura * ESCALA_RESOLUCAO;
  canvas.height = altura * ESCALA_RESOLUCAO;
  const ctx = canvas.getContext("2d");
  ctx.scale(ESCALA_RESOLUCAO, ESCALA_RESOLUCAO); // a partir daqui, todas as coordenadas continuam "lógicas"

  function retanguloArredondado(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // fundo liso, sem gradiente chamativo
  ctx.fillStyle = "#0E1016";
  ctx.fillRect(0, 0, largura, altura);

  // ---- Cabeçalho, com a marca de volta, discreta ----
  ctx.beginPath();
  ctx.arc(margem + 14, 44, 14, 0, Math.PI * 2);
  const anelGrad = ctx.createLinearGradient(margem, 30, margem + 28, 58);
  anelGrad.addColorStop(0, "#2EE896");
  anelGrad.addColorStop(0.5, "#FFB020");
  anelGrad.addColorStop(1, "#FF5C5C");
  ctx.strokeStyle = anelGrad;
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = "#E8E9ED";
  ctx.font = "600 22px Arial, sans-serif";
  ctx.fillText("SINAL — Escala", margem + 38, 50);

  ctx.fillStyle = "#6B7280";
  ctx.font = "15px Arial, sans-serif";
  ctx.fillText(`${MESES[mesIdx]} ${ano}`, margem + 38, 74);

  // ---- Mini calendário ----
  ctx.font = "500 11px Arial, sans-serif";
  ctx.textAlign = "center";
  DIAS_MINI.forEach((d, i) => {
    ctx.fillStyle = "#4A5163";
    ctx.fillText(d, margem + celulaLargura * i + celulaLargura / 2, alturaHeader + 16);
  });

  for (let dia = 1; dia <= totalDiasMes; dia++) {
    const posicao = primeiroDiaSemana + dia - 1;
    const col = posicao % 7;
    const lin = Math.floor(posicao / 7);
    const cx = margem + col * celulaLargura + celulaLargura / 2;
    const cy = topoCalendario + lin * celulaAltura + celulaAltura / 2;

    const chaveDia = `${ano}-${String(mesIdx + 1).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
    const itensDoDia = escalasPorDia.get(chaveDia) || [];
    const temEscala = itensDoDia.length > 0;
    const corDia = temEscala ? corDoDia(chaveDia) : null;

    if (temEscala) {
      ctx.beginPath();
      ctx.arc(cx, cy - 3, 15, 0, Math.PI * 2);
      ctx.fillStyle = corDia + "15"; // mesma cor, bem transparente
      ctx.fill();
    }

    ctx.fillStyle = temEscala ? corDia : "#3A4152";
    ctx.font = temEscala ? "600 14px Arial, sans-serif" : "400 13px Arial, sans-serif";
    ctx.fillText(String(dia), cx, cy);

    if (temEscala) {
      ctx.beginPath();
      ctx.arc(cx, cy + 14, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = corDia;
      ctx.fill();
    }
  }
  ctx.textAlign = "left";

  // separador fino
  ctx.strokeStyle = "#20242E";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(margem, topoLista - 22);
  ctx.lineTo(largura - margem, topoLista - 22);
  ctx.stroke();

  // ---- Lista: data na mesma cor do dia correspondente no calendário ----
  todos.forEach((item, i) => {
    const y = topoLista + i * alturaLinha;
    const d = item.data.toDate();
    const chaveItem = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const cor = corDoDia(chaveItem);

    ctx.fillStyle = cor;
    ctx.font = "600 17px Arial, sans-serif";
    ctx.fillText(`${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`, margem, y + 22);

    ctx.fillStyle = "#4A5163";
    ctx.font = "400 11px Arial, sans-serif";
    ctx.fillText(DIAS_ABREV[d.getDay()], margem, y + 37);

    ctx.fillStyle = cor;
    ctx.font = "600 11px Arial, sans-serif";
    ctx.fillText(item.funcao.toUpperCase(), margem + 100, y + 20);

    ctx.fillStyle = "#E8E9ED";
    ctx.font = "600 17px Arial, sans-serif";
    ctx.fillText(item.pessoa, margem + 100, y + 40);

    if (i < todos.length - 1) {
      ctx.strokeStyle = "#181B23";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(margem, y + alturaLinha - 12);
      ctx.lineTo(largura - margem, y + alturaLinha - 12);
      ctx.stroke();
    }
  });

  ctx.fillStyle = "#3A4152";
  ctx.font = "11px Arial, sans-serif";
  ctx.fillText("Gerado pelo app SINAL", margem, altura - 16);

  canvas.toBlob((blob) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `escala-${MESES[mesIdx]}-${ano}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }, "image/png");
}

async function marcarVisita() {
  const visitaRef = doc(db, "visitas", usuarioAtual.uid);
  await setDoc(visitaRef, { ultimaVisitaEscalas: serverTimestamp() }, { merge: true });

  const visitaSnap = await getDoc(visitaRef);
  const visitas = visitaSnap.exists() ? visitaSnap.data() : {};
  const q = query(collection(db, "cartazes"), orderBy("atualizadoEm", "desc"));
  onSnapshot(q, (snapshot) => {
    if (snapshot.empty) return;
    const maisRecente = snapshot.docs[0].data().atualizadoEm;
    const bolinha = document.getElementById("dotCartazes");
    if (!bolinha) return;
    if (!visitas.ultimaVisitaCartazes || (maisRecente && maisRecente.toMillis() > visitas.ultimaVisitaCartazes.toMillis())) {
      bolinha.classList.add("active");
    } else {
      bolinha.classList.remove("active");
    }
  });
}

// ---------- Escalas automáticas (rotação) ----------
let rotacoesCache = new Map();
const DIAS_SEMANA_NOME = ["Domingo","Segunda","Terça","Quarta","Quinta","Sexta","Sábado"];

const rotacoesToggle = document.getElementById("rotacoesToggle");
const rotacoesBody = document.getElementById("rotacoesBody");
const rotacoesSeta = document.getElementById("rotacoesSeta");
const listaRotacoes = document.getElementById("listaRotacoes");

rotacoesToggle.addEventListener("click", () => {
  const aberta = rotacoesBody.style.display !== "none";
  rotacoesBody.style.display = aberta ? "none" : "block";
  rotacoesSeta.classList.toggle("aberta", !aberta);
});

function carregarRotacoes() {
  const q = query(collection(db, "rotacoes"), orderBy("criadoEm", "desc"));
  onSnapshot(q, (snapshot) => {
    rotacoesCache.clear();
    listaRotacoes.innerHTML = "";

    if (snapshot.empty) {
      listaRotacoes.innerHTML = `<p style="color:var(--text-faint); font-size:13px;">Nenhuma rotação cadastrada ainda.</p>`;
    }

    snapshot.docs.forEach((docSnap) => {
      const r = docSnap.data();
      const id = docSnap.id;
      rotacoesCache.set(id, r);

      const proximaPessoa = r.pessoas[(r.proximoIndice || 0) % r.pessoas.length];

      const item = document.createElement("div");
      item.className = "solicitacao-item";
      item.innerHTML = `
        <div class="solicitacao-info">
          <div class="solicitacao-titulo">${escapeHtml(r.nome)}</div>
         <div class="solicitacao-status aguardando">${r.funcao} · próxima: ${escapeHtml(proximaPessoa)}</div>
        </div>
        <button class="btn btn-mark" data-id="${id}" data-acao="gerar"><svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" stroke="none"><polygon points="5 3 19 12 5 21 5 3"/></svg> Gerar mês</button>
        <button class="btn btn-excluir" data-id="${id}" data-acao="excluir" title="Excluir"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg></button>
      `;
      listaRotacoes.appendChild(item);
    });

    listaRotacoes.querySelectorAll("button[data-acao]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.id;
        if (btn.dataset.acao === "gerar") gerarRotacaoParaMes(id, btn);
        else if (btn.dataset.acao === "excluir") excluirRotacao(id);
      });
    });
  });
}

async function excluirRotacao(id) {
  const confirmar = await confirmarExclusao("Excluir essa rotação? As escalas já geradas continuam, só a regra é removida.");
  if (!confirmar) return;
  await deleteDoc(doc(db, "rotacoes", id));
}

async function gerarRotacaoParaMes(id, btn) {
  const rot = rotacoesCache.get(id);
  if (!rot) return;

  btn.textContent = "Gerando...";
  btn.disabled = true;

  const ano = mesAtual.getFullYear();
  const mes = mesAtual.getMonth();
  const inicio = new Date(ano, mes, 1);
  const fim = new Date(ano, mes + 1, 1);

  // Busca os cultos cadastrados no mês
  const qCultos = query(
    collection(db, "cultos"),
    where("data", ">=", Timestamp.fromDate(inicio)),
    where("data", "<", Timestamp.fromDate(fim)),
    orderBy("data", "asc")
  );

  const cultosSnapshot = await getDocs(qCultos);
  const cultosDoMes = cultosSnapshot.docs.map((d) => ({ id: d.id, ...d.data() }));

  if (cultosDoMes.length === 0) {
   mostrarToast("⚠️ Nenhum culto cadastrado nesse mês ainda. Cadastre os cultos do mês primeiro no dashboard.");
    btn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" stroke="none"><polygon points="5 3 19 12 5 21 5 3"/></svg> Gerar mês';
    btn.disabled = false;
    return;
  }

  let indice = rot.proximoIndice || 0;
  let geradas = 0;

  for (const culto of cultosDoMes) {
    const dataCulto = culto.data.toDate();
    const chave = chaveDia(dataCulto);

    // Verifica se já tem essa função escalada nesse dia
    const jaTemEssaFuncao = (escalasPorDia.get(chave) || []).some((it) => it.cultoId === culto.id && it.funcao === rot.funcao);
    if (jaTemEssaFuncao) continue; // não sobrescreve o que já tá escalado manualmente

    const pessoa = rot.pessoas[indice % rot.pessoas.length];
    await addDoc(collection(db, "escalas"), {
      data: Timestamp.fromDate(new Date(ano, mes, dataCulto.getDate(), 12, 0)),
      funcao: rot.funcao,
      pessoa,
      cultoTipo: culto.tipo || null,
      cultoId: culto.id,
      departamentoId: culto.departamentoId || "",
      criadoPor: usuarioAtual.uid,
      viaRotacao: id,
      atualizadoEm: serverTimestamp()
    });
    indice++;
    geradas++;
  }

  await updateDoc(doc(db, "rotacoes", id), { proximoIndice: indice, atualizadoEm: serverTimestamp() });

  if (geradas > 0) {
    dispararNotificacao(db, usuarioAtual, {
      titulo: `🗓️ Escala atualizada: ${rot.nome}`,
      mensagem: `A escala de ${MESES[mes]} já tá disponível no app. Confira se você foi escalado(a).`,
      tipo: "escala",
      cor: "#2EE896",
      destino: "escala.html"
    });
  }

  btn.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" stroke="none"><polygon points="5 3 19 12 5 21 5 3"/></svg> Gerar mês';
  btn.disabled = false;
 mostrarToast(geradas > 0 ? `✅ ${geradas} escala(s) gerada(s) pra ${cultosDoMes.length} culto(s) do mês!` : "⚠️ Já tava tudo preenchido pra essa função nos cultos do mês.");
}

// ---------- Modal: nova rotação ----------
const rotacaoModalOverlay = document.getElementById("rotacaoModalOverlay");
const rotacaoForm = document.getElementById("rotacaoForm");

document.getElementById("novaRotacaoBtn").addEventListener("click", () => {
  rotacaoForm.reset();
  rotacaoModalOverlay.classList.add("active");
});
document.getElementById("rotacaoCancelBtn").addEventListener("click", () => {
  rotacaoModalOverlay.classList.remove("active");
});
rotacaoModalOverlay.addEventListener("click", (e) => {
  if (e.target === rotacaoModalOverlay) rotacaoModalOverlay.classList.remove("active");
});

rotacaoForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const pessoas = document.getElementById("rPessoas").value
    .split(",")
    .map((p) => p.trim())
    .filter((p) => p.length > 0);

  if (pessoas.length === 0) {
   mostrarToast("⚠️ Coloca pelo menos uma pessoa na lista.");
    return;
  }

 await addDoc(collection(db, "rotacoes"), {
  nome: document.getElementById("rNome").value,
  funcao: document.getElementById("rFuncao").value,
  pessoas,
  proximoIndice: 0,
  criadoPor: usuarioAtual.uid,
  criadoEm: serverTimestamp(),
  atualizadoEm: serverTimestamp()
});

  rotacaoForm.reset();
  rotacaoModalOverlay.classList.remove("active");
});
