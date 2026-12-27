// SINAL Líder — app instalável de cada departamento. Só enxerga os pedidos do próprio departamento.
import { auth, AUTH_DOMAIN_SUFFIX } from "./firebase-config.js";
import { signInWithEmailAndPassword, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { registrarTokenNotificacao, escutarNotificacoes } from "./notificacoes.js";
import { baixarImagem } from "./baixar.js";
import { db, doc, getDoc, collection, query, where, onSnapshot, $, $$, esc, STATUS, ETAPA, icone, aplicarCores, primeiroNome, quando, toast, abrirSheet, app, resumo, zap, conversa, formulario, avisarMidia, avisarMidiaEvento, recentes, addDoc, updateDoc, deleteDoc, serverTimestamp, Timestamp, orderBy, limit, getDocs } from "./dep.js";

let u = null, dep = null, pedidos = [], filtro = "todos", vista = "inicio", aberto = null, offPedidos = null, offChat = null, offAvisos = null, offRotina = null, offCulto = null, offEventoDep = null, vistos = {}, abriuLink = false, proximoCulto = null, escaladosCulto = [], comunicados = [], programacoes = [], pedidoEventoDep = [];
const GRUPOS = {
  todos: () => true,
  esperando: (p) => ["aguardando", "visualizado"].includes(p.status),
  andamento: (p) => ["respondido", "producao"].includes(p.status),
  concluidos: (p) => p.status === "concluido"
};
const NOME_FILTRO = { todos: "Todos", esperando: "Aguardando", andamento: "Em andamento", concluidos: "Concluídos" };
const emailDe = (n) => n.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, ".") + AUTH_DOMAIN_SUFFIX;
const linkDep = () => `${location.origin}/departamento/${dep.id}`;
const suportaAvisos = () => "Notification" in window && "serviceWorker" in navigator && "PushManager" in window;
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);

// ---------- letras maiores (lembra a escolha) ----------
const letra = (grande) => { document.documentElement.classList.toggle("grande", grande); try { localStorage.setItem("sinal_letra", grande ? "1" : "0"); } catch {} };
try { letra(localStorage.getItem("sinal_letra") === "1"); } catch {}

// ---------- telas de entrada e de aviso ----------
function mostrar(qual) { $("#carregando").hidden = true; $("#entrada").hidden = qual !== "entrada"; $("#app").hidden = qual !== "app"; }
function telaAviso({ emoji, titulo, texto, botoes = [] }) {
  mostrar("entrada"); $("#entrada").hidden = false;
  $("#entrada").innerHTML = `<div class="dp-tela-aviso"><span class="big">${emoji}</span><h1>${esc(titulo)}</h1><p>${texto}</p>${botoes.map((b) => `<button class="dp-btn ${b.cls || ""}" data-b="${b.id}">${esc(b.texto)}</button>`).join("")}</div>`;
  $("#entrada").onclick = (e) => { const b = e.target.closest("[data-b]"); if (b) botoes.find((x) => x.id === b.dataset.b)?.fazer(); };
}
function mostrarEntrada() {
  mostrar("entrada"); atualizarInstalar();
  const nome = $("#formEntrar")?.elements.nome; try { if (nome && !nome.value) nome.value = localStorage.getItem("sinal_lider_nome") || ""; } catch {}
}
const ERROS = {
  "auth/invalid-credential": "Nome ou senha não conferem. Confira e tente de novo.", "auth/user-not-found": "Nome ou senha não conferem. Confira e tente de novo.", "auth/wrong-password": "Nome ou senha não conferem. Confira e tente de novo.",
  "auth/too-many-requests": "Muitas tentativas. Espere alguns minutos e tente de novo.", "auth/network-request-failed": "Sem internet. Confira a conexão e tente de novo.", "auth/user-disabled": "Seu acesso está bloqueado. Fale com a Equipe de Mídia."
};
$("#verSenha").onclick = (e) => { const c = $("#formEntrar").elements.senha; c.type = c.type === "password" ? "text" : "password"; e.target.textContent = c.type === "password" ? "Mostrar" : "Esconder"; };
$("#formEntrar").onsubmit = async (e) => {
  e.preventDefault();
  const f = e.target, nome = f.elements.nome.value.trim(), senha = f.elements.senha.value, erro = $("#erroEntrar"), b = $("#btnEntrar");
  erro.hidden = true;
  if (!nome || !senha) { erro.textContent = "Escreva o nome de acesso e a senha."; erro.hidden = false; return; }
  b.disabled = true; b.textContent = "Entrando…";
  try { await signInWithEmailAndPassword(auth, emailDe(nome), senha); try { localStorage.setItem("sinal_lider_nome", nome); } catch {} f.elements.senha.value = ""; }
  catch (x) { erro.textContent = ERROS[x.code] || "Não foi possível entrar agora. Tente de novo."; erro.hidden = false; }
  b.disabled = false; b.textContent = "Entrar";
};

// ---------- instalar o app (funciona antes de entrar) ----------
function atualizarInstalar() {
  const mostrarCard = !app.instalado;
  const card = $("#cardInstalar");
  if (card) card.hidden = !mostrarCard;
  $$("[data-instalar]").forEach((b) => (b.hidden = app.instalado));
}
async function instalar() {
  if (app.podeInstalar) { const ok = await app.instalar(); if (ok) toast("App instalado! Procure o ícone no celular."); atualizarInstalar(); return; }
  abrirSheet({ titulo: "Como baixar o app", html: app.ajudaHtml() });
}
addEventListener("convite", atualizarInstalar); addEventListener("appinstalled", () => { atualizarInstalar(); toast("App instalado!"); });
$("#btnInstalar").onclick = instalar;

// ---------- sessão ----------
onAuthStateChanged(auth, async (user) => {
  desligar();
  if (!user) { u = dep = null; return mostrarEntrada(); }
  try {
    const s = await getDoc(doc(db, "usuarios", user.uid)); const d = s.exists() ? s.data() : null;
    if (!d) return telaAviso({ emoji: "🔒", titulo: "Conta não encontrada", texto: "Não achamos o seu cadastro. Fale com a Equipe de Mídia.", botoes: [{ id: "sair", texto: "Sair", cls: "contorno", fazer: sair }] });
    if (d.bloqueado) return telaAviso({ emoji: "🚫", titulo: "Acesso bloqueado", texto: "Fale com a Equipe de Mídia para liberar o seu acesso.", botoes: [{ id: "sair", texto: "Sair", cls: "contorno", fazer: sair }] });
    if (d.papel !== "lider") return telaAviso({ emoji: "👋", titulo: "Essa conta é da equipe", texto: "Este aplicativo é só para líderes de departamento. Você pode usar o app da equipe.", botoes: [{ id: "eq", texto: "Abrir o app da equipe", fazer: () => location.replace("/inicio.html") }, { id: "sair", texto: "Sair", cls: "contorno", fazer: sair }] });
    u = { uid: user.uid, ...d };
    if (!u.departamento) return telaAviso({ emoji: "🧩", titulo: "Falta ligar ao departamento", texto: "Sua conta ainda não está ligada a um departamento. Fale com a Equipe de Mídia.", botoes: [{ id: "sair", texto: "Sair", cls: "contorno", fazer: sair }] });
    const ds = await getDoc(doc(db, "departamentos", u.departamento));
    if (!ds.exists() || ds.data().ativo === false) return telaAviso({ emoji: "⏸️", titulo: "Departamento desativado", texto: "Esse departamento não está recebendo pedidos no momento. Fale com a Equipe de Mídia.", botoes: [{ id: "sair", texto: "Sair", cls: "contorno", fazer: sair }] });
    dep = { id: ds.id, ...ds.data() }; aplicarCores(dep); iniciar();
  } catch (e) {
    telaAviso({ emoji: "📶", titulo: "Sem conexão", texto: "Não consegui abrir o app agora. Confira a internet e tente de novo.", botoes: [{ id: "t", texto: "Tentar de novo", fazer: () => location.reload() }] });
  }
});
async function sair() { desligar(); try { await signOut(auth); } catch {} location.replace("/lider.html"); }
function desligar() { offPedidos?.(); offChat?.(); offAvisos?.(); offRotina?.(); offCulto?.(); offEventoDep?.(); offPedidos = offChat = offAvisos = offRotina = offCulto = offEventoDep = null; pedidos = []; comunicados = []; programacoes = []; pedidoEventoDep = []; proximoCulto = null; escaladosCulto = []; abriuLink = false; }

function iniciar() {
  mostrar("app"); history.replaceState({ v: "inicio" }, ""); vista = "inicio"; aberto = null;
  const abaInicial = new URLSearchParams(location.search).get("aba");
  let atalhoInicial = new URLSearchParams(location.search).get("novo") === "1" ? "novo" : (["pedidos", "agenda", "rotina", "depto"].includes(abaInicial) ? abaInicial : null);
  try { vistos = JSON.parse(localStorage.getItem(`sinal_lider_vistos_${u.uid}`) || "null") ?? null; } catch { vistos = null; }
  const primeiraVez = vistos === null; vistos = vistos || {};
  if (suportaAvisos() && Notification.permission === "granted") { registrarTokenNotificacao(u).catch(() => {}); escutarNotificacoes(); }
  offAvisos = onSnapshot(query(collection(db, "comunicadosDept"), where("dep", "==", u.departamento)), (snap) => { comunicados = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a,b) => (b.criadoEm?.seconds || 0) - (a.criadoEm?.seconds || 0)).slice(0,12); if (vista === "inicio" || vista === "rotina") desenhar(); }, () => {});
  offRotina = onSnapshot(query(collection(db, "programacoesDept"), where("dep", "==", u.departamento)), (snap) => { programacoes = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((x) => !x.data?.toDate || x.data.toDate() >= new Date(new Date().setHours(0,0,0,0))).sort((a,b) => (a.data?.seconds || 0) - (b.data?.seconds || 0)).slice(0,30); if (vista === "inicio" || vista === "rotina") desenhar(); }, () => {});
  offEventoDep = onSnapshot(query(collection(db, "pedidosEventoDept"), where("dep", "==", u.departamento)), (snap) => { pedidoEventoDep = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a,b) => (b.criadoEm?.seconds || 0) - (a.criadoEm?.seconds || 0)).slice(0,20); if (vista === "rotina") desenhar(); }, () => {});
  offCulto = onSnapshot(query(collection(db, "cultos"), where("departamentoNome", "==", dep.nome)), async (snap) => {
    const hoje = new Date(); hoje.setHours(0,0,0,0);
    const cultosDoDep = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((c) => c.data?.toDate && c.data.toDate() >= hoje).sort((a,b) => a.data.toMillis() - b.data.toMillis());
    proximoCulto = cultosDoDep[0] || null; escaladosCulto = [];
    if (proximoCulto?.id) {
       try {
         // O líder consulta somente os registros vinculados ao ID do culto do próprio departamento.
         // A regra do Firestore também valida o departamento do culto antes de liberar a leitura.
         const ss = await getDocs(query(collection(db, "escalas"), where("cultoId", "==", proximoCulto.id)));
         escaladosCulto = ss.docs.map((x) => ({ id: x.id, ...x.data() }))
           .sort((a, b) => (a.data?.seconds || 0) - (b.data?.seconds || 0));
       } catch { escaladosCulto = []; }
     }
    if (vista === "inicio" || vista === "agenda") desenhar();
  }, () => { proximoCulto = null; escaladosCulto = []; });
  offPedidos = onSnapshot(query(collection(db, "pedidosDep"), where("dep", "==", u.departamento)), (snap) => {
    pedidos = recentes(snap);
    if (primeiraVez && !Object.keys(vistos).length) { pedidos.forEach((p) => (vistos[p.id] = marca(p))); salvarVistos(); }
    const link = new URLSearchParams(location.search).get("p");
    if (link && !abriuLink && pedidos.some((p) => p.id === link)) { abriuLink = true; history.replaceState({ v: "inicio" }, "", "/lider.html"); ir("detalhe", link); return; }
    if (atalhoInicial) { const destino = atalhoInicial; atalhoInicial = null; history.replaceState({ v: "inicio" }, "", "/lider.html"); ir(destino); return; }
    desenhar();
  }, () => { toast("Não foi possível atualizar os pedidos. Confira a internet."); });
  desenhar();
}
const marca = (p) => String(p.atualizadoEm?.seconds || p.criadoEm?.seconds || 0);
const salvarVistos = () => { try { localStorage.setItem(`sinal_lider_vistos_${u.uid}`, JSON.stringify(vistos)); } catch {} };
const novidade = (p) => p.status !== "aguardando" && vistos[p.id] !== marca(p);

// ---------- navegação (o botão voltar do celular funciona) ----------
function ir(v, id = null, empurrar = true) {
  if (v === "novo") return novoPedido();
  vista = v; aberto = id; if (v !== "detalhe") { offChat?.(); offChat = null; }
  if (empurrar) history.pushState({ v, id }, "");
  desenhar(); window.scrollTo(0, 0);
}
addEventListener("popstate", (e) => { if (!u || $$(".wz").length) return; const s = e.state || { v: "inicio" }; vista = s.v || "inicio"; aberto = s.id || null; if (vista !== "detalhe") { offChat?.(); offChat = null; } desenhar(); });
$("#dock").addEventListener("click", (e) => { const a = e.target.closest("[data-aba]"); if (!a) return; e.preventDefault(); a.dataset.aba === vista || (a.dataset.aba === "pedidos" && vista === "detalhe" ? false : false); ir(a.dataset.aba); });
function novoPedido() {
  formulario(u.departamento, true, (enviado) => { if (enviado) { toast("Pedido enviado! A Mídia já foi avisada."); filtro = "todos"; ir("pedidos"); } });
}

// ---------- desenho das telas ----------
function topo(extra = "") {
  const logo = dep.logo && /^https:\/\//.test(dep.logo) ? `<img src="${esc(dep.logo)}" alt="">` : esc((dep.nome || "?").trim().charAt(0).toUpperCase());
  return `<div class="dp-top"><span class="dp-avatar">${logo}</span><div class="dp-quem"><b>${esc(dep.nome)}</b><small>${esc(u.nome || "")}</small></div>${extra}</div>`;
}
function desenhar() {
  if (!u || !dep) return;
  const ativa = vista === "detalhe" ? "pedidos" : vista;
  $$("#dock [data-aba]").forEach((a) => a.classList.toggle("active", a.dataset.aba === ativa));
  $("#dock").classList.add("pronta"); $("#dock").hidden = vista === "detalhe";
  const novas = pedidos.filter(novidade).length; $("#dotPedidos").classList.toggle("active", novas > 0);
  ({ inicio: telaInicio, pedidos: telaPedidos, detalhe: telaDetalhe, agenda: telaAgenda, rotina: telaRotina, depto: telaDepto }[vista] || telaInicio)();
}
const etapas = (p) => { const n = ETAPA[p.status] || 1; return `<ol class="dp-etapas">${["Enviado", "Visto", "Em produção", "Pronto"].map((t, k) => `<li class="${k < n ? "feito" : ""} ${k === n - 1 ? "agora" : ""}">${t}</li>`).join("")}</ol>`; };
const itemPedido = (p) => `<button class="dp-item" data-p="${esc(p.id)}"><span class="dp-ico">${icone(p.tipo)}</span><span class="dp-item-txt"><b>${esc(p.titulo)}</b><small>${esc(p.tipo)} · ${quando(p.criadoEm)}</small><span class="dp-selo ${esc(p.status)}">${STATUS[p.status] || ""}</span></span>${novidade(p) ? `<i class="dp-novo" aria-label="Novidade"></i>` : ""}</button>`;

function telaInicio() {
  const ultimo = pedidos[0], n = (g) => pedidos.filter(GRUPOS[g]).length;
  const cardAvisos = suportaAvisos() && Notification.permission === "default" && !(ios && !app.instalado)
    ? `<div class="dp-card"><h2>🔔 Quer ser avisado?</h2><p>A gente avisa no celular quando a Mídia responder ou terminar o seu pedido.</p><button class="dp-btn sec" data-acao="avisos" style="margin-top:12px">Ativar avisos</button></div>` : "";
  $("#hero").innerHTML = `${topo()}<h1>A paz do Senhor, ${esc(primeiroNome(u.nome) || "líder")}!</h1><p>Cuide da rotina do seu departamento em um só lugar.</p><button class="dp-btn claro" data-ir="novo">＋ Pedir à Mídia</button>`;
  $("#vista").innerHTML = `${cardAvisos}
    ${proximoCulto ? `<button class="leader-next-service" data-ir="agenda"><span class="leader-kicker">PRÓXIMO CULTO</span><b>${esc(proximoCulto.nome || proximoCulto.titulo || "Programação")}</b><small>${dataBonita(proximoCulto.data)}${proximoCulto.horario ? ` · ${esc(proximoCulto.horario)}` : ""}</small><span>Ver equipe da Mídia e escala <b>→</b></span></button>` : `<div class="dp-card leader-empty-next"><b>📅 Nenhum próximo culto cadastrado</b><p>Quando a equipe cadastrar a próxima programação, ela aparecerá aqui.</p></div>`}
    ${ultimo ? `<div class="dp-card"><h2>Seu último pedido</h2><div class="dp-lista" style="margin-top:12px">${itemPedido(ultimo)}</div>${etapas(ultimo)}</div>` : `<div class="dp-vazio dp-card"><span>📭</span><b>Nenhum pedido ainda</b><p>Peça uma arte, uma cobertura de fotos ou um vídeo. É rapidinho.</p><button class="dp-btn" data-ir="novo">Fazer o primeiro pedido</button></div>`}
    ${pedidos.length ? `<div class="dp-nums"><button class="dp-num" data-filtro="esperando"><b>${n("esperando")}</b><span>Aguardando</span></button><button class="dp-num" data-filtro="andamento"><b>${n("andamento")}</b><span>Em andamento</span></button><button class="dp-num" data-filtro="concluidos"><b>${n("concluidos")}</b><span>Concluídos</span></button><button class="dp-num" data-filtro="todos"><b>${pedidos.length}</b><span>Todos os pedidos</span></button></div>` : ""}
    ${comunicados.length ? `<section class="leader-inline-section"><div class="leader-inline-heading"><h2>Comunicados</h2><button data-ir="rotina">Ver todos</button></div>${comunicados.slice(0,2).map(cardComunicado).join("")}</section>` : ""}
    <div class="dp-atalhos leader-shortcuts"><button class="dp-atalho" data-ir="novo"><i>🎨</i><b>Pedir à Mídia</b><small>Arte, foto ou vídeo</small></button><button class="dp-atalho" data-ir="pedidos"><i>📋</i><b>Meus pedidos</b><small>Acompanhe as entregas</small></button><button class="dp-atalho" data-ir="agenda"><i>📅</i><b>Agenda e escala</b><small>Próximo culto e equipe</small></button><button class="dp-atalho" data-ir="rotina"><i>🗂️</i><b>Rotina do departamento</b><small>Programações e avisos</small></button></div>`;
}
function telaPedidos() {
  const lista = pedidos.filter(GRUPOS[filtro]);
  $("#hero").innerHTML = `${topo()}<h1>Meus pedidos</h1><p>${pedidos.length ? `${pedidos.length} ${pedidos.length === 1 ? "pedido" : "pedidos"} do seu departamento` : "Nada por aqui ainda"}</p>`;
  $("#vista").innerHTML = `<div class="dp-chips" role="tablist">${Object.keys(GRUPOS).map((k) => `<button class="${filtro === k ? "on" : ""}" data-filtro="${k}">${NOME_FILTRO[k]}${k !== "todos" ? ` (${pedidos.filter(GRUPOS[k]).length})` : ""}</button>`).join("")}</div>
    ${lista.length ? `<div class="dp-lista">${lista.map(itemPedido).join("")}</div>` : `<div class="dp-vazio dp-card"><span>${pedidos.length ? "🔎" : "📭"}</span><b>${pedidos.length ? "Nada nesta lista" : "Nenhum pedido ainda"}</b><p>${pedidos.length ? "Toque em outro filtro para ver os demais." : "Faça o seu primeiro pedido para a Mídia."}</p>${pedidos.length ? "" : `<button class="dp-btn" data-ir="novo">Fazer um pedido</button>`}</div>`}`;
}
function infoDetalhe(p) {
  const marcos = [{ s: "aguardando", em: p.criadoEm?.toDate?.().getTime() }, ...(p.historico || [])].filter((h) => h.em);
  $("#hero").innerHTML = `<div class="dp-top"><button class="dp-icone-topo" data-ir="pedidos" aria-label="Voltar">←</button><div class="dp-quem"><b>${esc(p.tipo)}</b><small>Pedido ${esc(p.id.slice(0, 6).toUpperCase())}</small></div></div><h1>${esc(p.titulo)}</h1><p><span class="dp-selo ${esc(p.status)}" style="background:rgba(255,255,255,.22);color:#fff">${STATUS[p.status] || ""}</span></p>${etapas(p)}`;
  $("#detInfo").innerHTML = `
    ${p.resposta ? `<div class="dp-card"><h2>💬 Resposta da Mídia</h2><p style="color:var(--ink);white-space:pre-wrap">${esc(p.resposta)}</p></div>` : ""}
    ${/^https?:\/\//.test(p.material || "") ? `<div class="dp-card dp-material"><h2>🎁 Seu material está pronto</h2><a class="dp-btn" href="${esc(p.material)}" target="_blank" rel="noopener">Abrir o material</a><button class="dp-btn verde" data-acao="baixar-material" data-url="${esc(p.material)}" data-nome="${esc(p.titulo)}">⬇ Baixar material</button><div class="leader-material-feedback"><button class="dp-btn sec" data-acao="feedback-material" data-feedback="recebido">✓ Recebi</button><button class="dp-btn sec" data-acao="feedback-material" data-feedback="aprovado">Material aprovado</button><button class="dp-btn contorno" data-acao="feedback-material" data-feedback="ajuste">Solicitar alteração</button></div><button class="dp-btn verde" data-acao="zap-material">Compartilhar no WhatsApp</button></div>` : ""}
    <div class="dp-card"><h2>Seu pedido</h2>${resumo(p)}</div>
    <div class="dp-card"><h2>Andamento</h2><ul class="dp-linha-tempo">${marcos.map((h) => `<li><span>${STATUS[h.s] || h.s}</span><small>${new Date(h.em).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</small></li>`).join("")}</ul></div>`;
}
function telaDetalhe() {
  const p = pedidos.find((x) => x.id === aberto);
  if (!p) { vista = "pedidos"; return telaPedidos(); }
  if (!$("#detInfo")) { $("#vista").innerHTML = `<div id="detInfo" style="display:grid;gap:14px"></div><div class="dp-card dp-chat" id="detChat"></div>`; offChat?.(); offChat = conversa($("#detChat"), p.id, "lider", () => avisarMidia(p.id, "mensagem")); }
  infoDetalhe(p); vistos[p.id] = marca(p); salvarVistos();
}
function dataBonita(ts) {
  if (!ts?.toDate) return "Data a confirmar";
  return ts.toDate().toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" });
}
function cardComunicado(c, gerenciar = false) {
  return `<article class="leader-comm-card"><span>📣 COMUNICADO</span><b>${esc(c.titulo)}</b><p>${esc(c.texto)}</p><small>${esc(c.autorNome || "Liderança")} · ${quando(c.criadoEm)}</small>${gerenciar && c.autorUid === u.uid ? `<button class="leader-delete-link" data-acao="excluir-comunicado" data-id="${esc(c.id)}">Excluir comunicado</button>` : ""}</article>`;
}
function telaAgenda() {
  const culto = proximoCulto;
  const equipes = escaladosCulto.length ? escaladosCulto.map((x) => `<div class="leader-scale-row"><span class="leader-scale-icon">📷</span><div><b>${esc(x.funcao || "Equipe de mídia")}</b><small>${esc(x.pessoa || "A definir")}</small></div><span class="leader-scale-state">${x.status === "confirmado" || x.confirmado ? "Confirmado" : x.status === "recusado" ? "Não poderá" : "Aguardando"}</span></div>`).join("") : `<div class="leader-soft-empty">A escala da Mídia para esse culto ainda não foi cadastrada.</div>`;
  $("#hero").innerHTML = `${topo()}<h1>Agenda do departamento</h1><p>Veja a próxima programação e saiba quem estará servindo na Mídia.</p>`;
  $("#vista").innerHTML = `${culto ? `<section class="leader-service-card"><span class="leader-kicker">PRÓXIMO CULTO</span><h2>${esc(culto.nome || culto.tipo || culto.titulo || "Culto")}</h2><p>${dataBonita(culto.data)}${culto.horario ? ` · ${esc(culto.horario)}` : ""}</p>${culto.tema ? `<small>Tema: ${esc(culto.tema)}</small>` : ""}${culto.local ? `<small>📍 ${esc(culto.local)}</small>` : ""}</section><section class="dp-card leader-panel"><div class="leader-panel-head"><div><span class="leader-kicker">EQUIPE ESCALADA</span><h2>Quem estará na Mídia</h2></div><span class="leader-count">${escaladosCulto.length}</span></div>${equipes}<p class="leader-panel-foot">Use essas informações para alinhar necessidades de foto, vídeo, transmissão ou divulgação diretamente com a equipe.</p></section>` : `<div class="dp-card leader-soft-empty"><b>📅 Ainda não há próximo culto cadastrado.</b><p>Assim que a programação for adicionada à agenda geral, ela aparecerá aqui.</p></div>`}
  <section class="dp-card leader-panel"><div class="leader-panel-head"><div><span class="leader-kicker">PROGRAMAÇÕES DO DEPARTAMENTO</span><h2>Próximas atividades</h2></div><button class="leader-text-button" data-acao="nova-programacao">＋ Adicionar</button></div>${programacoes.length ? programacoes.slice(0,8).map((x) => `<div class="leader-program-row"><div class="leader-program-date"><b>${x.data?.toDate?.().getDate?.() || "—"}</b><small>${x.data?.toDate?.().toLocaleDateString("pt-BR",{month:"short"}) || "Data"}</small></div><div><b>${esc(x.titulo)}</b><small>${dataBonita(x.data)}${x.hora ? ` · ${esc(x.hora)}` : ""}${x.local ? ` · ${esc(x.local)}` : ""}</small></div></div>`).join("") : `<div class="leader-soft-empty">Você ainda não cadastrou atividades próprias.</div>`}</section>`;
}
function telaRotina() {
  $("#hero").innerHTML = `${topo()}<h1>Gestão do departamento</h1><p>Organize a rotina, publique avisos e peça apoio à Mídia.</p>`;
  $("#vista").innerHTML = `<div class="leader-action-grid"><button data-acao="novo-evento"><span>🎟️</span><b>Pedir criação de evento</b><small>Solicite à equipe que publique um evento na aba Eventos do SINAL.</small></button><button data-acao="nova-programacao"><span>📅</span><b>Cadastrar programação</b><small>Compartilhe as próximas atividades do departamento.</small></button><button data-acao="novo-comunicado"><span>📣</span><b>Publicar comunicado</b><small>Avise os integrantes sobre algo importante.</small></button></div>
  <section class="dp-card leader-panel"><div class="leader-panel-head"><div><span class="leader-kicker">MURAL DO DEPARTAMENTO</span><h2>Comunicados publicados</h2></div></div>${comunicados.length ? comunicados.map((c) => cardComunicado(c, true)).join("") : `<div class="leader-soft-empty">Nenhum comunicado publicado ainda. Use o botão acima para criar o primeiro.</div>`}</section>
  <section class="dp-card leader-panel"><div class="leader-panel-head"><div><span class="leader-kicker">PEDIDOS DE EVENTO</span><h2>Acompanhamento</h2></div></div>${pedidoEventoDep.length ? pedidoEventoDep.map((x) => `<div class="leader-program-row"><span class="leader-event-icon">🎟️</span><div><b>${esc(x.titulo)}</b><small>${dataBonita(x.data)} · ${{novo:"Recebido",em_analise:"Em análise",criado:"Evento criado",recusado:"Não aprovado"}[x.status] || "Recebido"}</small></div></div>`).join("") : `<div class="leader-soft-empty">Se precisar que a Mídia crie um evento, envie uma solicitação por aqui.</div>`}</section>
  <section class="dp-card leader-panel"><div class="leader-panel-head"><div><span class="leader-kicker">PROGRAMAÇÕES</span><h2>Atividades cadastradas</h2></div><button class="leader-text-button" data-acao="nova-programacao">＋ Nova</button></div>${programacoes.length ? programacoes.map((x) => `<div class="leader-program-row"><span class="leader-event-icon">📅</span><div><b>${esc(x.titulo)}</b><small>${dataBonita(x.data)}${x.hora ? ` · ${esc(x.hora)}` : ""}</small></div>${x.autorUid === u.uid ? `<button class="leader-delete-link" data-acao="excluir-programacao" data-id="${esc(x.id)}">Excluir</button>` : ""}</div>`).join("") : `<div class="leader-soft-empty">Nenhuma atividade cadastrada.</div>`}</section>
  <section class="dp-card leader-panel"><div class="leader-panel-head"><div><span class="leader-kicker">ARQUIVOS ENTREGUES</span><h2>Biblioteca de materiais</h2></div><span class="leader-count">${pedidos.filter((p) => /^https?:\/\//.test(p.material || "")).length}</span></div>${pedidos.filter((p) => /^https?:\/\//.test(p.material || "")).length ? pedidos.filter((p) => /^https?:\/\//.test(p.material || "")).map((p) => `<div class="leader-library-row"><span>🖼️</span><div><b>${esc(p.titulo)}</b><small>${esc(p.tipo)} · ${quando(p.atualizadoEm || p.criadoEm)}</small></div><button data-acao="baixar-material" data-url="${esc(p.material)}" data-nome="${esc(p.titulo)}">⬇</button></div>`).join("") : `<div class="leader-soft-empty">Os materiais entregues pela Mídia aparecerão aqui para consulta e download.</div>`}</section>`;
}
function abrirFormularioRotina(tipo) {
  const evento = tipo === "evento", comunicado = tipo === "comunicado";
  const titulo = evento ? "Pedir criação de evento" : comunicado ? "Novo comunicado" : "Nova programação";
  const campos = comunicado ? `<label class="dp-campo"><span>Título</span><input name="titulo" maxlength="90" required placeholder="Ex.: Ensaio geral"></label><label class="dp-campo"><span>Comunicado</span><textarea name="texto" maxlength="1200" required placeholder="Escreva o aviso para os integrantes..."></textarea></label>` : `<label class="dp-campo"><span>Nome ${evento ? "do evento" : "da programação"}</span><input name="titulo" maxlength="100" required placeholder="Ex.: Congresso de Jovens"></label><label class="dp-campo"><span>Data</span><input name="data" type="date" required min="${new Date().toISOString().slice(0,10)}"></label><div class="dp-dois"><label class="dp-campo"><span>Horário</span><input name="hora" type="time"></label><label class="dp-campo"><span>Local</span><input name="local" maxlength="120" placeholder="Local da programação"></label></div><label class="dp-campo"><span>${evento ? "O que a Mídia precisa saber?" : "Detalhes"}</span><textarea name="detalhes" maxlength="1200" placeholder="Descreva as informações importantes..."></textarea></label>`;
  const sh = abrirSheet({ titulo, html: `<form id="formRotina" class="dp-card"><p class="leader-form-intro">${evento ? "A solicitação será enviada à Central da Mídia para avaliação e criação do evento na plataforma." : comunicado ? "O comunicado ficará visível para os integrantes e para a equipe responsável pelo departamento." : "A programação ficará visível para a liderança e poderá ser consultada na agenda do departamento."}</p>${campos}<p class="dp-erro" id="erroRotina" hidden></p><button class="dp-btn" id="salvarRotina">${evento ? "Enviar solicitação" : comunicado ? "Publicar comunicado" : "Salvar programação"}</button></form>` });
  const f = $("#formRotina", sh.el);
  f.onsubmit = async (e) => {
    e.preventDefault(); const b = $("#salvarRotina", sh.el), erro = $("#erroRotina", sh.el); b.disabled = true; b.textContent = "Salvando…"; erro.hidden = true;
    try {
      const base = { dep: u.departamento, titulo: f.titulo.value.trim(), autorUid: u.uid, autorNome: u.nome || "Liderança", criadoEm: serverTimestamp() };
      if (comunicado) await addDoc(collection(db, "comunicadosDept"), { ...base, texto: f.texto.value.trim(), ativo: true, publicado: true });
      else {
        const [a,m,d] = f.data.value.split("-").map(Number); const data = Timestamp.fromDate(new Date(a,m-1,d,12,0,0));
        const dados = { ...base, data, hora: f.hora?.value || "", local: f.local?.value.trim() || "", detalhes: f.detalhes?.value.trim() || "" };
        if (evento) { const ref = await addDoc(collection(db, "pedidosEventoDept"), { ...dados, status: "novo" }); avisarMidiaEvento(ref.id); }
        else await addDoc(collection(db, "programacoesDept"), { ...dados, atualizadoEm: serverTimestamp(), publicado: true });
      }
      toast(evento ? "Solicitação enviada à Mídia!" : comunicado ? "Comunicado publicado!" : "Programação cadastrada!"); sh.fechar(); desenhar();
    } catch (err) { erro.textContent = err.code === "permission-denied" ? "Sua conta ainda não tem permissão para esta ação. Atualize as regras do Firestore." : "Não foi possível salvar. Confira a conexão e tente novamente."; erro.hidden = false; b.disabled = false; b.textContent = evento ? "Enviar solicitação" : comunicado ? "Publicar comunicado" : "Salvar programação"; }
  };
}

function telaDepto() {
  const permissao = suportaAvisos() ? Notification.permission : "indisponivel";
  const avisoTxt = { granted: "Ativados neste aparelho", denied: "Bloqueados. Libere nas configurações do navegador.", default: "Desativados", indisponivel: ios && !app.instalado ? "No iPhone, instale o app primeiro." : "Este navegador não recebe avisos." }[permissao];
  $("#hero").innerHTML = `${topo()}<h1>Meu departamento</h1><p>Link, avisos e configurações da sua conta</p>`;
  $("#vista").innerHTML = `
    <div class="dp-card"><div class="dp-dep"><span class="dp-ico" style="width:56px;height:56px">${dep.logo ? `<img src="${esc(dep.logo)}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:15px">` : "👥"}</span><div class="dp-dep-txt"><b>${esc(dep.nome)}</b><small>${[dep.lider && `Líder: ${dep.lider}`, dep.vice && `Vice: ${dep.vice}`].filter(Boolean).map(esc).join(" · ") || "Departamento"}</small></div></div></div>
    <div class="dp-card"><h2>🔗 Link do departamento</h2><p>Quem tiver esse link consegue mandar pedidos para a Mídia em nome do seu departamento. Compartilhe só com a sua equipe.</p><div class="dp-campo" style="margin:12px 0 0"><input readonly value="${esc(linkDep())}" aria-label="Link do departamento"></div><div class="dp-acoes"><button class="dp-btn sec" data-acao="copiar">Copiar link</button><button class="dp-btn verde" data-acao="zap-link">Enviar no WhatsApp</button></div></div>
    <div class="dp-card"><h2>Ajustes</h2>
      <label class="dp-switch" style="margin-top:12px"><span>Letras maiores</span><input type="checkbox" id="chkLetra" ${document.documentElement.classList.contains("grande") ? "checked" : ""}></label>
      <div class="dp-switch" style="margin-top:10px"><span>Avisos<br><small style="font-weight:500;color:var(--dim)">${avisoTxt}</small></span>${permissao === "default" ? `<button class="dp-btn peq" data-acao="avisos">Ativar</button>` : ""}</div>
      <button class="dp-btn sec" data-instalar data-acao="instalar" style="margin-top:10px" ${app.instalado ? "hidden" : ""}>📲 Baixar o app</button></div>
    <button class="dp-btn perigo" data-acao="sair">Sair da conta</button>`;
  $("#chkLetra").onchange = (e) => letra(e.target.checked);
}

// ---------- toques ----------
$("#app").addEventListener("click", async (e) => {
  const t = e.target.closest("[data-p],[data-ir],[data-filtro],[data-acao]"); if (!t) return;
  if (t.dataset.p) return ir("detalhe", t.dataset.p);
  if (t.dataset.ir) return ir(t.dataset.ir);
  if (t.dataset.filtro) { filtro = t.dataset.filtro; return ir("pedidos"); }
  const a = t.dataset.acao;
  if (a === "instalar") return instalar();
  if (a === "novo-evento") return abrirFormularioRotina("evento");
  if (a === "novo-comunicado") return abrirFormularioRotina("comunicado");
  if (a === "nova-programacao") return abrirFormularioRotina("programacao");
  if (a === "excluir-comunicado" || a === "excluir-programacao") {
    if (!confirm(a === "excluir-comunicado" ? "Excluir este comunicado? Ele deixará de aparecer no link público do departamento." : "Excluir esta programação?")) return;
    const colecao = a === "excluir-comunicado" ? "comunicadosDept" : "programacoesDept";
    try { await deleteDoc(doc(db, colecao, t.dataset.id)); toast("Item excluído."); }
    catch { toast("Não foi possível excluir. Confira a conexão e as permissões."); }
    return;
  }
  if (a === "sair") { if (confirm("Sair da conta neste aparelho?")) sair(); return; }
  if (a === "copiar") { try { await navigator.clipboard.writeText(linkDep()); } catch { $("input[readonly]").select(); document.execCommand("copy"); } return toast("Link copiado!"); }
  if (a === "zap-link") return zap(`Faça seus pedidos para a Equipe de Mídia pelo departamento ${dep.nome}:\n${linkDep()}`);
  if (a === "baixar-material") return baixarImagem(t.dataset.url, t.dataset.nome || "material", t);
  if (a === "feedback-material") {
    const p = pedidos.find((x) => x.id === aberto); if (!p) return;
    const tipo = t.dataset.feedback, texto = tipo === "ajuste" ? prompt("O que precisa ser ajustado neste material?") : "";
    if (tipo === "ajuste" && !texto?.trim()) return;
    try { await updateDoc(doc(db, "pedidosDep", p.id), { feedbackLider: tipo, feedbackTexto: texto || "", feedbackEm: serverTimestamp() }); avisarMidia(p.id, "mensagem"); toast(tipo === "ajuste" ? "Pedido de ajuste enviado à Mídia." : tipo === "aprovado" ? "Material aprovado!" : "Recebimento confirmado!"); }
    catch { toast("Não foi possível registrar seu retorno. Confira as permissões do Firestore."); }
    return;
  }
  if (a === "zap-material") { const p = pedidos.find((x) => x.id === aberto); return zap(`🎁 ${p.titulo}\n${p.material}`); }
  if (a === "avisos") {
    try {
      const r = await Notification.requestPermission();
      if (r === "granted") { await registrarTokenNotificacao(u); escutarNotificacoes(); toast("Avisos ativados!"); }
      else toast(r === "denied" ? "Avisos bloqueados. Libere nas configurações do navegador." : "Tudo bem, você pode ativar depois.");
    } catch { toast("Não foi possível ativar os avisos agora."); }
    desenhar();
  }
});
