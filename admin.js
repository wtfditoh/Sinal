// ===============================
// SINAL ADMIN • admin.js
// ===============================

import { auth, db } from "./firebase-config.js";
import { uploadImagemSinal } from "./imgbb-upload.js";
import { chamarFuncao } from "./api.js";
import { lerCorCapa } from "./cor-capa.js";
import { EventoCampos } from "./evento-campos.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  collection, addDoc, updateDoc, setDoc, doc, getDoc, getDocs, deleteDoc,
  query, where, orderBy, limit, serverTimestamp, Timestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";


// ===============================
// VARIÁVEIS
// ===============================

let usuarioAtual = null;
let solicitacaoEventoId = null;
let solicitacaoEventoDados = null;

let tituloAtual = "";
let mensagemAtual = "";
let tipoAtual = "geral";
let corAtual = "#FFB020";


// ===============================
// ELEMENTOS
// ===============================

const tituloInput = document.getElementById("titulo");
const mensagemInput = document.getElementById("mensagem");
const destinoSelect = document.getElementById("destino");
const imagemInput = document.getElementById("imagemUrl");

const tituloCount = document.getElementById("tituloCount");
const mensagemCount = document.getElementById("mensagemCount");

const previewTitulo = document.getElementById("previewTitulo");
const previewMensagem = document.getElementById("previewMensagem");
const previewImagem = document.getElementById("previewImagem");


// ===============================
// VERIFICA LOGIN ADMIN
// ===============================

onAuthStateChanged(auth, async (usuario) => {
  if (!usuario) { window.location.href = "index.html"; return; }
  usuarioAtual = usuario;
  console.log("Admin conectado:", usuario.email);
  const params = new URLSearchParams(location.search);
  const pedidoId = params.get("solicitacaoEvento");
  if (pedidoId) await carregarSolicitacaoEvento(pedidoId);
});

async function carregarSolicitacaoEvento(id) {
  const aviso = document.getElementById("eventoSolicitacaoInfo");
  try {
    const snap = await getDoc(doc(db, "pedidosEventoDept", id));
    if (!snap.exists()) throw new Error("A solicitação não foi encontrada.");
    solicitacaoEventoId = id; solicitacaoEventoDados = { id, ...snap.data() };
    const p = solicitacaoEventoDados;
    document.querySelector('[data-secao="eventos"]')?.click();
    if (p.eventoId) {
      if (aviso) { aviso.hidden = false; aviso.innerHTML = `<b>Esta solicitação já foi atendida.</b><span>O evento já está cadastrado no SINAL. <a href="/evento/${encodeURIComponent(p.eventoId)}" target="_blank" rel="noopener">Abrir evento</a>.</span>`; }
      history.replaceState(history.state, "", "/admin.html?secao=eventos");
      solicitacaoEventoId = null; solicitacaoEventoDados = null;
      return;
    }
    // Recupera com segurança um evento que já foi publicado caso a conexão caia
    // antes de a solicitação receber o eventoId.
    const eventosVinculados = await getDocs(query(collection(db, "eventos"), where("pedidoDepartamentoId", "==", id), limit(1)));
    if (!eventosVinculados.empty) {
      const eventoExistente = eventosVinculados.docs[0];
      await updateDoc(doc(db, "pedidosEventoDept", id), { status: "criado", eventoId: eventoExistente.id, eventoLink: `${location.origin}/evento/${eventoExistente.id}`, atualizadoEm: serverTimestamp(), atendidoPor: usuarioAtual?.uid || "admin" });
      chamarFuncao("notificar-lider-evento", { pedidoId: id, status: "criado" }).catch(() => {});
      if (aviso) { aviso.hidden = false; aviso.innerHTML = `<b>Evento já publicado e solicitação vinculada.</b><span><a href="/evento/${encodeURIComponent(eventoExistente.id)}" target="_blank" rel="noopener">Abrir evento criado</a>.</span>`; }
      history.replaceState(history.state, "", "/admin.html?secao=eventos");
      solicitacaoEventoId = null; solicitacaoEventoDados = null;
      return;
    }
    const data = p.data?.toDate ? p.data.toDate() : null;
    const iso = data ? `${data.getFullYear()}-${String(data.getMonth()+1).padStart(2,"0")}-${String(data.getDate()).padStart(2,"0")}` : "";
    const set = (id, value) => { const el = document.getElementById(id); if (el && value != null) el.value = value; };
    set("eventoNome", p.titulo || ""); set("eventoData", iso); set("eventoHorario", p.hora || ""); set("eventoLocal", p.local || "");
    const complemento = [p.categoria && `Tipo: ${p.categoria}`, p.tema && `Tema: ${p.tema}`, p.versiculo && `Versículo: ${p.versiculo}`, p.publico && `Público-alvo: ${p.publico}`, p.estimativa && `Participantes estimados: ${p.estimativa}`, p.dataFim && `Data de término: ${p.dataFim}`, p.necessidades?.length && `Necessidades: ${p.necessidades.join(", ")}`, p.detalhes].filter(Boolean).join("\n\n");
    set("eventoDescricao", complemento);
    if (aviso) { aviso.hidden = false; aviso.innerHTML = `<b>Solicitação de ${escapeHtml(p.departamentoNome || p.dep || "departamento")}</b><span>Os dados básicos foram preenchidos a partir do pedido de ${escapeHtml(p.autorNome || "liderança")}. Complete a capa, inscrições e demais detalhes antes de publicar.</span>`; }
    history.replaceState(history.state, "", `/admin.html?secao=eventos&solicitacaoEvento=${encodeURIComponent(id)}`);
  } catch (e) {
    console.error("Falha ao carregar solicitação de evento:", e);
    if (aviso) { aviso.hidden = false; aviso.textContent = e.message || "Não foi possível carregar os dados da solicitação."; }
  }
}


// ===============================
// CONTADORES DE TEXTO + PREVIEW
// ===============================

if (tituloInput) {
  tituloInput.addEventListener("input", () => {
    tituloAtual = tituloInput.value;
    tituloCount.textContent = tituloAtual.length;
    atualizarPreview();
  });
}

if (mensagemInput) {
  mensagemInput.addEventListener("input", () => {
    mensagemAtual = mensagemInput.value;
    mensagemCount.textContent = mensagemAtual.length;
    atualizarPreview();
  });
}

if (imagemInput) {
  imagemInput.addEventListener("input", () => {
    atualizarPreview();
  });
}


function atualizarPreview() {

  if (previewTitulo && previewMensagem) {
    previewTitulo.textContent = tituloAtual || "Título da notificação";
    previewMensagem.textContent = mensagemAtual || "A mensagem aparecerá aqui conforme você digita.";
  }

  if (previewImagem) {
    const url = imagemInput?.value.trim();
    if (url) {
      previewImagem.src = url;
      previewImagem.style.display = "block";
    } else {
      previewImagem.style.display = "none";
    }
  }

}


// ===============================
// CHIPS DE MENSAGENS RÁPIDAS
// ===============================

const chips = document.querySelectorAll(".chip");

chips.forEach((chip) => {

  chip.addEventListener("click", () => {

    const titulo = chip.dataset.title;
    const mensagem = chip.dataset.message;

    tituloInput.value = titulo;
    mensagemInput.value = mensagem;

    tituloAtual = titulo;
    mensagemAtual = mensagem;

    tipoAtual = chip.dataset.tipo || "geral";
    corAtual = chip.dataset.cor || "#FFB020";

    if (destinoSelect && chip.dataset.destino) {
      destinoSelect.value = chip.dataset.destino;
    }

    tituloCount.textContent = titulo.length;
    mensagemCount.textContent = mensagem.length;

    atualizarPreview();

  });

});


// ===============================
// MODAL DE CONFIRMAÇÃO
// ===============================

const btnEnviar = document.getElementById("btnEnviar");
const confirmModal = document.getElementById("confirmModal");
const cancelarEnvio = document.getElementById("cancelarEnvio");
const confirmarEnvio = document.getElementById("confirmarEnvio");


if (btnEnviar) {
  btnEnviar.addEventListener("click", () => {

    if (!tituloAtual || !mensagemAtual) {
      mostrarToast("Atenção", "Preencha o título e a mensagem.");
      return;
    }

    confirmModal.classList.remove("hidden");

  });
}

if (cancelarEnvio) {
  cancelarEnvio.addEventListener("click", () => {
    confirmModal.classList.add("hidden");
  });
}

if (confirmarEnvio) {
  confirmarEnvio.addEventListener("click", () => {
    confirmModal.classList.add("hidden");
    enviarNotificacao();
  });
}


// ===============================
// FUNÇÃO TOAST
// ===============================

function mostrarToast(titulo, mensagem) {

  const toast = document.getElementById("toast");
  const toastTitulo = document.getElementById("toastTitulo");
  const toastMensagem = document.getElementById("toastMensagem");

  toastTitulo.textContent = titulo;
  toastMensagem.textContent = mensagem;

  toast.classList.remove("hidden");

  setTimeout(() => {
    toast.classList.add("hidden");
  }, 4000);

}


// ===============================
// ENVIO DA NOTIFICAÇÃO
// ===============================

async function enviarNotificacao() {

  const btnText = document.getElementById("btnText");
  const btnIcon = document.getElementById("btnIcon");
  const loadingScreen = document.getElementById("loadingScreen");

  try {

    if (loadingScreen) loadingScreen.classList.remove("hidden");
    if (btnText) btnText.textContent = "Enviando...";
    if (btnIcon) btnIcon.textContent = "⏳";

    const destinoPagina = destinoSelect?.value || "dashboard.html";
    const linkCompleto = `${window.location.origin}/${destinoPagina}`;
    const imagemUrl = imagemInput?.value.trim() || null;

    // Salva o registro no histórico ANTES de enviar, pra não perder o registro
    // mesmo se o envio falhar no meio do caminho
    const registro = await addDoc(collection(db, "notificacoes"), {
      titulo: tituloAtual,
      mensagem: mensagemAtual,
      tipo: tipoAtual,
      cor: corAtual,
      destino: destinoPagina,
      imagemUrl: imagemUrl,
      enviadoPor: usuarioAtual?.email || "admin",
      data: serverTimestamp(),
      totalEnviados: 0,
      status: "enviando"
    });

    const resposta = await chamarFuncao("enviar-notificacao", {
        titulo: tituloAtual,
        mensagem: mensagemAtual,
        link: linkCompleto,
        imagem: imagemUrl,
        id: registro.id
      });

    if (!resposta.ok) throw new Error("Falha no envio");

    const resultado = await resposta.json();

    // Atualiza o registro com o total real de dispositivos alcançados
    await updateDoc(doc(db, "notificacoes", registro.id), {
      totalEnviados: resultado.enviados || 0,
      status: "enviada"
    });

    mostrarToast("Sucesso", `Notificação enviada para ${resultado.enviados || 0} dispositivo(s).`);

    // Limpa o formulário
    tituloInput.value = "";
    mensagemInput.value = "";
    if (imagemInput) imagemInput.value = "";

    tituloAtual = "";
    mensagemAtual = "";
    tipoAtual = "geral";
    corAtual = "#FFB020";

    tituloCount.textContent = "0";
    mensagemCount.textContent = "0";

    atualizarPreview();
    carregarHistorico();
    atualizarDashboard();

  } catch (error) {

    console.error("Erro ao enviar:", error);
    mostrarToast("Erro", error.message);

  } finally {

    if (loadingScreen) loadingScreen.classList.add("hidden");
    if (btnText) btnText.textContent = "Enviar notificação";
    if (btnIcon) btnIcon.textContent = "🚀";

  }

}


// ===============================
// HISTÓRICO DE NOTIFICAÇÕES
// ===============================

const historico = document.getElementById("historico");
const deviceCount = document.getElementById("deviceCount");
const lastSend = document.getElementById("lastSend");
const todayCount = document.getElementById("todayCount");


// Rótulo amigável por categoria, pro selo do histórico
const NOMES_TIPO = {
  culto: "Culto",
  escala: "Escala",
  aviso: "Aviso",
  urgente: "Urgente",
  oracao: "Oração",
  evento: "Evento",
  geral: "Geral"
};

function formatarDataHistorico(data) {

  if (!data) return "agora mesmo";

  const agora = Date.now();
  const diffMin = Math.round((agora - data.getTime()) / 60000);

  if (diffMin < 1) return "agora mesmo";
  if (diffMin < 60) return `há ${diffMin} min`;

  const diffHoras = Math.round(diffMin / 60);
  if (diffHoras < 24) return `há ${diffHoras}h`;

  return data.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

}


async function carregarHistorico() {

  if (!historico) return;

  try {

    const q = query(collection(db, "notificacoes"), orderBy("data", "desc"), limit(20));
    const resultado = await getDocs(q);

    if (resultado.empty) {
      historico.innerHTML = "";
      return;
    }

    historico.innerHTML = "";

    resultado.forEach((item) => {

      const dados = item.data();
      const data = dados.data?.toDate ? dados.data.toDate() : null;
      const cor = dados.cor || "#FFB020";
      const nomeTipo = NOMES_TIPO[dados.tipo] || "Geral";

      const el = document.createElement("div");
      el.className = "history-item";
      el.style.borderLeftColor = cor;

      el.innerHTML = `
        <div class="history-badge" style="background:${cor}22; color:${cor};">${nomeTipo}</div>
        <div class="history-top">
          <div class="history-title">${escapeHtml(dados.titulo)}</div>
          <div class="history-date">${formatarDataHistorico(data)}</div>
        </div>
        <div class="history-message">${escapeHtml(dados.mensagem)}</div>
        <div class="history-footer">
          <div class="history-status">✓ ${dados.totalEnviados || 0} dispositivo(s)</div>
          <button type="button" class="history-repeat" data-id="${item.id}">🔁 Reenviar</button>
        </div>
      `;

      historico.appendChild(el);

    });

    historico.querySelectorAll(".history-repeat").forEach((btn) => {
      btn.addEventListener("click", () => reenviarDoHistorico(btn.dataset.id));
    });

  } catch (error) {
    console.error("Erro histórico:", error);
  }

}


function escapeHtml(texto) {
  const div = document.createElement("div");
  div.innerText = texto || "";
  return div.innerHTML;
}


// Preenche o formulário de novo com os dados de um envio antigo,
// pra facilitar mandar uma mensagem parecida sem digitar tudo de novo
async function reenviarDoHistorico(id) {

  const q = query(collection(db, "notificacoes"), orderBy("data", "desc"), limit(20));
  const resultado = await getDocs(q);
  const encontrado = resultado.docs.find((d) => d.id === id);

  if (!encontrado) return;

  const dados = encontrado.data();

  tituloInput.value = dados.titulo || "";
  mensagemInput.value = dados.mensagem || "";
  if (imagemInput) imagemInput.value = dados.imagemUrl || "";
  if (destinoSelect) destinoSelect.value = dados.destino || "dashboard.html";

  tituloAtual = dados.titulo || "";
  mensagemAtual = dados.mensagem || "";
  tipoAtual = dados.tipo || "geral";
  corAtual = dados.cor || "#FFB020";

  tituloCount.textContent = tituloAtual.length;
  mensagemCount.textContent = mensagemAtual.length;

  atualizarPreview();
  window.scrollTo({ top: 0, behavior: "smooth" });
  mostrarToast("Pronto", "Formulário preenchido. Confere e clica em enviar.");

}


// ===============================
// ATUALIZAR DASHBOARD (contadores)
// ===============================

async function atualizarDashboard() {

  try {

    // Último envio (o mais recente de todos)
    const qUltimo = query(collection(db, "notificacoes"), orderBy("data", "desc"), limit(1));
    const resultadoUltimo = await getDocs(qUltimo);

    if (!resultadoUltimo.empty) {
      const ultima = resultadoUltimo.docs[0].data();
      const data = ultima.data?.toDate ? ultima.data.toDate() : null;
      lastSend.textContent = formatarDataHistorico(data);
    } else {
      lastSend.textContent = "Nenhum envio ainda";
    }

    // Enviadas HOJE de verdade (consulta separada, filtrando por data)
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);

    const qHoje = query(
      collection(db, "notificacoes"),
      where("data", ">=", Timestamp.fromDate(hoje))
    );
    const resultadoHoje = await getDocs(qHoje);
    todayCount.textContent = resultadoHoje.size;

    // Dispositivos com token registrado + total de usuários (mesma consulta)
    const usuariosSnapshot = await getDocs(collection(db, "usuarios"));
    let dispositivos = 0;

    usuariosSnapshot.forEach((doc) => {
      const dados = doc.data();
      if (dados.push?.token) dispositivos++;
    });

    deviceCount.textContent = dispositivos;

    const userCount = document.getElementById("userCount");
    if (userCount) userCount.textContent = usuariosSnapshot.size;

    // Total de cultos cadastrados
    const cultoCount = document.getElementById("cultoCount");
    if (cultoCount) {
      const cultosSnapshot = await getDocs(collection(db, "cultos"));
      cultoCount.textContent = cultosSnapshot.size;
    }

    // Atividade recente (mesma coleção "atividades" que o app já alimenta)
    const atividadeContainer = document.getElementById("atividadeRecente");
    if (atividadeContainer) {
      const qAtividade = query(collection(db, "atividades"), orderBy("criadoEm", "desc"), limit(10));
      const resultadoAtividade = await getDocs(qAtividade);

      if (resultadoAtividade.empty) {
        atividadeContainer.innerHTML = '<p style="color:var(--faint); font-size:12.5px;">Nenhuma atividade ainda.</p>';
      } else {
        atividadeContainer.innerHTML = resultadoAtividade.docs.map((docSnap) => {
          const a = docSnap.data();
          const data = a.criadoEm?.toDate ? a.criadoEm.toDate() : null;
          return `
            <div class="atividade-item">
              <div class="atividade-ponto"></div>
              <div class="atividade-texto"><strong>${escapeHtml(a.usuario)}</strong> ${escapeHtml(a.texto)}</div>
              <div class="atividade-tempo">${formatarDataHistorico(data)}</div>
            </div>
          `;
        }).join("");
      }
    }

  } catch (error) {
    console.error("Erro dashboard:", error);
  }

}


// ===============================
// MÓDULO: AVISOS (publica no Mural do app)
// ===============================

const btnPublicarAviso = document.getElementById("btnPublicarAviso");

if (btnPublicarAviso) {
  btnPublicarAviso.addEventListener("click", async () => {

    const titulo = document.getElementById("avisoTitulo").value.trim();
    const conteudo = document.getElementById("avisoConteudo").value.trim();
    const categoria = document.getElementById("avisoCategoria").value;

    if (!titulo || !conteudo) {
      mostrarToast("Atenção", "Preenche o título e o conteúdo do aviso.");
      return;
    }

    const avisoBtnText = document.getElementById("avisoBtnText");
    const avisoBtnIcon = document.getElementById("avisoBtnIcon");

    try {

      avisoBtnText.textContent = "Publicando...";
      avisoBtnIcon.textContent = "⏳";

      // Publica direto no mural que o app já usa - assim a equipe vê
      // no mesmo lugar de sempre, com um selo de "aviso oficial"
      await addDoc(collection(db, "mural"), {
        texto: conteudo,
        titulo: titulo,
        categoria: categoria,
        tipo: "aviso",
        autor: "Administração",
        criadoPor: usuarioAtual?.uid || "admin",
        criadoEm: serverTimestamp()
      });

      // Dispara a notificação push também
      const linkCompleto = `${window.location.origin}/dashboard.html`;

      const registro = await addDoc(collection(db, "notificacoes"), {
        titulo: `📢 ${titulo}`,
        mensagem: conteudo,
        tipo: "aviso",
        cor: "#6D28D9",
        destino: "dashboard.html",
        imagemUrl: null,
        enviadoPor: usuarioAtual?.email || "admin",
        data: serverTimestamp(),
        totalEnviados: 0,
        status: "enviando"
      });

      const resposta = await chamarFuncao("enviar-notificacao", { titulo: `📢 ${titulo}`, mensagem: conteudo, link: linkCompleto });

      if (resposta.ok) {
        const resultado = await resposta.json();
        await updateDoc(doc(db, "notificacoes", registro.id), {
          totalEnviados: resultado.enviados || 0,
          status: "enviada"
        });
      }

      mostrarToast("Sucesso", "Aviso publicado no mural e notificação enviada.");

      document.getElementById("avisoTitulo").value = "";
      document.getElementById("avisoConteudo").value = "";

      carregarHistorico();
      atualizarDashboard();

    } catch (error) {
      console.error("Erro ao publicar aviso:", error);
      mostrarToast("Erro", "Não foi possível publicar o aviso.");
    } finally {
      avisoBtnText.textContent = "Publicar aviso";
      avisoBtnIcon.textContent = "📢";
    }

  });
}


// ===============================
// MÓDULO: EVENTOS
// ===============================


const _v = (id) => (document.getElementById(id)?.value || "").trim();
const _linhas = (id) => _v(id).split("\n").map((l) => l.trim()).filter(Boolean);
EventoCampos.init("create");
function limparFormEvento() {
  ["eventoNome","eventoData","eventoHorario","eventoLocal","eventoDescricao","eventoBanner","eventoGaleria","eventoCamisa","eventoAvisos","eventoVagas","eventoEndereco","eventoIngressos","eventoProgramacao","eventoFaq","eventoZap","eventoPix","eventoPixNome","eventoPixCidade"].forEach((i) => { const e = document.getElementById(i); if (e) e.value = ""; });
  EventoCampos.clear("create");
  const controle = document.getElementById("eventoControleEntrada"); if (controle) controle.checked = false;
  document.querySelectorAll("#eventoTamanhos input").forEach(x=>x.checked=false);
  ["eventoBannerArquivo","eventoGaleriaArquivos","eventoCamisaArquivo"].forEach(i => { const e=document.getElementById(i); if(e)e.value=""; });
}
const btnPublicarEvento = document.getElementById("btnPublicarEvento");

if (btnPublicarEvento) {
  btnPublicarEvento.addEventListener("click", async () => {

    const nome = document.getElementById("eventoNome").value.trim();
    const dataInput = document.getElementById("eventoData").value;
    const horario = document.getElementById("eventoHorario").value.trim();
    const local = document.getElementById("eventoLocal").value.trim();
    const descricao = document.getElementById("eventoDescricao").value.trim();
    const banner = document.getElementById("eventoBanner").value.trim();
    const vagasTxt = document.getElementById("eventoVagas").value.trim();
    const vagas = vagasTxt ? Math.max(1, parseInt(vagasTxt, 10) || 0) : null;
    const inscricoesAbertas = document.getElementById("eventoInscricoes").checked;

    if (!nome || !dataInput) {
      mostrarToast("Atenção", "Preenche pelo menos o nome e a data do evento.");
      return;
    }
    if (_v("eventoPix") && (!_v("eventoPixNome") || !_v("eventoPixCidade"))) {
      mostrarToast("Dados do Pix", "Informe o nome do titular e a cidade da chave Pix para gerar o QR Code com valor.");
      return;
    }

    const eventoBtnText = document.getElementById("eventoBtnText");
    const eventoBtnIcon = document.getElementById("eventoBtnIcon");

    try {

      if (eventoBtnText) eventoBtnText.textContent = "Publicando...";
      if (eventoBtnIcon) eventoBtnIcon.textContent = "⏳";

      const [ano, mes, dia] = dataInput.split("-").map(Number);
      const dataEvento = Timestamp.fromDate(new Date(ano, mes - 1, dia, 12, 0));

      let eventoSalvo = false;
      const camposEvento = EventoCampos.get("create");
      const controleQR = document.getElementById("eventoControleEntrada");
      if (camposEvento.produtos.length || camposEvento.ingressos.some(t => ["combo","produto"].includes(t.tipo))) if (controleQR) controleQR.checked = true;
      const eventoCriadoRef = await addDoc(collection(db, "eventos"), {
        nome,
        data: dataEvento,
        horario: horario || null,
        local: local || null,
        descricao: descricao || null,
        banner: banner || null,
        galeria: _linhas("eventoGaleria").slice(0, 12),
        camisa: _v("eventoCamisa") || null,
        tamanhosCamisa: [...document.querySelectorAll("#eventoTamanhos input:checked")].map(x=>x.value),
        avisos: _linhas("eventoAvisos").slice(0, 20),
        controleEntrada: document.getElementById("eventoControleEntrada")?.checked === true,
        corCapa: lerCorCapa(document.getElementById("eventoBanner")),
        vagas: vagas || null,
        inscricoesAbertas,
        endereco: _v("eventoEndereco") || null,
        whatsapp: _v("eventoZap").replace(/\D/g, "") || null,
        pix: _v("eventoPix") || null,
        pixNome: _v("eventoPixNome") || null,
        pixCidade: _v("eventoPixCidade") || null,
        ...camposEvento,
        controleEntrada: controleQR?.checked === true,
        criadoPor: usuarioAtual?.uid || "admin",
        ...(solicitacaoEventoDados?.dep ? { departamentoId: solicitacaoEventoDados.dep, departamentoNome: solicitacaoEventoDados.departamentoNome || solicitacaoEventoDados.dep } : {}),
        ...(solicitacaoEventoId ? { pedidoDepartamentoId: solicitacaoEventoId } : {}),
        criadoEm: serverTimestamp()
      });
      eventoSalvo = true;
      if (solicitacaoEventoId) {
        let pedidoVinculado = false;
        try {
          await updateDoc(doc(db, "pedidosEventoDept", solicitacaoEventoId), { status: "criado", eventoId: eventoCriadoRef.id, eventoLink: `${location.origin}/evento/${eventoCriadoRef.id}`, atualizadoEm: serverTimestamp(), atendidoPor: usuarioAtual?.uid || "admin" });
          chamarFuncao("notificar-lider-evento", { pedidoId: solicitacaoEventoId, status: "criado" }).catch(() => {});
          if (document.getElementById("eventoSolicitacaoInfo")) document.getElementById("eventoSolicitacaoInfo").innerHTML = "<b>Evento publicado e solicitação concluída.</b><span>A liderança foi avisada e já pode abrir o evento.</span>";
          pedidoVinculado = true;
        } catch (e) {
          console.error("Evento criado, mas não foi possível atualizar o pedido de origem:", e);
          mostrarToast("Evento publicado", "A conexão falhou ao vincular o pedido. Recarregue a página para concluir a vinculação automaticamente.");
          const aviso = document.getElementById("eventoSolicitacaoInfo");
          if (aviso) aviso.innerHTML = "<b>Evento publicado; falta concluir o vínculo.</b><span>Recarregue esta página. O SINAL vai localizar o evento já criado e atualizar a solicitação sem duplicá-lo.</span>";
        }
        if (pedidoVinculado) {
          solicitacaoEventoId = null; solicitacaoEventoDados = null;
          history.replaceState(history.state, "", "/admin.html?secao=eventos");
        } else {
          const publicar = document.getElementById("btnPublicarEvento"); if (publicar) publicar.disabled = true;
        }
      }
      limparFormEvento();

      // Notifica a equipe (se falhar, o evento já está salvo)
      try {
      const linkCompleto = `${window.location.origin}/eventos.html`;
      const dataFormatada = `${String(dia).padStart(2,"0")}/${String(mes).padStart(2,"0")}`;
      const mensagemNotificacao = `${nome} — ${dataFormatada}${horario ? " às " + horario : ""}. Confira no app.`;

      const registro = await addDoc(collection(db, "notificacoes"), {
        titulo: `🎉 Novo evento: ${nome}`,
        mensagem: mensagemNotificacao,
        tipo: "evento",
        cor: "#FFB020",
        destino: "eventos.html",
        imagemUrl: banner || null,
        enviadoPor: usuarioAtual?.email || "admin",
        data: serverTimestamp(),
        totalEnviados: 0,
        status: "enviando"
      });

      const resposta = await chamarFuncao("enviar-notificacao", {
          titulo: `🎉 Novo evento: ${nome}`,
          mensagem: mensagemNotificacao,
          link: linkCompleto,
          imagem: banner || null
        });

      if (resposta.ok) {
        const resultado = await resposta.json();
        await updateDoc(doc(db, "notificacoes", registro.id), {
          totalEnviados: resultado.enviados || 0,
          status: "enviada"
        });
      }

      mostrarToast("Sucesso", "Evento publicado e notificação enviada.");
      } catch (errNotif) {
        console.error("Evento salvo, mas a notificação falhou:", errNotif);
        mostrarToast("Evento publicado", "Salvo com sucesso, mas a notificação não foi enviada.");
      }

      carregarHistorico();
      atualizarDashboard();

    } catch (error) {
      console.error("Erro ao publicar evento:", error);
      mostrarToast("Erro ao publicar", "Não foi possível salvar o evento (" + (error?.code || error?.message || "erro desconhecido") + ").");
    } finally {
      if (eventoBtnText) eventoBtnText.textContent = "Publicar evento";
      if (eventoBtnIcon) eventoBtnIcon.textContent = "🎉";
    }

  });
}


// ===============================
// MÓDULO: USUÁRIOS
// ===============================

let usuariosCache = [];

const buscaUsuario = document.getElementById("buscaUsuario");
const listaUsuarios = document.getElementById("listaUsuarios");

async function carregarUsuarios() {

  if (!listaUsuarios) return;

  try {
    const snapshot = await getDocs(collection(db, "usuarios"));
    usuariosCache = snapshot.docs.map((d) => ({ uid: d.id, ...d.data() }));
    renderUsuarios();
  } catch (erro) {
    console.error("Erro ao carregar usuários:", erro);
  }

}

function renderUsuarios() {

  const termo = (buscaUsuario?.value || "").trim().toLowerCase();
  const filtrados = usuariosCache.filter((u) => (u.nome || "").toLowerCase().includes(termo));

  if (filtrados.length === 0) {
    listaUsuarios.innerHTML = '<p style="color:var(--faint); font-size:12.5px;">Nenhum usuário encontrado.</p>';
    return;
  }

  listaUsuarios.innerHTML = filtrados.map((u) => {

    const iniciais = (u.nome || "?").trim().charAt(0).toUpperCase();
    const temToken = !!u.push?.token;

    return `
      <div class="usuario-item">
        <div class="usuario-avatar">${iniciais}</div>
        <div class="usuario-info">
          <div class="usuario-nome">
            ${escapeHtml(u.nome || "sem nome")}
            ${u.bloqueado ? '<span class="usuario-tag-bloqueado">Bloqueado</span>' : ""}
          </div>
          <div class="usuario-meta">${temToken ? "🔔 notificações ativas" : "🔕 sem notificação"} · ${u.papel || "membro"}</div>
          <div class="usuario-acoes">
            <select class="usuario-select" data-uid="${u.uid}" data-acao="papel">
              <option value="membro" ${u.papel === "membro" ? "selected" : ""}>Membro</option>
              <option value="admin" ${u.papel === "admin" ? "selected" : ""}>Admin</option>
              <option value="lider" disabled ${u.papel === "lider" ? "selected" : ""}>Líder</option>
              <option value="visitante" ${u.papel === "visitante" ? "selected" : ""}>Visitante</option>
            </select>
            <button type="button" class="usuario-btn" data-uid="${u.uid}" data-acao="${u.bloqueado ? "desbloquear" : "bloquear"}">
              ${u.bloqueado ? "🔓 Desbloquear" : "🔒 Bloquear"}
            </button>
            <button type="button" class="usuario-btn perigo" data-uid="${u.uid}" data-acao="excluir">🗑 Excluir</button>
          </div>
        </div>
      </div>
    `;

  }).join("");

  // Trocar cargo (só Firestore, não precisa de function)
  listaUsuarios.querySelectorAll('[data-acao="papel"]').forEach((select) => {
    select.addEventListener("change", async () => {
      await updateDoc(doc(db, "usuarios", select.dataset.uid), { papel: select.value });
      mostrarToast("Sucesso", "Cargo atualizado.");
      carregarUsuarios();
    });
  });

  // Bloquear / desbloquear / excluir (via Netlify Function, mexe na conta de login de verdade)
  listaUsuarios.querySelectorAll('[data-acao="bloquear"], [data-acao="desbloquear"], [data-acao="excluir"]').forEach((btn) => {
    btn.addEventListener("click", async () => {

      const uid = btn.dataset.uid;
      const acao = btn.dataset.acao;

      if (acao === "excluir" && !confirm("Excluir esse usuário? A conta de login dele também será apagada. Isso não pode ser desfeito.")) return;
      if (acao === "bloquear" && !confirm("Bloquear esse usuário? Ele será desconectado e não vai conseguir logar de novo até você desbloquear.")) return;

      btn.disabled = true;
      btn.textContent = "Aguarde...";

      try {

        const resposta = await chamarFuncao("gerenciar-usuario", { uid, acao });

        if (!resposta.ok) throw new Error("Falha na operação");

        mostrarToast("Sucesso", `Usuário ${acao === "excluir" ? "excluído" : acao === "bloquear" ? "bloqueado" : "desbloqueado"}.`);
        carregarUsuarios();

      } catch (erro) {
        console.error(erro);
        mostrarToast("Erro", "Não foi possível completar essa ação. Confere se a function 'gerenciar-usuario' está publicada.");
        btn.disabled = false;
      }

    });
  });

}

if (buscaUsuario) {
  buscaUsuario.addEventListener("input", renderUsuarios);
}


// ===============================
// MÓDULO: CONFIGURAÇÕES
// ===============================

async function carregarConfiguracoes() {

  const campo = document.getElementById("cfgNomeIgreja");
  if (!campo) return;

  try {

    const snap = await getDocs(query(collection(db, "configuracoes")));
    const docConfig = snap.docs.find((d) => d.id === "app");

    if (docConfig) {
      const c = docConfig.data();
      document.getElementById("cfgNomeIgreja").value = c.nomeIgreja || "";
      document.getElementById("cfgLogo").value = c.logo || "";
      document.getElementById("cfgCor").value = c.corPrincipal || "#FFB020";
      document.getElementById("cfgHorarios").value = c.horarios || "";
      document.getElementById("cfgLinks").value = c.links || "";
      document.getElementById("cfgContato").value = c.contato || "";
    }

  } catch (erro) {
    console.error("Erro ao carregar configurações:", erro);
  }

}

const btnSalvarConfig = document.getElementById("btnSalvarConfig");

if (btnSalvarConfig) {
  btnSalvarConfig.addEventListener("click", async () => {

    const cfgBtnText = document.getElementById("cfgBtnText");
    const cfgBtnIcon = document.getElementById("cfgBtnIcon");

    try {

      cfgBtnText.textContent = "Salvando...";
      cfgBtnIcon.textContent = "⏳";

      await setDoc(doc(db, "configuracoes", "app"), {
        nomeIgreja: document.getElementById("cfgNomeIgreja").value.trim(),
        logo: document.getElementById("cfgLogo").value.trim(),
        corPrincipal: document.getElementById("cfgCor").value,
        horarios: document.getElementById("cfgHorarios").value.trim(),
        links: document.getElementById("cfgLinks").value.trim(),
        contato: document.getElementById("cfgContato").value.trim(),
        atualizadoEm: serverTimestamp()
      }, { merge: true });

      mostrarToast("Sucesso", "Configurações salvas.");

    } catch (erro) {
      console.error(erro);
      mostrarToast("Erro", "Não foi possível salvar as configurações.");
    } finally {
      cfgBtnText.textContent = "Salvar configurações";
      cfgBtnIcon.textContent = "💾";
    }

  });
}


// ===============================
// INICIAR PAINEL
// ===============================

carregarHistorico();
carregarUsuarios();
carregarConfiguracoes();
atualizarDashboard();


// ===============================
// MÓDULO: CADASTRAR USUÁRIO
// ===============================

const btnCadastrarUsuario = document.getElementById("btnCadastrarUsuario");

if (btnCadastrarUsuario) {
  btnCadastrarUsuario.addEventListener("click", async () => {
    
    const nome = document.getElementById("novoUsuarioNome").value.trim();
    const senha = document.getElementById("novoUsuarioSenha").value;
    const papel = document.getElementById("novoUsuarioPapel").value;
    
    if (!nome || !senha) {
      mostrarToast("Atenção", "Preencha nome e senha.");
      return;
    }
    
    if (senha.length < 6) {
      mostrarToast("Atenção", "A senha deve ter pelo menos 6 caracteres.");
      return;
    }
    
    const btnText = document.getElementById("cadUsuarioBtnText");
    btnCadastrarUsuario.disabled = true;
    btnText.textContent = "Cadastrando...";
    
    try {
      const resposta = await chamarFuncao("criar-usuario", { nome, senha, papel });
      
      const dados = await resposta.json();
      
      if (!resposta.ok) {
        throw new Error(dados.erro || "Erro ao cadastrar");
      }
      
      mostrarToast("Sucesso", `Usuário ${nome} cadastrado!`);
      
      document.getElementById("novoUsuarioNome").value = "";
      document.getElementById("novoUsuarioSenha").value = "";
      document.getElementById("novoUsuarioPapel").value = "membro";
      
      carregarUsuarios();
      atualizarDashboard();
      
    } catch (erro) {
      console.error("Erro ao cadastrar:", erro);
      mostrarToast("Erro", erro.message || "Não foi possível cadastrar o usuário.");
    } finally {
      btnCadastrarUsuario.disabled = false;
      btnText.textContent = "Cadastrar usuário";
    }
  });
}


// ===============================
// MODO MANUTENÇÃO
// ===============================

async function carregarModoManutencao() {

  const toggle = document.getElementById("toggleManutencao");
  const track = document.getElementById("toggleTrack");
  const thumb = document.getElementById("toggleThumb");
  const status = document.getElementById("manutencaoStatus");
  const aviso = document.getElementById("manutencaoAviso");

  if (!toggle) return;

  function aplicarEstado(ativo) {
    toggle.checked = ativo;
    track.style.background = ativo ? "var(--red)" : "var(--border)";
    thumb.style.transform = ativo ? "translateX(24px)" : "translateX(0)";
    status.textContent = ativo ? "⚠️ Ativo — app bloqueado pra todos os usuários" : "✓ Desativado — app funcionando normalmente";
    status.style.color = ativo ? "var(--red)" : "var(--green)";
    aviso.style.display = ativo ? "block" : "none";
  }

  // Carrega o estado atual do Firestore
  try {
    const snap = await getDocs(query(collection(db, "configuracoes")));
    const docCfg = snap.docs.find((d) => d.id === "app");
    const emManutencao = docCfg?.data()?.modoManutencao === "on";
    aplicarEstado(emManutencao);
  } catch (e) {
    status.textContent = "Erro ao verificar.";
  }

  // Quando o usuário muda o toggle, salva no Firestore imediatamente
  toggle.addEventListener("change", async () => {
    const novoEstado = toggle.checked;
    aplicarEstado(novoEstado);

    try {
     await setDoc(doc(db, "configuracoes", "app"), {
  modoManutencao: novoEstado ? "on" : "off",
  atualizadoEm: serverTimestamp()
}, { merge: true });
      mostrarToast(
        novoEstado ? "Manutenção ativada" : "Manutenção desativada",
        novoEstado
          ? "O app está bloqueado. Ninguém consegue fazer login."
          : "O app voltou ao normal."
      );
    } catch (e) {
      console.error("Erro ao salvar modo manutenção:", e);
      mostrarToast("Erro", "Não foi possível salvar. Tenta de novo.");
      aplicarEstado(!novoEstado); // reverte o toggle se falhar
    }
  });

}

carregarModoManutencao();

// ===============================
// MÓDULO: AGENDA PÚBLICA
// ===============================



let agEnviando = false;

const agUploadArea = document.getElementById("agUploadArea");
const agFileInput = document.getElementById("agFileInput");
const agPreview = document.getElementById("agPreview");
const agPreviewImg = document.getElementById("agPreviewImg");
const agRemoverBanner = document.getElementById("agRemoverBanner");
const agUploadIcone = document.getElementById("agUploadIcone");
const agUploadTexto = document.getElementById("agUploadTexto");
const agUploadHint = document.getElementById("agUploadHint");

// --- Upload de banner ---

if (agUploadArea) {
  agUploadArea.addEventListener("click", () => {
    if (!agEnviando) agFileInput.click();
  });
}

if (agFileInput) {
  agFileInput.addEventListener("change", async (e) => {
    const arquivo = e.target.files[0];
    if (!arquivo) return;

    if (arquivo.size > 4 * 1024 * 1024) {
      mostrarToast("Atenção", "Imagem muito grande. Máximo 4MB.");
      return;
    }

    agEnviando = true;
    agUploadIcone.textContent = "⏳";
    agUploadTexto.textContent = "Enviando...";
    agUploadHint.textContent = "Aguarde";

    try {
      const dados = await uploadImagemSinal(arquivo);

      if (dados.success) {
        document.getElementById("agBannerUrl").value = dados.data.url;
        agPreviewImg.src = dados.data.url;
        agPreview.style.display = "block";
        agUploadIcone.textContent = "✅";
        agUploadTexto.textContent = "Banner pronto!";
        agUploadHint.textContent = "Clique pra trocar";
      } else {
        throw new Error("Falha no upload");
      }
    } catch (erro) {
      console.error("Erro upload banner:", erro);
      mostrarToast("Erro", "Não foi possível enviar o banner.");
      agUploadIcone.textContent = "🖼️";
      agUploadTexto.textContent = "Clique pra escolher o banner";
      agUploadHint.textContent = "JPG ou PNG — máx 4MB";
    } finally {
      agEnviando = false;
    }
  });
}

if (agRemoverBanner) {
  agRemoverBanner.addEventListener("click", (e) => {
    e.stopPropagation();
    document.getElementById("agBannerUrl").value = "";
    agPreview.style.display = "none";
    agFileInput.value = "";
    agUploadIcone.textContent = "🖼️";
    agUploadTexto.textContent = "Clique pra escolher o banner";
    agUploadHint.textContent = "JPG ou PNG — máx 4MB";
  });
}

// --- Publicar item na agenda ---

const btnPublicarAgenda = document.getElementById("btnPublicarAgenda");

if (btnPublicarAgenda) {
  btnPublicarAgenda.addEventListener("click", async () => {

    const titulo = document.getElementById("agTitulo").value.trim();
    const tipo = document.getElementById("agTipo").value;
    const dataInput = document.getElementById("agData").value;
    const horario = document.getElementById("agHorario").value.trim();
    const local = document.getElementById("agLocal").value.trim();
    const pregador = document.getElementById("agPregador").value.trim();
    const descricao = document.getElementById("agDescricao").value.trim();
    const bannerUrl = document.getElementById("agBannerUrl").value.trim();
    const notificar = document.getElementById("agNotificar").checked;

    if (!titulo || !dataInput) {
      mostrarToast("Atenção", "Preenche pelo menos título e data.");
      return;
    }

    const btnText = document.getElementById("agBtnText");
    btnPublicarAgenda.disabled = true;
    btnText.textContent = "Publicando...";

    try {
      const [ano, mes, dia] = dataInput.split("-").map(Number);
      const dataAgenda = Timestamp.fromDate(new Date(ano, mes - 1, dia, 12, 0));

      await addDoc(collection(db, "agenda"), {
        titulo,
        tipo,
        data: dataAgenda,
        horario: horario || null,
        local: local || null,
        pregador: pregador || null,
        descricao: descricao || null,
        banner: bannerUrl || null,
        criadoPor: usuarioAtual?.uid || "admin",
        criadoEm: serverTimestamp()
      });

      // Notificação opcional
      if (notificar) {
        const linkCompleto = `${window.location.origin}/visitante.html`;
        const dataFormatada = `${String(dia).padStart(2,"0")}/${String(mes).padStart(2,"0")}`;
        const tituloNotif = tipo === "evento" ? `🎉 ${titulo}` : `📅 ${titulo}`;
        const msgNotif = `${dataFormatada}${horario ? " às " + horario : ""}${local ? " · " + local : ""}. Confira a agenda.`;

        const registro = await addDoc(collection(db, "notificacoes"), {
          titulo: tituloNotif,
          mensagem: msgNotif,
          tipo: tipo === "evento" ? "evento" : "culto",
          cor: tipo === "evento" ? "#6D28D9" : "#FFB020",
          destino: "visitante.html",
          imagemUrl: bannerUrl || null,
          enviadoPor: usuarioAtual?.email || "admin",
          data: serverTimestamp(),
          totalEnviados: 0,
          status: "enviando"
        });

        const resposta = await chamarFuncao("enviar-notificacao", {
            titulo: tituloNotif,
            mensagem: msgNotif,
            link: linkCompleto,
            imagem: bannerUrl || null
          });

        if (resposta.ok) {
          const resultado = await resposta.json();
          await updateDoc(doc(db, "notificacoes", registro.id), {
            totalEnviados: resultado.enviados || 0,
            status: "enviada"
          });
        }

        carregarHistorico();
        atualizarDashboard();
      }

      mostrarToast("Sucesso", notificar
        ? "Item publicado e notificação enviada!"
        : "Item publicado na agenda!"
      );

      // Limpa formulário
      document.getElementById("agTitulo").value = "";
      document.getElementById("agHorario").value = "";
      document.getElementById("agLocal").value = "";
      document.getElementById("agPregador").value = "";
      document.getElementById("agDescricao").value = "";
      document.getElementById("agBannerUrl").value = "";
      document.getElementById("agNotificar").checked = false;
      agPreview.style.display = "none";
      agFileInput.value = "";
      agUploadIcone.textContent = "🖼️";
      agUploadTexto.textContent = "Clique pra escolher o banner";
      agUploadHint.textContent = "JPG ou PNG — máx 4MB";

      carregarAgendaAdmin();

    } catch (erro) {
      console.error("Erro ao publicar na agenda:", erro);
      mostrarToast("Erro", "Não foi possível publicar. Tenta de novo.");
    } finally {
      btnPublicarAgenda.disabled = false;
      btnText.textContent = "Publicar na agenda";
    }

  });
}

// --- Listar itens ---

async function carregarAgendaAdmin() {
  const container = document.getElementById("listaAgendaAdmin");
  if (!container) return;

  try {
    const q = query(collection(db, "agenda"), orderBy("data", "asc"));
    const resultado = await getDocs(q);

    if (resultado.empty) {
      container.innerHTML = '<p style="color:var(--faint); font-size:13px;">Nenhum item na agenda ainda.</p>';
      return;
    }

    const hoje = new Date(); hoje.setHours(0,0,0,0);

    container.innerHTML = resultado.docs.map((docSnap) => {
      const item = docSnap.data();
      const id = docSnap.id;
      const d = item.data.toDate();
      const alvo = new Date(d); alvo.setHours(0,0,0,0);
      const passado = alvo < hoje;
      const dataFmt = `${String(d.getDate()).padStart(2,"0")}/${String(d.getMonth()+1).padStart(2,"0")}/${d.getFullYear()}`;

      return `
        <div class="usuario-item" style="opacity:${passado ? 0.5 : 1};">
          <div class="usuario-avatar" style="background:${item.tipo === "evento" ? "rgba(109,40,217,0.15)" : "rgba(255,176,32,0.12)"}; color:${item.tipo === "evento" ? "#A78BFA" : "#FFB020"};">
            ${item.tipo === "evento" ? "🎉" : "📅"}
          </div>
          <div class="usuario-info">
            <div class="usuario-nome">${escapeHtml(item.titulo)}</div>
            <div class="usuario-meta">
              ${dataFmt}${item.horario ? " · " + escapeHtml(item.horario) : ""}${item.local ? " · " + escapeHtml(item.local) : ""}${passado ? " · passado" : ""}
            </div>
            ${item.descricao ? `<div style="font-size:12.5px; color:var(--dim); margin-bottom:10px; line-height:1.5;">${escapeHtml(item.descricao)}</div>` : ""}
            <div class="usuario-acoes">
              <button type="button" class="usuario-btn perigo" data-id="${id}" data-acao="excluir-agenda">🗑 Excluir</button>
            </div>
          </div>
        </div>
      `;
    }).join("");

    // Handler excluir
    container.querySelectorAll('[data-acao="excluir-agenda"]').forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!confirm("Excluir esse item da agenda pública?")) return;
        btn.disabled = true;
        btn.textContent = "Excluindo...";
        try {
          await deleteDoc(doc(db, "agenda", btn.dataset.id));
          mostrarToast("Sucesso", "Item removido.");
          carregarAgendaAdmin();
        } catch (e) {
          console.error(e);
          mostrarToast("Erro", "Não foi possível excluir.");
          btn.disabled = false;
          btn.textContent = "🗑 Excluir";
        }
      });
    });

  } catch (erro) {
    console.error("Erro ao carregar agenda admin:", erro);
    container.innerHTML = '<p style="color:var(--red); font-size:13px;">Erro ao carregar.</p>';
  }
}

// Adiciona deleteDoc aos imports (se ainda não tiver)
// (já deveria ter nos imports do topo, confere depois)

// Chama ao iniciar
carregarAgendaAdmin();
