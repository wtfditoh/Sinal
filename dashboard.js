import { db } from "./firebase-config.js";
import { uploadImagemSinal } from "./imgbb-upload.js";
import { exigirLogin, sair } from "./auth.js";
import { initPerfil } from "./perfil.js";
import { aplicarModoVisitante } from "./visitante.js";
import { iniciarMenuMais } from "./menu-mais.js";
import { confirmarExclusao } from "./confirm.js";
import { atualizarBadgeApp } from "./badge.js";
import { registrarAtividade } from "./atividade.js";
import { iniciarFeedAtividades } from "./feed.js";
import { dispararNotificacao } from "./notificar.js";
import { abrirLegendaCulto } from "./legenda-culto.js";
import { prepararFoto } from "./foto-upload.js";
import { podeCompartilhar, abrirCompartilharNoApp } from "./compartilhar-fotos.js";
import { revisarFotos } from "./look-revisao.js";
import { enviarFotos } from "./envio-fotos.js";
import { abrirCompartilharFotos } from "./fotos-link.js";
import {
  collection, query, where, orderBy, onSnapshot, limit,
  addDoc, updateDoc, deleteDoc, doc, serverTimestamp, Timestamp,
  getDoc, getDocs, setDoc
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const MESES = ["janeiro","fevereiro","março","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];

let usuarioAtual = null;
let mesAtual = new Date();
mesAtual.setDate(1);
let editandoId = null;
let cultosCache = new Map();
let solicitacoesCache = new Map();
let respostaAtualId = null;
let fotosDaResposta = null; // fotos enviadas pelo líder, anexadas ao criar o culto pela resposta
let contagemCultosPendentes = 0;
let departamentosCultoCache = [];

const listaCultos = document.getElementById("listaCultos");
const emptyState = document.getElementById("emptyState");
const monthLabel = document.getElementById("monthLabel");

// ---------- Sessão ----------
iniciarMenuMais();
exigirLogin((usuario) => {
  usuarioAtual = usuario;
  initPerfil(usuario);
  aplicarModoVisitante(usuario);
  carregarCultosDoMes();
  sincronizarEscalasDosProximosCultos();
  checarNotificacoes();
  carregarProximoCulto();
  carregarSolicitacoes();
  carregarPedidos();
});

document.getElementById("logoutBtn").addEventListener("click", sair);

// ---------- Navegação de mês ----------
document.getElementById("prevMonth").addEventListener("click", () => {
  mesAtual.setMonth(mesAtual.getMonth() - 1);
  carregarCultosDoMes();
});
document.getElementById("nextMonth").addEventListener("click", () => {
  mesAtual.setMonth(mesAtual.getMonth() + 1);
  carregarCultosDoMes();
});

function atualizarLabelMes() {
  monthLabel.textContent = `${MESES[mesAtual.getMonth()]} ${mesAtual.getFullYear()}`;
}

// ---------- Segurança básica de exibição ----------
function escapeHtml(texto) {
  if (!texto) return "";
  const div = document.createElement("div");
  div.textContent = texto;
  return div.innerHTML;
}

// Função para baixar uma imagem
window.baixarImagem = function(url, nomeArquivo) {
  fetch(url)
    .then(res => res.blob())
    .then(blob => {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = nomeArquivo || "imagem.jpg";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(link.href);
    })
    .catch(() => {
      window.open(url, "_blank");
    });
};

// Função para baixar várias imagens
window.baixarVarias = async function(urls, prefixo) {
  for (let i = 0; i < urls.length; i++) {
    await new Promise((resolve) => {
      setTimeout(() => {
        window.baixarImagem(urls[i], `${prefixo}-${i + 1}.jpg`);
        resolve();
      }, 500);
    });
  }
};

// ---------- Carregar cultos do mês ----------
let unsubscribe = null;

const cultosComEscalaSincronizada = new Set();
const normalizarTipoCulto = (v) => (v || "").toString().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();

// Quando um culto é cadastrado, procura automaticamente as pessoas já escaladas
// para aquela data. Assim a ordem de cadastro não importa: escala antes ou culto antes.
async function sincronizarEscalasDoCulto(cultoId, culto) {
  if (!culto?.data?.toDate) return;
  const dataCulto = culto.data.toDate();
  const inicio = new Date(dataCulto.getFullYear(), dataCulto.getMonth(), dataCulto.getDate(), 0, 0, 0, 0);
  const fim = new Date(dataCulto.getFullYear(), dataCulto.getMonth(), dataCulto.getDate() + 1, 0, 0, 0, 0);
  const dataPadrao = Timestamp.fromDate(new Date(dataCulto.getFullYear(), dataCulto.getMonth(), dataCulto.getDate(), 12, 0, 0, 0));

  // Se a data do culto foi alterada, mantém os registros que já pertencem a ele sincronizados.
  const vinculadas = await getDocs(query(collection(db, "escalas"), where("cultoId", "==", cultoId)));
  for (const escalaDoc of vinculadas.docs) {
    const item = escalaDoc.data();
    if (item.departamentoId !== (culto.departamentoId || "") || item.cultoTipo !== (culto.tipo || null) || item.data?.toDate?.().getTime() !== dataPadrao.toDate().getTime()) {
      await updateDoc(escalaDoc.ref, {
        data: dataPadrao,
        departamentoId: culto.departamentoId || "",
        cultoTipo: culto.tipo || null,
        atualizadoEm: serverTimestamp()
      });
    }
  }

  if (!culto.departamentoId) return; // Culto geral não pertence à agenda de um departamento.
  const [escalasDia, cultosDia] = await Promise.all([
    getDocs(query(collection(db, "escalas"), where("data", ">=", Timestamp.fromDate(inicio)), where("data", "<", Timestamp.fromDate(fim)))),
    getDocs(query(collection(db, "cultos"), where("data", ">=", Timestamp.fromDate(inicio)), where("data", "<", Timestamp.fromDate(fim))))
  ]);
  const candidatos = cultosDia.docs.map((d) => ({ id: d.id, ...d.data() })).filter((c) => !!c.departamentoId);
  for (const escalaDoc of escalasDia.docs) {
    const item = escalaDoc.data();
    if (item.cultoId && item.cultoId !== cultoId) continue;
    let correspondente = candidatos.length === 1 ? candidatos[0] : null;
    if (candidatos.length > 1 && item.cultoTipo) {
      const iguais = candidatos.filter((c) => normalizarTipoCulto(c.tipo) === normalizarTipoCulto(item.cultoTipo));
      if (iguais.length === 1) correspondente = iguais[0];
    }
    if (correspondente?.id !== cultoId) continue;
    if (item.cultoId === cultoId && item.departamentoId === culto.departamentoId) continue;
    await updateDoc(escalaDoc.ref, {
      cultoId,
      departamentoId: culto.departamentoId,
      cultoTipo: culto.tipo || null,
      data: dataPadrao,
      atualizadoEm: serverTimestamp()
    });
  }
}

let backfillEscalasIniciado = false;
async function sincronizarEscalasDosProximosCultos() {
  if (backfillEscalasIniciado) return;
  backfillEscalasIniciado = true;
  try {
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    const snap = await getDocs(query(collection(db, "cultos"), where("data", ">=", Timestamp.fromDate(hoje)), orderBy("data", "asc")));
    for (const cultoDoc of snap.docs) {
      const culto = { id: cultoDoc.id, ...cultoDoc.data() };
      await sincronizarEscalasDoCulto(culto.id, culto);
    }
  } catch (e) {
    backfillEscalasIniciado = false;
    console.error("Não foi possível sincronizar as escalas antigas automaticamente:", e);
  }
}

function carregarCultosDoMes() {
  atualizarLabelMes();
  const inicio = new Date(mesAtual.getFullYear(), mesAtual.getMonth(), 1);
  const fim = new Date(mesAtual.getFullYear(), mesAtual.getMonth() + 1, 1);

  const q = query(
    collection(db, "cultos"),
    where("data", ">=", Timestamp.fromDate(inicio)),
    where("data", "<", Timestamp.fromDate(fim)),
    orderBy("data", "asc")
  );

  if (unsubscribe) unsubscribe();
  unsubscribe = onSnapshot(q, (snapshot) => {
    renderCultos(snapshot.docs);
    snapshot.docs.forEach((cultoDoc) => {
      const culto = { id: cultoDoc.id, ...cultoDoc.data() };
      const chave = `${culto.id}_${culto.data?.seconds || 0}_${culto.departamentoId || "geral"}`;
      if (!cultosComEscalaSincronizada.has(chave)) {
        cultosComEscalaSincronizada.add(chave);
        sincronizarEscalasDoCulto(culto.id, culto).catch((e) => {
          cultosComEscalaSincronizada.delete(chave);
          console.error("Falha ao associar automaticamente a escala ao culto:", e);
        });
      }
    });
  }, (erro) => {
    console.error("Erro ao carregar cultos:", erro);
  });
}

function formatarData(timestamp) {
  const d = timestamp.toDate();
  const dias = ["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"];
  return `${dias[d.getDay()]}, ${String(d.getDate()).padStart(2,"0")}/${String(d.getMonth()+1).padStart(2,"0")}`;
}

function formatarDataInput(timestamp) {
  const d = timestamp.toDate();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}

function carregarProximoCulto() {
  const DIAS_SEMANA = ["Domingo","Segunda","Terça","Quarta","Quinta","Sexta","Sábado"];
  const agora = Timestamp.fromDate(new Date());
  const q = query(
    collection(db, "cultos"),
    where("data", ">=", agora),
    orderBy("data", "asc"),
    limit(1)
  );

  onSnapshot(q, (snapshot) => {
    const box = document.getElementById("proximoCultoBox");
    if (snapshot.empty) { box.style.display = "none"; return; }

    const c = snapshot.docs[0].data();
    const dataCulto = c.data.toDate();
    const hoje0h = new Date(); hoje0h.setHours(0,0,0,0);
    const alvo0h = new Date(dataCulto); alvo0h.setHours(0,0,0,0);
    const diffDias = Math.round((alvo0h - hoje0h) / (1000 * 60 * 60 * 24));

    const contagem = document.getElementById("proximoCultoContagem");
    if (contagem) {
      if (diffDias === 0) { contagem.textContent = "HOJE"; box.classList.add("hoje"); }
      else if (diffDias === 1) { contagem.textContent = "AMANHÃ"; box.classList.remove("hoje"); }
      else { contagem.textContent = `EM ${diffDias} DIAS`; box.classList.remove("hoje"); }
    }

    const nomeEl = document.getElementById("proximoCultoTexto");
    if (nomeEl) nomeEl.textContent = c.tipo || "Culto";

        const subEl = document.getElementById("proximoCultoSub");
    if (subEl) {
      const diaSemana = DIAS_SEMANA[dataCulto.getDay()];
      const diaMes = `${String(dataCulto.getDate()).padStart(2,"0")}/${String(dataCulto.getMonth()+1).padStart(2,"0")}`;
      subEl.textContent = `${diaSemana} · ${diaMes}`;
    }
    box.style.display = "block";
  });
}

// ---- Modal de detalhe do culto ----

async function abrirModalCultoDetalhe(id) {
  const c = cultosCache.get(id);
  if (!c) return;

  const overlay = document.getElementById("cultoDetalheOverlay");
  const el = (sel) => document.getElementById(sel);

  el("detalheData").textContent = formatarData(c.data);
  el("detalheTipo").textContent = c.tipo || "Culto";
  el("detalheTema").textContent = c.tema || "—";
  el("detalhePregador").textContent = c.pregador || "—";
  el("detalheVersiculo").textContent = c.versiculo || "—";
  el("detalheEventoParte").textContent = c.eventoParte || "—";
  el("detalheStatus").textContent = c.status === "postado"
    ? `✓ Postado por ${c.postadoPor || "—"}`
    : "Pendente";
  el("detalheStatus").className = `detalhe-status ${c.status === "postado" ? "postado" : "pendente"}`;
  document.querySelectorAll("#cultoDetalheOverlay .cd-cartao").forEach((card) => {
    card.classList.toggle("vazio", card.querySelector("b").textContent.trim() === "—");
  });

  const fotosPredefinidas = [];
  if (c.fotoPregador) fotosPredefinidas.push({ url: c.fotoPregador, legenda: "Pregador" });
  if (c.fotoLouvor)   fotosPredefinidas.push({ url: c.fotoLouvor,   legenda: "Louvor" });

  await renderGaleriaCulto(id, fotosPredefinidas);
  await renderEscaladosDia(c.data, id);

  const ckBtn = document.getElementById("detalheChecklistBtn");
  if (ckBtn) ckBtn.href = `checklist.html?id=${id}`;

  const legBtn = document.getElementById("detalheLegendaBtn");
  if (legBtn) {
    legBtn.hidden = usuarioAtual?.papel === "visitante";
    legBtn.onclick = () => abrirLegendaCulto({ ...c, id, dataTexto: c.data ? formatarData(c.data) : "" });
  }

  const linkBtn = document.getElementById("galeriaCompartilharBtn");
  if (linkBtn) {
    linkBtn.hidden = usuarioAtual?.papel === "visitante";
    linkBtn.onclick = () => abrirCompartilharFotos({ cultoId: id, titulo: c.tipo || "culto", dataTexto: c.data ? formatarData(c.data) : "" });
  }

  overlay.dataset.cultoAberto = id;
  overlay.classList.add("active");
}

async function renderGaleriaCulto(cultoId, fotosPredefinidas = []) {
  const container = document.getElementById("detalheGaleria");
  container.innerHTML = "";

  let fotosSalvas = [];
  try {
    const snap = await getDocs(
      query(collection(db, "cultos", cultoId, "fotos"), orderBy("criadoEm", "desc"))
    );
    fotosSalvas = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (e) { /* vazio é ok */ }

  const todasFotos = [
    ...fotosPredefinidas.map((f) => ({ ...f, predefinida: true })),
    ...fotosSalvas
  ];
  const podeAdicionar = usuarioAtual?.papel !== "visitante";

  const ICONE_BAIXAR = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m0 0 4-4m-4 4-4-4M5 20h14"/></svg>';
  const ICONE_ADICIONAR = '<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';

  if (todasFotos.length === 0) {
    container.innerHTML = podeAdicionar
      ? `<label class="cd-add-grande" for="galeriaFileInput"><span class="cd-add-ico"><svg viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="8.5" cy="10" r="1.5"/><path d="m21 15-5-5L5 19"/></svg></span><b>Adicionar fotos do culto</b><small>Escolha várias imagens de uma vez.</small></label>`
      : `<div class="galeria-vazia">Nenhuma foto ainda.</div>`;
    return;
  }

  container.innerHTML = `
    <div class="cd-fotos-cab">
      <span><b>${todasFotos.length}</b> ${todasFotos.length === 1 ? "foto" : "fotos"}</span>
      <div class="cd-botoes"><button type="button" class="cd-baixar-todas" data-download-all="culto">${ICONE_BAIXAR} Baixar todas</button>
      ${podeAdicionar && podeCompartilhar() ? `<button type="button" class="cd-baixar-todas" data-compartilhar>Compartilhar</button>` : ""}</div>
    </div>
    ${podeAdicionar ? `<label class="cd-add" for="galeriaFileInput" aria-label="Adicionar fotos">${ICONE_ADICIONAR}<b>Adicionar</b></label>` : ""}
    ${todasFotos.map((foto, i) => `
      <div class="galeria-item" style="animation-delay:${i*0.04}s;">
        <div class="galeria-thumb carregando">
          <img src="${escapeHtml(foto.url)}" alt="" loading="lazy">
        </div>
        ${foto.legenda ? `<div class="galeria-legenda">${escapeHtml(foto.legenda)}</div>` : ""}
        <button class="galeria-download" data-url="${escapeHtml(foto.url)}" title="Baixar" aria-label="Baixar foto">${ICONE_BAIXAR}</button>
        ${foto.id && podeAdicionar ? `<button class="galeria-del" data-foto-id="${foto.id}" data-culto-id="${cultoId}" title="Remover" aria-label="Remover foto"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="m18 6-12 12M6 6l12 12"/></svg></button>` : ""}
      </div>
    `).join("")}
  `;

  container.querySelector("[data-compartilhar]")?.addEventListener("click", () => abrirCompartilharNoApp(todasFotos.map((f) => f.url), todasFotos.map((f) => f.thumb || f.url)));
  container.querySelector("[data-download-all]")?.addEventListener("click", () => {
    window.baixarVarias(todasFotos.map(f => f.url), "culto");
  });
  container.querySelectorAll(".galeria-download").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      window.baixarImagem(btn.dataset.url, "foto-culto.jpg");
    });
  });

  container.querySelectorAll(".galeria-del").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!(await confirmarExclusao("Remover esta foto do culto?"))) return;
      await deleteDoc(doc(db, "cultos", btn.dataset.cultoId, "fotos", btn.dataset.fotoId));
      renderGaleriaCulto(cultoId, fotosPredefinidas);
    });
  });
}

async function renderEscaladosDia(dataCulto, cultoId) {
  const container = document.getElementById("detalheEscalados");
  container.innerHTML = "";
  if (!dataCulto) { container.innerHTML = `<div class="cd-vazio">—</div>`; return; }

  try {
    const snap = await getDocs(query(
      collection(db, "escalas"),
      where("cultoId", "==", cultoId)
    ));

    if (snap.empty) {
      container.innerHTML = `<div class="cd-vazio">Ninguém escalado nesse dia ainda.</div>`;
    } else {
      container.innerHTML = snap.docs.map((d) => {
        const e = d.data();
        const nome = String(e.pessoa || "?");
        return `<div class="cd-pessoa">
          <span class="cd-av">${escapeHtml(nome.trim().charAt(0).toUpperCase())}</span>
          <span class="cd-pessoa-txt"><b>${escapeHtml(nome)}</b><small>${escapeHtml(e.funcao || "")}</small></span>
          ${e.confirmado ? `<span class="cd-conf">Confirmou</span>` : `<span class="cd-pend">Aguardando</span>`}
        </div>`;
      }).join("");
    }
  } catch(e) {
    container.innerHTML = `<div class="cd-vazio">Não foi possível carregar a escala.</div>`;
  }
}

async function uploadFotoCulto(cultoId, arquivo, meta, nomeOriginal) {
  const prep = await prepararFoto(arquivo, meta); // original se couber em 4 MB; senão só reduz a qualidade
  const data = await uploadImagemSinal(prep.arquivo);

  await addDoc(collection(db, "cultos", cultoId, "fotos"), {
    url: data.data.url,
    thumb: data.data.thumb?.url || data.data.url,
    nome: nomeOriginal || arquivo.name,
    tamanho: prep.arquivo.size,
    largura: prep.largura || null,
    altura: prep.altura || null,
    otimizada: !prep.original,
    criadoEm: serverTimestamp(),
    enviadoPor: usuarioAtual?.nome || "—"
  });

  return prep;
}

function formatarHorarioEdicao(timestamp) {
  if (!timestamp) return "";
  const d = timestamp.toDate();
  return ` · ${String(d.getDate()).padStart(2,"0")}/${String(d.getMonth()+1).padStart(2,"0")} às ${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")}`;
}

function renderChecklistItem(cultoId, chave, label, feito) {
  return `<button class="checklist-item ${feito ? "feito" : ""}" data-culto="${cultoId}" data-chave="${chave}">${label}</button>`;
}

function renderCultos(docs) {
  listaCultos.innerHTML = "";
  cultosCache.clear();

  emptyState.style.display = docs.length === 0 ? "block" : "none";

  let postados = 0, pendentes = 0;

  docs.forEach((docSnap, index) => {
    const c = docSnap.data();
    const id = docSnap.id;
    cultosCache.set(id, c);
    const isPostado = c.status === "postado";
    if (isPostado) postados++; else pendentes++;

    const card = document.createElement("div");
    card.className = "culto-card";
    card.dataset.cultoId = id;
    card.style.animationDelay = `${index * 0.05}s`;

    const d = c.data?.toDate ? c.data.toDate() : new Date();
    const diaNum = String(d.getDate()).padStart(2,"0");
    const mesAbrev = ["JAN","FEV","MAR","ABR","MAI","JUN","JUL","AGO","SET","OUT","NOV","DEZ"][d.getMonth()];
    const subTitulo = c.tema
      ? escapeHtml(c.tema)
      : c.pregador
        ? `🎤 ${escapeHtml(c.pregador)}`
        : c.versiculo
          ? "Versículo pendente"
          : "Sem detalhes ainda";

    const totalCheck = [c.checklist?.foto, c.checklist?.story, c.checklist?.feed].filter(Boolean).length;

    card.className = `culto-card ${isPostado ? "postado" : ""}`;
    card.innerHTML = `
      <div class="culto-card-top" data-action="abrir">
        <div class="culto-data-badge">
          <div class="culto-data-badge-dia">${diaNum}</div>
          <div class="culto-data-badge-mes">${mesAbrev}</div>
        </div>
        <div class="culto-info">
          <div class="culto-tipo">${escapeHtml(c.tipo) || "Culto"}</div>
          <div class="culto-tema">${subTitulo}</div>
        </div>
        ${c.origemPublica ? `<div class="culto-tag-lider">📝 líder</div>` : ""}
      </div>
      <div class="culto-checklist">
        <button class="culto-check ${c.checklist?.foto ? "feito" : ""}" data-chave="foto">
          📸 Foto
        </button>
        <button class="culto-check ${c.checklist?.story ? "feito" : ""}" data-chave="story">
          📱 Story
        </button>
        <button class="culto-check ${c.checklist?.feed ? "feito" : ""}" data-chave="feed">
          📰 Feed
        </button>
      </div>
      <button class="culto-btn-acao ${isPostado ? "undo" : ""}" data-action="status">
        ${isPostado 
          ? `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M18 6 6 18M6 6l12 12"/></svg> Desmarcar postagem`
          : `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="20 6 9 17 4 12"/></svg> Marcar como postado`
        }
      </button>
    `;
    listaCultos.appendChild(card);
  });

  document.getElementById("totalCultos").textContent = docs.length;
  document.getElementById("totalPostados").textContent = postados;
  document.getElementById("totalPendentes").textContent = pendentes;
  contagemCultosPendentes = pendentes;
  atualizarBadgeApp(contagemCultosPendentes + contagemLideresRespondidos + contagemPedidosAbertos);

  const anelPreenchido = document.getElementById("anelPreenchido");
  const anelPct = document.getElementById("anelPct");
  if (anelPreenchido) {
    const pct = docs.length ? Math.round((postados / docs.length) * 100) : 0;
    const circunferencia = 327;
    const offset = circunferencia - (circunferencia * pct) / 100;
    anelPreenchido.style.strokeDashoffset = offset;
    anelPct.textContent = `${pct}%`;
  }

  // Checklist clicável
  listaCultos.querySelectorAll(".culto-check").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const cultoId = btn.closest(".culto-card").dataset.cultoId;
      toggleChecklistItem(cultoId, btn.dataset.chave, btn);
    });
  });

  // Botão de postar/desmarcar
  listaCultos.querySelectorAll(".culto-btn-acao").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const cultoId = btn.closest(".culto-card").dataset.cultoId;
      const isPostado = btn.classList.contains("undo");
      toggleStatus(cultoId, isPostado ? "desmarcar" : "marcar");
    });
  });

  // Clique no topo abre modal
  listaCultos.querySelectorAll(".culto-card-top").forEach((top) => {
    top.addEventListener("click", () => {
      const cultoId = top.closest(".culto-card").dataset.cultoId;
      if (cultoId) abrirModalCultoDetalhe(cultoId);
    });
  });
}

async function toggleChecklistItem(cultoId, chave, btn) {
  const jaFeito = btn.classList.contains("feito");
  btn.classList.toggle("feito", !jaFeito);
  await updateDoc(doc(db, "cultos", cultoId), {
    [`checklist.${chave}`]: !jaFeito,
    atualizadoEm: serverTimestamp()
  });
}

async function toggleStatus(id, action) {
  const ref = doc(db, "cultos", id);
  const tipoCulto = cultosCache.get(id)?.tipo || "um culto";
  if (action === "marcar") {
    await updateDoc(ref, {
      status: "postado",
      postadoPor: usuarioAtual.nome,
      postadoEm: serverTimestamp(),
      atualizadoEm: serverTimestamp()
    });
    registrarAtividade(usuarioAtual, `postou "${tipoCulto}" ✅`);
  } else {
    await updateDoc(ref, {
      status: "pendente",
      postadoPor: null,
      postadoEm: null,
      atualizadoEm: serverTimestamp()
    });
    registrarAtividade(usuarioAtual, `desmarcou "${tipoCulto}"`);
  }
}

async function excluirCulto(id) {
  const c = cultosCache.get(id);
  const confirmar = await confirmarExclusao(
    `Excluir o culto "${c?.tipo || "sem nome"}" de ${c ? formatarData(c.data) : ""}? Essa ação não pode ser desfeita.`
  );
  if (!confirmar) return;
  const vinculadas = await getDocs(query(collection(db, "escalas"), where("cultoId", "==", id)));
  for (const escalaDoc of vinculadas.docs) {
    await updateDoc(escalaDoc.ref, { cultoId: "", departamentoId: "", cultoTipo: null, atualizadoEm: serverTimestamp() });
  }
  await deleteDoc(doc(db, "cultos", id));
}

// ---------- Modal: criar/editar culto ----------
const modalOverlay = document.getElementById("modalOverlay");
const cultoForm = document.getElementById("cultoForm");
const modalTitle = document.querySelector(".modal-title");
const submitBtn = cultoForm.querySelector("button[type=submit]");

document.getElementById("addBtn").addEventListener("click", () => {
  abrirModalCriacao();
});
document.getElementById("cancelBtn").addEventListener("click", fecharModal);
modalOverlay.addEventListener("click", (e) => {
  if (e.target === modalOverlay) fecharModal();
});

function abrirModalCriacao() {
  editandoId = null;
  fotosDaResposta = null;
  atualizarAvisoFotos();
  modalTitle.textContent = "Novo culto";
  submitBtn.textContent = "Salvar culto";
  cultoForm.reset();
  modalOverlay.classList.add("active");
  carregarOpcoesDepartamentosCulto("");
}

function abrirModalEdicao(id) {
  const c = cultosCache.get(id);
  if (!c) return;
  editandoId = id;
  modalTitle.textContent = "Editar culto";
  submitBtn.textContent = "Salvar alterações";
  document.getElementById("cData").value = formatarDataInput(c.data);
  document.getElementById("cTipo").value = c.tipo || "";
  document.getElementById("cTema").value = c.tema || "";
  document.getElementById("cPregador").value = c.pregador || "";
  document.getElementById("cEventoParte").value = c.eventoParte || "";
  document.getElementById("cVersiculo").value = c.versiculo || "";
  modalOverlay.classList.add("active");
  carregarOpcoesDepartamentosCulto(c.departamentoId || "");
}

async function carregarOpcoesDepartamentosCulto(selecionado) {
  const campo = document.getElementById("cDepartamento");
  if (!campo) return;
  campo.disabled = true;
  campo.innerHTML = `<option value="">Carregando departamentos…</option>`;
  try {
    const snap = await getDocs(collection(db, "departamentos"));
    departamentosCultoCache = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      .filter((d) => d.ativo !== false)
      .sort((a, b) => (a.nome || "").localeCompare(b.nome || "", "pt-BR"));
    campo.innerHTML = `<option value="">Nenhum departamento (culto geral)</option>` + departamentosCultoCache
      .map((d) => `<option value="${escapeHtml(d.id)}">${escapeHtml(d.nome || d.id)}</option>`).join("");
    campo.value = selecionado || "";
    campo.disabled = false;
    if (selecionado && campo.value !== selecionado) {
      campo.insertAdjacentHTML("beforeend", `<option value="${escapeHtml(selecionado)}">Departamento antigo (inativo ou não encontrado)</option>`);
      campo.value = selecionado;
    }
  } catch (e) {
    console.error("Erro ao carregar departamentos para o culto:", e);
    campo.innerHTML = `<option value="">Não foi possível carregar departamentos</option>`;
    campo.disabled = true;
  }
}

function atualizarAvisoFotos() {
  const el = document.getElementById("cFotosAviso");
  if (!el) return;
  const n = fotosDaResposta ? [fotosDaResposta.fotoPregador, fotosDaResposta.fotoLouvor].filter(Boolean).length : 0;
  el.textContent = n ? `📷 ${n} ${n === 1 ? "foto enviada" : "fotos enviadas"} pelo líder ${n === 1 ? "será anexada" : "serão anexadas"} a este culto.` : "";
  el.style.display = n ? "block" : "none";
}

function fecharModal() {
  modalOverlay.classList.remove("active");
  editandoId = null;
  fotosDaResposta = null;
}

cultoForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (document.getElementById("cDepartamento").disabled) {
    alert("A lista de departamentos ainda não carregou. Confira a conexão e tente novamente.");
    return;
  }
  const dataInput = document.getElementById("cData").value;
  const [ano, mes, dia] = dataInput.split("-").map(Number);
  const dataCulto = new Date(ano, mes - 1, dia, 12, 0);

  const payload = {
    data: Timestamp.fromDate(dataCulto),
    tipo: document.getElementById("cTipo").value,
    departamentoId: document.getElementById("cDepartamento").value || "",
    departamentoNome: departamentosCultoCache.find((d) => d.id === document.getElementById("cDepartamento").value)?.nome || "",
    tema: document.getElementById("cTema").value,
    pregador: document.getElementById("cPregador").value,
    eventoParte: document.getElementById("cEventoParte").value,
    versiculo: document.getElementById("cVersiculo").value,
    atualizadoEm: serverTimestamp()
  };

  if (editandoId) {
    await updateDoc(doc(db, "cultos", editandoId), {
      ...payload,
      editadoPor: usuarioAtual.nome,
      editadoEm: serverTimestamp()
    });
    await sincronizarEscalasDoCulto(editandoId, payload);
  } else {
    const novoCulto = await addDoc(collection(db, "cultos"), {
      ...payload,
      status: "pendente",
      postadoPor: null,
      postadoEm: null,
      criadoPor: usuarioAtual.uid,
      ...(fotosDaResposta?.fotoPregador ? { fotoPregador: fotosDaResposta.fotoPregador } : {}),
      ...(fotosDaResposta?.fotoLouvor ? { fotoLouvor: fotosDaResposta.fotoLouvor } : {})
    });
    await sincronizarEscalasDoCulto(novoCulto.id, payload);

    const dataFormatada = `${String(dia).padStart(2,"0")}/${String(mes).padStart(2,"0")}`;
    dispararNotificacao(db, usuarioAtual, {
      titulo: `🔔 Novo culto: ${payload.tipo || "Culto"}`,
      mensagem: `Culto marcado pra ${dataFormatada}${payload.tema ? " — " + payload.tema : ""}. Confira no app.`,
      tipo: "culto",
      cor: "#FFB020",
      destino: "dashboard.html"
    });
  }

  cultoForm.reset();
  fecharModal();
});

// ---------- Notificações ----------
async function checarNotificacoes() {
  const visitaRef = doc(db, "visitas", usuarioAtual.uid);
  const visitaSnap = await getDoc(visitaRef);
  const visitas = visitaSnap.exists() ? visitaSnap.data() : {};

  checarColecao("escalas", visitas.ultimaVisitaEscalas, "dotEscala");
  checarColecao("cartazes", visitas.ultimaVisitaCartazes, "dotCartazes");

  setDoc(visitaRef, { ultimaVisitaDashboard: serverTimestamp() }, { merge: true });
}

function checarColecao(nomeColecao, ultimaVisita, idBolinha) {
  const q = query(collection(db, nomeColecao), orderBy("atualizadoEm", "desc"));
  onSnapshot(q, (snapshot) => {
    if (snapshot.empty) return;
    const maisRecente = snapshot.docs[0].data().atualizadoEm;
    const bolinha = document.getElementById(idBolinha);
    if (!bolinha) return;
    if (!ultimaVisita || (maisRecente && maisRecente.toMillis() > ultimaVisita.toMillis())) {
      bolinha.classList.add("active");
    } else {
      bolinha.classList.remove("active");
    }
  }, (erro) => {
    console.error(`Erro ao checar notificações de ${nomeColecao}:`, erro);
  });
}


// ---------- Seção unificada "Pedidos" ----------
let contagemLideresRespondidos = 0;
let contagemPedidosAbertos = 0;

const pedidosSectionToggle = document.getElementById("pedidosSectionToggle");
const pedidosSectionBody = document.getElementById("pedidosSectionBody");
const pedidosSectionSeta = document.getElementById("pedidosSectionSeta");

pedidosSectionToggle.addEventListener("click", () => {
  const aberta = pedidosSectionBody.style.display !== "none";
  pedidosSectionBody.style.display = aberta ? "none" : "block";
  pedidosSectionSeta.classList.toggle("aberta", !aberta);
});

function atualizarBadgePedidos() {
  const badge = document.getElementById("pedidosSectionBadge");
  const total = contagemLideresRespondidos + contagemPedidosAbertos;
  if (total > 0) {
    badge.textContent = total;
    badge.style.display = "inline-block";
  } else {
    badge.style.display = "none";
  }
  atualizarBadgeApp(contagemCultosPendentes + contagemLideresRespondidos + contagemPedidosAbertos);
}


// ---------- Solicitações a líderes ----------
const listaSolicitacoes = document.getElementById("listaSolicitacoes");

function carregarSolicitacoes() {
  const q = query(collection(db, "solicitacoes"), orderBy("criadoEm", "desc"));
  onSnapshot(q, (snapshot) => {
    solicitacoesCache.clear();
    listaSolicitacoes.innerHTML = "";
    let pendentesRespondidos = 0;

    snapshot.docs.forEach((docSnap) => {
      const s = docSnap.data();
      const id = docSnap.id;
      solicitacoesCache.set(id, s);
      if (s.status === "respondido") pendentesRespondidos++;

      const item = document.createElement("div");
      item.className = "solicitacao-item";
      const statusLabel = {
        aguardando: s.visualizadoEm ? "👁️ visualizado, aguardando resposta" : "aguardando resposta",
        respondido: "respondido, revisar",
        aplicado: "já aplicado"
      };
      item.innerHTML = `
        <div class="solicitacao-info">
          <div class="solicitacao-titulo">${escapeHtml(s.titulo)}</div>
          <div class="solicitacao-status ${s.status}">${statusLabel[s.status] || s.status}</div>
        </div>
        ${s.status === "aguardando" ? `<button class="btn" data-id="${id}" data-acao="link"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg> Link</button>` : ""}
        ${(s.status === "respondido" || (s.status === "aplicado" && s.resposta)) ? `<button class="btn btn-mark" data-id="${id}" data-acao="ver"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z"/><circle cx="12" cy="12" r="3"/></svg> Ver</button>` : ""}
        <button class="btn btn-excluir" data-id="${id}" data-acao="excluir" title="Excluir"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg></button>
      `;
      listaSolicitacoes.appendChild(item);
    });

    if (snapshot.empty) {
      listaSolicitacoes.innerHTML = `<p style="color:var(--text-faint); font-size:13px;">Nenhum pedido gerado ainda.</p>`;
    }

    contagemLideresRespondidos = pendentesRespondidos;
    atualizarBadgePedidos();

    listaSolicitacoes.querySelectorAll("button[data-acao]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.id;
        const acao = btn.dataset.acao;
        if (acao === "link") mostrarLink(id);
        else if (acao === "ver") abrirModalResposta(id);
        else if (acao === "excluir") excluirSolicitacao(id);
      });
    });
  });
}

async function excluirSolicitacao(id) {
  const confirmar = await confirmarExclusao("Excluir esse pedido? O link deixa de funcionar.");
  if (!confirmar) return;
  await deleteDoc(doc(db, "solicitacoes", id));
}

// ---------- Modal: nova solicitação ----------
const solicitacaoModalOverlay = document.getElementById("solicitacaoModalOverlay");
const solicitacaoForm = document.getElementById("solicitacaoForm");

document.getElementById("novaSolicitacaoBtn").addEventListener("click", () => {
  solicitacaoForm.reset();
  solicitacaoModalOverlay.classList.add("active");
});
document.getElementById("solicitacaoCancelBtn").addEventListener("click", () => {
  solicitacaoModalOverlay.classList.remove("active");
});
solicitacaoModalOverlay.addEventListener("click", (e) => {
  if (e.target === solicitacaoModalOverlay) solicitacaoModalOverlay.classList.remove("active");
});

solicitacaoForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const dataInput = document.getElementById("sData").value;
  let dataCulto = null;
  if (dataInput) {
    const [ano, mes, dia] = dataInput.split("-").map(Number);
    dataCulto = Timestamp.fromDate(new Date(ano, mes - 1, dia, 12, 0));
  }

  const novoDoc = await addDoc(collection(db, "solicitacoes"), {
    titulo: document.getElementById("sTitulo").value,
    dataCulto,
    status: "aguardando",
    resposta: null,
    criadoPor: usuarioAtual.uid,
    criadoEm: serverTimestamp()
  });

  solicitacaoModalOverlay.classList.remove("active");
  mostrarLink(novoDoc.id);
});

// ---------- Modal: link gerado ----------
const linkModalOverlay = document.getElementById("linkModalOverlay");
const linkGeradoTexto = document.getElementById("linkGeradoTexto");
let linkAtual = "";

function mostrarLink(id) {
  linkAtual = `${window.location.origin}${window.location.pathname.replace("dashboard.html", "")}formulario.html?id=${id}`;
  linkGeradoTexto.textContent = linkAtual;
  linkModalOverlay.classList.add("active");
}

document.getElementById("linkFecharBtn").addEventListener("click", () => {
  linkModalOverlay.classList.remove("active");
});
linkModalOverlay.addEventListener("click", (e) => {
  if (e.target === linkModalOverlay) linkModalOverlay.classList.remove("active");
});
document.getElementById("linkCopiarBtn").addEventListener("click", async () => {
  const btn = document.getElementById("linkCopiarBtn");
  try {
    if (navigator.share) {
      await navigator.share({ title: "SINAL — Formulário do culto", url: linkAtual });
    } else {
      await navigator.clipboard.writeText(linkAtual);
      btn.textContent = "Copiado!";
      setTimeout(() => { btn.textContent = "Copiar link"; }, 1800);
    }
  } catch (e) { /* cancelado */ }
});

// ---------- Modal: ver resposta / aplicar ----------
const respostaModalOverlay = document.getElementById("respostaModalOverlay");
const respostaModalTitulo = document.getElementById("respostaModalTitulo");
const respostaModalCorpo = document.getElementById("respostaModalCorpo");

function abrirModalResposta(id) {
  const s = solicitacoesCache.get(id);
  if (!s || !s.resposta) return;
  respostaAtualId = id;
  respostaModalTitulo.textContent = s.titulo;
  const r = s.resposta;
  respostaModalCorpo.innerHTML = `
    <div class="resposta-linha"><strong>Preenchido por</strong>${escapeHtml(r.nomeLider) || "—"}</div>
    ${r.pregador ? `<div class="resposta-linha"><strong>Pregador</strong>${escapeHtml(r.pregador)}</div>` : ""}
    ${r.tema ? `<div class="resposta-linha"><strong>Tema</strong>${escapeHtml(r.tema)}</div>` : ""}
    ${r.versiculo ? `<div class="resposta-linha"><strong>Versículo</strong>${escapeHtml(r.versiculo)}</div>` : ""}
    ${r.eventoParte ? `<div class="resposta-linha"><strong>Evento à parte</strong>${escapeHtml(r.eventoParte)}</div>` : ""}
    ${(r.fotoPregadorUrl || r.fotoLouvorUrl) ? `<div class="resposta-fotos">${[["Pregador", r.fotoPregadorUrl], ["Louvor", r.fotoLouvorUrl]].filter(([, u]) => u).map(([nome, u]) => `<a class="resposta-foto" href="${escapeHtml(u)}" target="_blank" rel="noopener noreferrer"><img src="${escapeHtml(u)}" alt="Foto ${nome}" loading="lazy"><span>${nome}</span></a>`).join("")}</div>` : ""}
  `;
  respostaModalOverlay.classList.add("active");
}

document.getElementById("respostaFecharBtn").addEventListener("click", () => {
  respostaModalOverlay.classList.remove("active");
});
respostaModalOverlay.addEventListener("click", (e) => {
  if (e.target === respostaModalOverlay) respostaModalOverlay.classList.remove("active");
});

document.getElementById("respostaAplicarBtn").addEventListener("click", async () => {
  const s = solicitacoesCache.get(respostaAtualId);
  if (!s) return;
  respostaModalOverlay.classList.remove("active");

  abrirModalCriacao();
  if (s.dataCulto) document.getElementById("cData").value = formatarDataInput(s.dataCulto);
  document.getElementById("cTipo").value = s.titulo;
  document.getElementById("cTema").value = s.resposta.tema || "";
  document.getElementById("cPregador").value = s.resposta.pregador || "";
  document.getElementById("cVersiculo").value = s.resposta.versiculo || "";
  document.getElementById("cEventoParte").value = s.resposta.eventoParte || "";
  fotosDaResposta = { fotoPregador: s.resposta.fotoPregadorUrl || null, fotoLouvor: s.resposta.fotoLouvorUrl || null };
  atualizarAvisoFotos();

  await updateDoc(doc(db, "solicitacoes", respostaAtualId), { status: "aplicado" });
});

// ---------- Compartilhar pendências no zap ----------
document.getElementById("compartilharPendenciasBtn").addEventListener("click", compartilharPendencias);

async function compartilharPendencias() {
  const btn = document.getElementById("compartilharPendenciasBtn");
  btn.textContent = "Gerando imagem...";
  btn.disabled = true;

  try {
    const cultosPendentes = [...cultosCache.values()]
      .filter((c) => c.status !== "postado")
      .sort((a, b) => a.data.toMillis() - b.data.toMillis());

    const snapCartazes = await getDocs(query(collection(db, "cartazes")));
    const hoje0h = new Date(); hoje0h.setHours(0, 0, 0, 0);
    const cartazesPendentes = snapCartazes.docs
      .map((d) => d.data())
      .filter((c) => c.status !== "postado")
      .map((c) => ({ ...c, atrasado: c.lembreteData ? c.lembreteData.toDate() < hoje0h : false }));

    const pedidosAbertos = [...pedidosCache.values()].filter((p) => p.status === "aberto");

    const blob = await gerarImagemPendencias(cultosPendentes, cartazesPendentes, pedidosAbertos);
    const arquivo = new File([blob], "pendencias-sinal.png", { type: "image/png" });

    if (navigator.canShare && navigator.canShare({ files: [arquivo] })) {
      await navigator.share({ files: [arquivo], title: "Pendências SINAL" });
    } else {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "pendencias-sinal.png";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      alert("Imagem baixada! Agora é só anexar no WhatsApp.");
    }
  } catch (e) {
    if (e.name !== "AbortError") console.error("Erro ao gerar pendências:", e);
  }

  btn.textContent = "📤 Compartilhar pendências no zap";
  btn.disabled = false;
}

function gerarImagemPendencias(cultos, cartazes, pedidos) {
  return new Promise((resolve) => {
    const largura = 520;
    const margem = 32;
    const ESCALA = 2.5;
    const totalItens = cultos.length + cartazes.length + pedidos.length;

    const alturaHeader = 100;
    const alturaSecaoTitulo = 34;
    const alturaLinha = 40;
    const alturaFooter = 40;

    let numSecoes = 0;
    if (cultos.length) numSecoes++;
    if (cartazes.length) numSecoes++;
    if (pedidos.length) numSecoes++;

    const altura = totalItens === 0
      ? alturaHeader + 100 + alturaFooter
      : alturaHeader + numSecoes * alturaSecaoTitulo + totalItens * alturaLinha + alturaFooter + 10;

    const canvas = document.createElement("canvas");
    canvas.width = largura * ESCALA;
    canvas.height = altura * ESCALA;
    const ctx = canvas.getContext("2d");
    ctx.scale(ESCALA, ESCALA);

    ctx.fillStyle = "#0E1016";
    ctx.fillRect(0, 0, largura, altura);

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
    ctx.fillText("SINAL — Pendências", margem + 38, 50);

    const hoje = new Date();
    ctx.fillStyle = "#6B7280";
    ctx.font = "15px Arial, sans-serif";
    ctx.fillText(`${String(hoje.getDate()).padStart(2,"0")}/${String(hoje.getMonth()+1).padStart(2,"0")}`, margem + 38, 74);

    let y = alturaHeader;

    if (totalItens === 0) {
      ctx.fillStyle = "#2EE896";
      ctx.font = "600 20px Arial, sans-serif";
      ctx.fillText("✓ Tudo em dia por aqui", margem, y + 40);
    } else {
      const secoes = [
        { titulo: "CULTOS PENDENTES", itens: cultos.map((c) => {
            const d = c.data.toDate();
            return { texto: c.tipo || "Culto", sub: `${String(d.getDate()).padStart(2,"0")}/${String(d.getMonth()+1).padStart(2,"0")}`, urgente: false };
          }) },
        { titulo: "CARTAZES PENDENTES", itens: cartazes.map((c) => ({ texto: c.titulo, sub: c.atrasado ? "atrasado" : null, urgente: c.atrasado })) },
        { titulo: "PEDIDOS EM ABERTO", itens: pedidos.map((p) => ({ texto: p.titulo, sub: null, urgente: false })) }
      ];

      secoes.forEach((secao) => {
        if (secao.itens.length === 0) return;

        ctx.fillStyle = "#4A5163";
        ctx.font = "600 11px Arial, sans-serif";
        ctx.fillText(secao.titulo, margem, y + 16);
        y += alturaSecaoTitulo;

        secao.itens.forEach((item) => {
          ctx.fillStyle = item.urgente ? "#FF5C5C" : "#E8E9ED";
          ctx.font = "500 15px Arial, sans-serif";
          ctx.fillText(`•  ${item.texto}`, margem, y + 16);

          if (item.sub) {
            ctx.fillStyle = item.urgente ? "#FF5C5C" : "#6B7280";
            ctx.font = "400 11px Arial, sans-serif";
            ctx.textAlign = "right";
            ctx.fillText(item.sub, largura - margem, y + 16);
            ctx.textAlign = "left";
          }
          y += alturaLinha;
        });
      });
    }

    ctx.fillStyle = "#3A4152";
    ctx.font = "11px Arial, sans-serif";
    ctx.fillText("Gerado pelo app SINAL", margem, altura - 16);

    canvas.toBlob((blob) => resolve(blob), "image/png");
  });
}

// ---------- Pedidos de ajuda interna ----------
// A tela de pedidos agora fica em Equipe → Comunidade (comunidade.js).
// Aqui só acompanhamos os pedidos abertos pro selo do app e pra imagem de pendências.
let pedidosCache = new Map();

function carregarPedidos() {
  const q = query(collection(db, "pedidos"), orderBy("criadoEm", "desc"));
  onSnapshot(q, (snapshot) => {
    pedidosCache.clear();
    let abertosCount = 0;
    snapshot.docs.forEach((docSnap) => {
      const p = docSnap.data();
      pedidosCache.set(docSnap.id, p);
      if (p.status === "aberto") abertosCount++;
    });
    contagemPedidosAbertos = abertosCount;
    atualizarBadgePedidos();
  });
}

// ---- Modal detalhe: fechar, editar, excluir e upload ----

document.getElementById("cultoDetalheXBtn")?.addEventListener("click", () => {
  document.getElementById("cultoDetalheFecharBtn").click();
});

document.getElementById("cultoDetalheFecharBtn").addEventListener("click", () => {
  document.getElementById("cultoDetalheOverlay").classList.remove("active");
});

document.getElementById("detalheEditarBtn").addEventListener("click", () => {
  const id = document.getElementById("cultoDetalheOverlay").dataset.cultoAberto;
  if (!id) return;
  document.getElementById("cultoDetalheOverlay").classList.remove("active");
  abrirModalEdicao(id);
});

document.getElementById("detalheExcluirBtn").addEventListener("click", async () => {
  const id = document.getElementById("cultoDetalheOverlay").dataset.cultoAberto;
  if (!id) return;
  document.getElementById("cultoDetalheOverlay").classList.remove("active");
  await excluirCulto(id);
});

document.getElementById("cultoDetalheOverlay").addEventListener("click", (e) => {
  if (e.target === document.getElementById("cultoDetalheOverlay")) {
    document.getElementById("cultoDetalheOverlay").classList.remove("active");
  }
});

document.getElementById("galeriaFileInput").addEventListener("change", async (e) => {
  const arquivos = [...e.target.files];
  e.target.value = "";
  if (!arquivos.length) return;

  const overlay = document.getElementById("cultoDetalheOverlay");
  const cultoId = overlay.dataset.cultoAberto;
  if (!cultoId) return;

  const revisao = await revisarFotos(arquivos);
  if (!revisao) return;

  const status = document.getElementById("galeriaUploadStatus");
  status.style.display = "block";

  // andamento de verdade: barra + o que está acontecendo agora
  const mostrar = (e) => {
    const pct = Math.round((e.prontas / e.total) * 100);
    const partes = [`${e.prontas} de ${e.total} prontas`];
    if (e.preparando) partes.push(`preparando ${e.preparando}`);
    if (e.enviando) partes.push(`enviando ${e.enviando}`);
    status.innerHTML = `<div style="height:6px;border-radius:99px;background:rgba(91,61,245,.18);overflow:hidden;margin-bottom:8px"><i style="display:block;height:100%;width:${Math.max(3, pct)}%;border-radius:99px;background:linear-gradient(90deg,var(--violet),var(--violet-2));transition:width .25s"></i></div>${escapeHtml(partes.join(" · "))}`;
  };
  const est = await enviarFotos({
    itens: revisao.itens, look: revisao.look, intensidade: revisao.intensidade, aoMudar: mostrar,
    enviar: (arq, meta, nome) => uploadFotoCulto(cultoId, arq, meta, nome)
  });
  const ok = est.ok, otimizadas = est.otimizadas, falhas = est.falhas;

  const linhas = [`✓ ${ok} foto(s) enviada(s)`];
  if (otimizadas) linhas.push(`${otimizadas} foto(s) muito grande(s) foi(ram) reduzida(s) para caber no envio (até 16 MP, ainda bem nítida)`);
  status.innerHTML = escapeHtml(linhas.join(" · ")) +
    (falhas.length ? `<br><span style="color:var(--bad)">✕ ${falhas.length} não enviada(s): ${escapeHtml(falhas.slice(0, 3).join("; "))}${falhas.length > 3 ? "…" : ""}</span>` : "");
  setTimeout(() => { status.style.display = "none"; }, falhas.length ? 10000 : 3500);

  const c = cultosCache.get(cultoId);
  const fotos = [];
  if (c?.fotoPregador) fotos.push({ url: c.fotoPregador, legenda: "Pregador" });
  if (c?.fotoLouvor)   fotos.push({ url: c.fotoLouvor,   legenda: "Louvor" });
  await renderGaleriaCulto(cultoId, fotos);
});
