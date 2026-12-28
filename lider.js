// SINAL Líder — app instalável de cada departamento. Só enxerga os pedidos do próprio departamento.
import { auth, AUTH_DOMAIN_SUFFIX } from "./firebase-config.js";
import { signInWithEmailAndPassword, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { registrarTokenNotificacao, escutarNotificacoes } from "./notificacoes.js";
import { ouvirMembros, cardAniversarios, painelMembros, parabens, editarMembro, abrirFotos } from "./lider-extras.js";
import { baixarImagem } from "./baixar.js";
import { fundoTema, temaPorNome } from "./temas.js";
import { db, doc, getDoc, collection, query, where, onSnapshot, $, $$, esc, STATUS, ETAPA, icone, aplicarCores, primeiroNome, quando, toast, abrirSheet, logoDep, app, resumo, zap, conversa, formulario, avisarMidia, avisarMidiaEvento, avisarMidiaRotina, recentes, addDoc, updateDoc, deleteDoc, serverTimestamp, Timestamp, orderBy, limit, getDocs } from "./dep.js";

let membros = [], offMembros = null, cultosPassados = [], u = null, dep = null, pedidos = [], filtro = "ativos", vista = "inicio", aberto = null, offPedidos = null, offChat = null, offAvisos = null, offRotina = null, offCulto = null, offEventoDep = null, vistos = {}, abriuLink = false, proximoCulto = null, escaladosCulto = [], comunicados = [], programacoes = [], pedidoEventoDep = [];
let temaLiderObserver = null;
const ICONES = {
  calendar: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M8 14h3M8 17h6"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5M3 16l9 5 9-5"/>',
  ticket: '<path d="M3 8a2 2 0 0 0 0 4v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4a2 2 0 0 1 0-4V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v2Z"/><path d="M13 5v2m0 4v2m0 4v2"/>',
  megaphone: '<path d="m3 11 18-5v12L3 13v-2Z"/><path d="M11 15.2 13 21H8l-2-6.5M3 11v2"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5"/><path d="M4 17v3h16v-3"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h8"/>',
  camera: '<path d="M4 7h3l2-3h6l2 3h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13" r="3.5"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  chevron: '<path d="m9 18 6-6-6-6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  pin: '<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 8-3 8h18s-3-1-3-8M10 20h4"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  open: '<path d="M14 3h7v7M10 14 21 3"/><path d="M19 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h6"/>'
};
const svgIcon = (nome, tamanho = 20) => `<svg aria-hidden="true" width="${tamanho}" height="${tamanho}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONES[nome] || ICONES.file}</svg>`;

const GRUPOS = {
  ativos: (p) => !p.arquivado && !p.cancelado && p.status !== "concluido",
  esperando: (p) => !p.arquivado && !p.cancelado && ["aguardando", "visualizado"].includes(p.status),
  andamento: (p) => !p.arquivado && !p.cancelado && ["respondido", "producao"].includes(p.status),
  concluidos: (p) => !p.arquivado && !p.cancelado && p.status === "concluido",
  arquivados: (p) => p.arquivado === true,
  todos: (p) => true
};
const NOME_FILTRO = { ativos: "Ativos", esperando: "Aguardando", andamento: "Em andamento", concluidos: "Concluídos", arquivados: "Arquivados", todos: "Todos" };
let materiaisVisiveis = 8, eventosVisiveis = 6, pedidosVisiveis = 20, buscaMateriais = "";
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
  if (!user) { u = dep = null; document.body.classList.remove("lider-app"); return mostrarEntrada(); }
  try {
    const s = await getDoc(doc(db, "usuarios", user.uid)); const d = s.exists() ? s.data() : null;
    if (!d) return telaAviso({ emoji: "🔒", titulo: "Conta não encontrada", texto: "Não achamos o seu cadastro. Fale com a Equipe de Mídia.", botoes: [{ id: "sair", texto: "Sair", cls: "contorno", fazer: sair }] });
    if (d.bloqueado) return telaAviso({ emoji: "🚫", titulo: "Acesso bloqueado", texto: "Fale com a Equipe de Mídia para liberar o seu acesso.", botoes: [{ id: "sair", texto: "Sair", cls: "contorno", fazer: sair }] });
    if (d.papel !== "lider") return telaAviso({ emoji: "👋", titulo: "Essa conta é da equipe", texto: "Este aplicativo é só para líderes de departamento. Você pode usar o app da equipe.", botoes: [{ id: "eq", texto: "Abrir o app da equipe", fazer: () => location.replace("/inicio.html") }, { id: "sair", texto: "Sair", cls: "contorno", fazer: sair }] });
    u = { uid: user.uid, ...d, nivelDepartamento: d.nivelDepartamento === "vice" ? "vice" : "lider" };
    if (!u.departamento) return telaAviso({ emoji: "🧩", titulo: "Falta ligar ao departamento", texto: "Sua conta ainda não está ligada a um departamento. Fale com a Equipe de Mídia.", botoes: [{ id: "sair", texto: "Sair", cls: "contorno", fazer: sair }] });
    const ds = await getDoc(doc(db, "departamentos", u.departamento));
    if (!ds.exists() || ds.data().ativo === false) return telaAviso({ emoji: "⏸️", titulo: "Departamento desativado", texto: "Esse departamento não está recebendo pedidos no momento. Fale com a Equipe de Mídia.", botoes: [{ id: "sair", texto: "Sair", cls: "contorno", fazer: sair }] });
    dep = { id: ds.id, ...ds.data() }; aplicarCores(dep); document.body.classList.add("lider-app"); iniciar();
  } catch (e) {
    telaAviso({ emoji: "📶", titulo: "Sem conexão", texto: "Não consegui abrir o app agora. Confira a internet e tente de novo.", botoes: [{ id: "t", texto: "Tentar de novo", fazer: () => location.reload() }] });
  }
});
async function sair() { desligar(); try { await signOut(auth); } catch {} location.replace("/lider.html"); }
function desligar() { temaLiderObserver?.disconnect(); temaLiderObserver = null; offMembros?.(); offMembros = null; membros = []; cultosPassados = []; offPedidos?.(); offChat?.(); offAvisos?.(); offRotina?.(); offCulto?.(); offEventoDep?.(); offPedidos = offChat = offAvisos = offRotina = offCulto = offEventoDep = null; pedidos = []; comunicados = []; programacoes = []; pedidoEventoDep = []; proximoCulto = null; escaladosCulto = []; abriuLink = false; }

function instalarTemaLider() {
  const hero = $("#hero");
  if (!hero) return;
  temaLiderObserver?.disconnect();
  const tema = dep.tema && ["padrao","jovens","novoviver","senhoras","missoes","familia","criancas","homens","louvor","midia"].includes(dep.tema) ? dep.tema : temaPorNome(dep.nome);
  const aplicar = () => {
    // A capa inicial recebe o tema dentro do próprio cartão; as demais abas usam o cabeçalho inteiro.
    const alvo = hero.querySelector(".lid-capa") || hero;
    if (alvo.querySelector(":scope > .ft")) return;
    alvo.prepend(fundoTema(tema));
  };
  aplicar();
  temaLiderObserver = new MutationObserver(aplicar);
  temaLiderObserver.observe(hero, { childList: true, subtree: true });
}

function iniciar() {
  mostrar("app"); history.replaceState({ v: "inicio" }, ""); vista = "inicio"; aberto = null;
  instalarTemaLider();
  const abaInicial = new URLSearchParams(location.search).get("aba");
  let atalhoInicial = new URLSearchParams(location.search).get("novo") === "1" ? "novo" : (["pedidos", "agenda", "rotina", "depto"].includes(abaInicial) ? abaInicial : null);
  try { vistos = JSON.parse(localStorage.getItem(`sinal_lider_vistos_${u.uid}`) || "null") ?? null; } catch { vistos = null; }
  const primeiraVez = vistos === null; vistos = vistos || {};
  if (suportaAvisos() && Notification.permission === "granted") { registrarTokenNotificacao(u).catch(() => {}); escutarNotificacoes(); }
  offMembros = ouvirMembros(u.departamento, (l) => { membros = l; if (["inicio", "depto"].includes(vista)) desenhar(); });
  offAvisos = onSnapshot(query(collection(db, "comunicadosDept"), where("dep", "==", u.departamento)), (snap) => { comunicados = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a,b) => (b.criadoEm?.seconds || 0) - (a.criadoEm?.seconds || 0)).slice(0,12); if (["inicio", "rotina"].includes(vista)) desenhar(); }, () => {});
  offRotina = onSnapshot(query(collection(db, "programacoesDept"), where("dep", "==", u.departamento)), (snap) => { programacoes = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((x) => !x.data?.toDate || x.data.toDate() >= new Date(new Date().setHours(0,0,0,0))).sort((a,b) => (a.data?.seconds || 0) - (b.data?.seconds || 0)).slice(0,30); if (["inicio", "agenda", "rotina"].includes(vista)) desenhar(); }, () => {});
  offEventoDep = onSnapshot(query(collection(db, "pedidosEventoDept"), where("dep", "==", u.departamento)), (snap) => { pedidoEventoDep = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a,b) => (b.criadoEm?.seconds || 0) - (a.criadoEm?.seconds || 0)); if (vista === "rotina") desenhar(); }, () => {});
  offCulto = onSnapshot(query(collection(db, "cultos"), where("departamentoId", "==", dep.id)), async (snap) => {
    const hoje = new Date(); hoje.setHours(0,0,0,0);
    const cultosDoDep = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((c) => c.data?.toDate && c.data.toDate() >= hoje).sort((a,b) => a.data.toMillis() - b.data.toMillis());
    cultosPassados = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((c) => c.data?.toDate && c.data.toDate() < new Date()).sort((a, b) => b.data.toMillis() - a.data.toMillis()).slice(0, 4);
    proximoCulto = cultosDoDep[0] || null; escaladosCulto = [];
    if (proximoCulto?.id) {
       try {
         // O líder consulta somente os registros vinculados ao ID do culto do próprio departamento.
         // A regra do Firestore também valida o departamento do culto antes de liberar a leitura.
         const ss = await getDocs(query(collection(db, "escalas"), where("cultoId", "==", proximoCulto.id), where("departamentoId", "==", dep.id)));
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
$("#dock").addEventListener("click", (e) => { const a = e.target.closest("[data-aba]"); if (!a) return; e.preventDefault(); ir(a.dataset.aba); });
function novoPedido() {
  formulario(u.departamento, true, (enviado) => { if (enviado) { toast("Pedido enviado! A Mídia já foi avisada."); filtro = "ativos"; ir("pedidos"); } });
}

// ---------- desenho das telas ----------
const papel = () => (u.nivelDepartamento === "vice" ? "Vice-liderança" : "Liderança");
function cabecalho(titulo, texto, acao = "") {
  return `<div class="lid-topo">${logoDep(dep)}<div class="dp-quem"><b>${esc(dep.nome)}</b><small>${papel()} · ${esc(u.nome || "")}</small></div></div><div class="lid-titulo"><div><h1>${titulo}</h1><p>${texto}</p></div>${acao}</div>`;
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
const itemPedido = (p) => `<button class="dp-item" data-p="${esc(p.id)}"><span class="dp-ico">${icone(p.tipo)}</span><span class="dp-item-txt"><b>${esc(p.titulo)}</b><small>${esc(p.tipo)} · ${quando(p.criadoEm)}</small><span class="dp-selo ${esc(p.status)}">${p.cancelado ? "Cancelado" : p.arquivado ? "Arquivado" : STATUS[p.status] || ""}</span></span>${novidade(p) ? `<i class="dp-novo" aria-label="Novidade"></i>` : ""}</button>`;

const nomeCulto = (c) => c.tipo || c.nome || c.titulo || "Culto";
function emQuantosDias(ts) {
  const d = ts.toDate(); d.setHours(0, 0, 0, 0); const h = new Date(); h.setHours(0, 0, 0, 0);
  const n = Math.round((d - h) / 86400000);
  return n <= 0 ? "Hoje" : n === 1 ? "Amanhã" : `Em ${n} dias`;
}
const blocoData = (ts) => ts?.toDate ? `<span class="leader-program-date"><b>${ts.toDate().getDate()}</b><small>${ts.toDate().toLocaleDateString("pt-BR", { month: "short" }).replace(".", "")}</small></span>` : `<span class="leader-program-date"><b>?</b></span>`;
const confirmado = (x) => x.status === "confirmado" || (!x.status && x.confirmado);
function cardCulto(c, clicavel) {
  const n = escaladosCulto.length, ok = escaladosCulto.filter(confirmado).length;
  const tag = clicavel ? "button" : "div";
  return `<${tag} class="lid-culto" ${clicavel ? 'type="button" data-ir="agenda"' : ""}>${blocoData(c.data)}<span class="lid-culto-txt"><small>Próximo culto · <em>${emQuantosDias(c.data)}</em></small><b>${esc(nomeCulto(c))}</b><small>${dataBonita(c.data)}${c.horario ? ` · ${esc(c.horario)}` : ""}</small>${c.tema ? `<small>Tema: ${esc(c.tema)}</small>` : ""}${c.local ? `<small>${esc(c.local)}</small>` : ""}<span class="lid-equipe">${n ? `Mídia: ${ok} de ${n} ${ok === 1 ? "confirmado" : "confirmados"}` : "Equipe da Mídia ainda não escalada"}</span></span>${clicavel ? svgIcon("chevron", 18) : ""}</${tag}>`;
}
const linhaAtividade = (x) => `<button type="button" class="leader-program-row leader-click-row" data-atividade="${esc(x.id)}">${blocoData(x.data)}<span class="leader-program-copy"><b>${esc(x.titulo)}</b><small>${dataBonita(x.data)}${x.hora ? ` · ${esc(x.hora)}` : ""}${x.local ? ` · ${esc(x.local)}` : ""}</small><small class="lid-visivel">${x.publicado === true ? "Visível no link público" : "Somente liderança e Mídia"}</small></span>${svgIcon("chevron", 17)}</button>`;
const painel = (titulo, extra, corpo) => `<section class="dp-card leader-panel"><div class="leader-panel-head"><h2>${titulo}</h2>${extra}</div>${corpo}</section>`;
const botaoNovo = (acao, texto) => `<button type="button" class="leader-text-button" data-acao="${acao}">${svgIcon("plus", 15)} ${texto}</button>`;
const contador = (n) => `<span class="leader-count">${n}</span>`;

function telaInicio() {
  const ultimo = pedidos.find((p) => !p.arquivado && !p.cancelado), n = (g) => pedidos.filter(GRUPOS[g]).length;
  const cardAvisos = suportaAvisos() && Notification.permission === "default" && !(ios && !app.instalado)
    ? `<div class="dp-card"><h2>Quer ser avisado?</h2><p>A gente avisa no celular quando a Mídia responder ou terminar o seu pedido.</p><button class="dp-btn sec" data-acao="avisos" style="margin-top:12px">Ativar avisos</button></div>` : "";
  $("#hero").innerHTML = `<section class="lid-capa">${logoDep(dep, "grande")}<small>${esc(dep.nome)} · ${papel()}</small><h1>A paz do Senhor, ${esc(primeiroNome(u.nome) || "líder")}!</h1><button class="dp-btn claro" data-ir="novo">＋ Pedir à Mídia</button></section>`;
  $("#vista").innerHTML = `${cardAvisos}
    ${proximoCulto ? cardCulto(proximoCulto, true) : `<div class="leader-soft-empty">Nenhum próximo culto do departamento cadastrado. Quando a Mídia cadastrar, ele aparece aqui.</div>`}
    ${pedidos.length ? `<div class="lid-nums">${["esperando", "andamento", "concluidos"].map((g) => `<button class="dp-num" data-filtro="${g}"><b>${n(g)}</b><span>${NOME_FILTRO[g]}</span></button>`).join("")}</div>` : ""}
    ${ultimo ? `<div class="dp-card"><h2>Seu último pedido</h2><div class="dp-lista" style="margin-top:12px">${itemPedido(ultimo)}</div>${etapas(ultimo)}</div>` : `<div class="dp-vazio dp-card"><b>Nenhum pedido ainda</b><p>Peça uma arte, uma cobertura de fotos ou um vídeo.</p><button class="dp-btn" data-ir="novo">Fazer o primeiro pedido</button></div>`}
    ${cardAniversarios(membros)}
    ${cultosPassados.length ? painel("Fotos dos cultos", "", `<div>${cultosPassados.map((c) => `<button type="button" class="leader-program-row leader-click-row" data-fotos="${esc(c.id)}">${blocoData(c.data)}<span class="leader-program-copy"><b>${esc(nomeCulto(c))}</b><small>Ver fotos</small></span>${svgIcon("chevron", 17)}</button>`).join("")}</div>`) : ""}
    ${painel("Próximas atividades", botaoNovo("nova-programacao", "Adicionar"), programacoes.length ? `<div>${programacoes.slice(0, 3).map(linhaAtividade).join("")}</div>` : `<div class="leader-soft-empty">Cadastre ensaios, reuniões e ações do departamento.</div>`)}
    ${comunicados.length ? `<section class="leader-inline-section"><div class="leader-inline-heading"><h2>Comunicados</h2><button data-ir="rotina">Ver todos</button></div>${comunicados.slice(0, 2).map(cardComunicado).join("")}</section>` : ""}`;
}
function telaPedidos() {
  const lista = pedidos.filter(GRUPOS[filtro] || GRUPOS.ativos);
  const visiveis = lista.slice(0, pedidosVisiveis);
  $("#hero").innerHTML = cabecalho("Pedidos", `${pedidos.filter((p) => !p.arquivado && !p.cancelado).length} pedidos ativos ou em histórico do departamento`, `<button type="button" class="page-add" data-ir="novo">＋ Novo</button>`);
  $("#vista").innerHTML = `<div class="dp-chips" role="tablist">${Object.keys(GRUPOS).map((k) => `<button class="${filtro === k ? "on" : ""}" data-filtro="${k}">${NOME_FILTRO[k]}${k !== "todos" ? ` (${pedidos.filter(GRUPOS[k]).length})` : ""}</button>`).join("")}</div>
    ${visiveis.length ? `<div class="dp-lista">${visiveis.map(itemPedido).join("")}</div>${lista.length > visiveis.length ? `<button class="dp-btn sec" data-acao="mais-pedidos">Carregar mais pedidos (${lista.length-visiveis.length})</button>` : ""}` : `<div class="dp-vazio dp-card"><span>${pedidos.length ? "🔎" : "📭"}</span><b>${pedidos.length ? "Nada nesta lista" : "Nenhum pedido ainda"}</b><p>${pedidos.length ? "Não há pedidos nesta categoria." : "Faça o seu primeiro pedido para a Mídia."}</p>${pedidos.length ? "" : `<button class="dp-btn" data-ir="novo">Fazer um pedido</button>`}</div>`}`;
}
function infoDetalhe(p) {
  const marcos = [{ s: "aguardando", em: p.criadoEm?.toDate?.().getTime() }, ...(p.historico || [])].filter((h) => h.em);
  $("#hero").innerHTML = `<div class="lid-topo"><button type="button" class="lid-voltar" data-ir="pedidos" aria-label="Voltar">←</button><div class="dp-quem"><b>${esc(p.tipo)}</b><small>Pedido ${esc(p.id.slice(0, 6).toUpperCase())}</small></div></div><div class="lid-titulo"><div><h1>${esc(p.titulo)}</h1><span class="dp-selo ${esc(p.status)}">${STATUS[p.status] || ""}</span></div></div><div class="dp-card">${etapas(p)}</div>`;
  $("#detInfo").innerHTML = `
    ${p.resposta ? `<div class="dp-card"><h2>💬 Resposta da Mídia</h2><p style="color:var(--ink);white-space:pre-wrap">${esc(p.resposta)}</p></div>` : ""}
    ${/^https?:\/\//.test(p.material || "") ? `<div class="dp-card dp-material"><h2>🎁 Seu material está pronto</h2><a class="dp-btn" href="${esc(p.material)}" target="_blank" rel="noopener">Abrir o material</a><button class="dp-btn verde" data-acao="baixar-material" data-url="${esc(p.material)}" data-nome="${esc(p.titulo)}">${svgIcon("download",16)} Baixar material</button>${p.feedbackLider ? `<div class="dp-ok">Seu retorno: ${({ recebido: "recebimento confirmado", aprovado: "material aprovado", ajuste: "alteração solicitada" })[p.feedbackLider] || "enviado"}</div>` : ""}<div class="leader-material-feedback"><button class="dp-btn sec" data-acao="feedback-material" data-feedback="recebido">✓ Recebi</button><button class="dp-btn sec" data-acao="feedback-material" data-feedback="aprovado">Material aprovado</button><button class="dp-btn contorno" data-acao="feedback-material" data-feedback="ajuste">Solicitar alteração</button></div><button class="dp-btn verde" data-acao="zap-material">Compartilhar no WhatsApp</button></div>` : ""}
    <div class="dp-card"><h2>Seu pedido</h2>${resumo(p)}${!p.arquivado && !p.cancelado && ["aguardando","visualizado"].includes(p.status) ? `<div class="dp-acoes" style="margin-top:12px"><button class="dp-btn sec" data-acao="editar-pedido">${svgIcon("edit",16)} Corrigir pedido</button><button class="dp-btn contorno" data-acao="cancelar-pedido">Cancelar pedido</button></div>` : ""}${p.arquivado ? `<p class="dp-ok">Este pedido está arquivado.</p><button class="dp-btn sec" data-acao="restaurar-pedido">Restaurar pedido</button>` : p.status === "concluido" && !p.cancelado ? `<button class="dp-btn sec" data-acao="arquivar-pedido">Arquivar pedido</button>` : ""}${p.cancelado ? `<p class="dp-erro">Este pedido foi cancelado.</p>` : ""}</div>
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
  return `<button type="button" class="leader-comm-card leader-click-row" data-comunicado="${esc(c.id)}"><span class="leader-comm-icon">${svgIcon("megaphone",17)} COMUNICADO</span><b>${esc(c.titulo)}</b><p>${esc(c.texto)}</p><small>${esc(c.autorNome || "Liderança")} · ${quando(c.criadoEm)}</small><span class="leader-card-open">Ver detalhes ${svgIcon("chevron",15)}</span></button>`;
}
function telaAgenda() {
  const equipes = escaladosCulto.length ? `<div>${escaladosCulto.map((x) => `<div class="leader-scale-row"><span class="leader-scale-icon">${svgIcon(/foto|câmera|camera|vídeo|video/i.test(x.funcao || "") ? "camera" : "users", 19)}</span><div><b>${esc(x.funcao || "Equipe de Mídia")}</b><small>${esc(x.pessoa || "A definir")}</small></div><span class="leader-scale-state ${confirmado(x) ? "ok" : x.status === "recusado" ? "nao" : ""}">${confirmado(x) ? "Confirmado" : x.status === "recusado" ? "Não poderá" : "Aguardando"}</span></div>`).join("")}</div>` : `<div class="leader-soft-empty">A equipe de Mídia ainda não foi escalada para este culto.</div>`;
  $("#hero").innerHTML = cabecalho("Agenda", "Próximo culto, equipe da Mídia e atividades");
  $("#vista").innerHTML = `${proximoCulto ? `${cardCulto(proximoCulto)}${painel("Quem estará servindo", contador(escaladosCulto.length), equipes)}` : `<div class="leader-soft-empty">Quando a Mídia cadastrar um culto de ${esc(dep.nome)}, ele aparece aqui.</div>`}
  ${painel("Próximas atividades", botaoNovo("nova-programacao", "Adicionar"), programacoes.length ? `<div>${programacoes.map(linhaAtividade).join("")}</div>` : `<div class="leader-soft-empty">Nenhuma atividade futura. Adicione ensaios, reuniões e outras datas.</div>`)}`;
}
function telaRotina() {
  const materiais = pedidos.filter((p) => /^https?:\/\//.test(p.material || "") && !p.arquivado && !p.cancelado && (!buscaMateriais || `${p.titulo} ${p.tipo}`.toLowerCase().includes(buscaMateriais.toLowerCase()))).sort((a,b)=>(b.atualizadoEm?.seconds||b.criadoEm?.seconds||0)-(a.atualizadoEm?.seconds||a.criadoEm?.seconds||0));
  const situacao = { novo: "Recebido pela Mídia", em_analise: "Em análise", criado: "Evento criado", recusado: "Não aprovado" };
  $("#hero").innerHTML = cabecalho("Rotina", "Avisos, eventos e materiais do departamento");
  $("#vista").innerHTML = `<div class="leader-action-grid">
    <button type="button" data-acao="novo-comunicado"><span>${svgIcon("megaphone", 21)}</span><b>Publicar comunicado</b></button>
    <button type="button" data-acao="nova-programacao"><span>${svgIcon("calendar", 21)}</span><b>Cadastrar programação</b></button>
    <button type="button" data-acao="novo-evento"><span>${svgIcon("ticket", 21)}</span><b>Solicitar evento</b></button>
  </div>
  ${painel("Comunicados", contador(comunicados.length), comunicados.length ? comunicados.map(cardComunicado).join("") : `<div class="leader-soft-empty">Publique o primeiro aviso para a equipe.</div>`)}
  ${painel("Pedidos de evento", contador(pedidoEventoDep.filter((x)=>!x.arquivado).length), pedidoEventoDep.length ? `<div>${pedidoEventoDep.filter((x)=>!x.arquivado).slice(0,eventosVisiveis).map((x) => `<button type="button" class="leader-program-row leader-click-row" data-pedido-evento="${esc(x.id)}"><span class="leader-event-icon">${svgIcon("ticket", 18)}</span><span class="leader-program-copy"><b>${esc(x.titulo)}</b><small>${dataBonita(x.data)} · ${situacao[x.status] || "Recebido"}</small></span>${svgIcon("chevron", 17)}</button>`).join("")}${pedidoEventoDep.filter((x)=>!x.arquivado).length>eventosVisiveis?`<button class="dp-btn sec" data-acao="mais-eventos">Ver mais solicitações</button>`:""}</div>` : `<div class="leader-soft-empty">O andamento das solicitações de evento aparece aqui.</div>`)}
  ${painel("Materiais entregues", contador(materiais.length), `<label class="dp-campo leader-material-search"><span>Buscar material</span><input type="search" id="buscaMateriais" placeholder="Nome ou tipo do material" value="${esc(buscaMateriais)}"></label>${materiais.length ? `<div>${materiais.slice(0,materiaisVisiveis).map((p) => `<div class="leader-library-row"><span>${svgIcon("file", 19)}</span><div><b>${esc(p.titulo)}</b><small>${esc(p.tipo)} · ${quando(p.atualizadoEm || p.criadoEm)}</small></div><button type="button" class="leader-download-button" data-acao="baixar-material" data-url="${esc(p.material)}" data-nome="${esc(p.titulo)}">${svgIcon("download", 16)} Baixar</button></div>`).join("")}${materiais.length>materiaisVisiveis?`<button type="button" class="dp-btn sec" data-acao="mais-materiais">Carregar mais materiais (${materiais.length-materiaisVisiveis})</button>`:""}</div>` : `<div class="leader-soft-empty">${buscaMateriais ? "Nenhum material encontrado." : "Quando a Mídia entregar um material, ele aparece aqui."}</div>`}`)}`;
}
function abrirFormularioRotina(tipo, item = null) {
  const evento = tipo === "evento", comunicado = tipo === "comunicado", edicao = !!item;
  const titulo = evento ? "Solicitar criação de evento" : comunicado ? (edicao ? "Editar comunicado" : "Novo comunicado") : (edicao ? "Editar programação" : "Nova programação");
  const dataAtual = item?.data?.toDate ? (() => { const d = item.data.toDate(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; })() : "";
  const campos = comunicado
    ? `<label class="dp-campo"><span>Título do comunicado</span><input name="titulo" maxlength="90" required value="${esc(item?.titulo || "")}" placeholder="Ex.: Ensaio geral"></label><label class="dp-campo"><span>Mensagem</span><textarea name="texto" maxlength="1200" required placeholder="Escreva o aviso para os integrantes...">${esc(item?.texto || "")}</textarea></label>`
    : evento
      ? `<label class="dp-campo"><span>Nome do evento</span><input name="titulo" maxlength="100" required value="${esc(item?.titulo || "")}" placeholder="Ex.: Congresso de Jovens"></label>
        <label class="dp-campo"><span>Tipo de evento</span><select name="categoria" required><option value="">Selecione</option>${["Congresso","Conferência","Retiro","Encontro","Culto especial","Campanha","Seminário","Outro"].map(v=>`<option ${item?.categoria===v?"selected":""}>${v}</option>`).join("")}</select></label>
        <div class="dp-dois"><label class="dp-campo"><span>Início</span><input name="data" type="date" required min="${new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0,10)}" value="${dataAtual}"></label><label class="dp-campo"><span>Horário</span><input name="hora" type="time" value="${esc(item?.hora || "")}"></label></div>
        <label class="dp-campo"><span>Data de término (se houver)</span><input name="dataFim" type="date" value="${item?.dataFim || ""}"></label>
        <label class="dp-campo"><span>Local</span><input name="local" maxlength="120" value="${esc(item?.local || "")}" placeholder="Local do evento"></label>
        <div class="dp-dois"><label class="dp-campo"><span>Tema</span><input name="tema" maxlength="160" value="${esc(item?.tema || "")}"></label><label class="dp-campo"><span>Versículo</span><input name="versiculo" maxlength="120" value="${esc(item?.versiculo || "")}"></label></div>
        <label class="dp-campo"><span>Público-alvo</span><input name="publico" maxlength="120" value="${esc(item?.publico || "")}" placeholder="Ex.: Jovens, famílias, igreja toda"></label>
        <label class="dp-campo"><span>Previsão de participantes</span><input name="estimativa" type="number" min="1" max="10000" value="${esc(item?.estimativa || "")}"></label>
        <label class="dp-campo"><span>O que o evento precisa?</span><div class="leader-event-checks">${["Divulgação e artes","Inscrições pelo SINAL","Controle de vagas","Pagamento/Pix","Camisas ou produtos","Cobertura de fotos","Cobertura de vídeo"].map(v=>`<label><input type="checkbox" name="necessidades" value="${v}" ${(item?.necessidades||[]).includes(v)?"checked":""}><span>${v}</span></label>`).join("")}</div></label>
        <label class="dp-campo"><span>Detalhes e orientações para a Mídia</span><textarea name="detalhes" maxlength="2000" placeholder="Conte o que a equipe precisa saber para avaliar e organizar o evento...">${esc(item?.detalhes || "")}</textarea></label>`
      : `<label class="dp-campo"><span>Nome da programação</span><input name="titulo" maxlength="100" required value="${esc(item?.titulo || "")}" placeholder="Ex.: Ensaio de jovens"></label><label class="dp-campo"><span>Data</span><input name="data" type="date" required min="${new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0,10)}" value="${dataAtual}"></label><div class="dp-dois"><label class="dp-campo"><span>Horário</span><input name="hora" type="time" value="${esc(item?.hora || "")}"></label><label class="dp-campo"><span>Local</span><input name="local" maxlength="120" value="${esc(item?.local || "")}" placeholder="Local da programação"></label></div><label class="dp-campo"><span>Detalhes</span><textarea name="detalhes" maxlength="1200" placeholder="Descreva as informações importantes...">${esc(item?.detalhes || "")}</textarea></label>`;
  const visibilidade = evento ? "" : `<label class="leader-visibility"><input type="checkbox" name="publicado" ${item?.publicado === true ? "checked" : ""}><span><b>Mostrar no link público do departamento</b><small>Se desmarcado, só a liderança e a Mídia verão este conteúdo.</small></span></label>`;
  const intro = evento ? "O pedido será enviado à Central da Mídia. A equipe vai analisar e, se aprovado, abrirá o cadastro do evento já preenchido no SINAL." : comunicado ? "O comunicado fica disponível para a liderança e para a Mídia. Você escolhe se ele também aparece no link público." : "A programação fica na agenda interna do departamento e na Central da Mídia. Você escolhe se ela também aparece no link público.";
  const sh = abrirSheet({ titulo, html: `<form id="formRotina" class="dp-card leader-form-card"><p class="leader-form-intro">${intro}</p>${campos}${visibilidade}<p class="dp-erro" id="erroRotina" hidden></p><button type="submit" class="dp-btn" id="salvarRotina">${evento ? "Enviar solicitação à Mídia" : edicao ? "Salvar alterações" : comunicado ? "Publicar comunicado" : "Salvar programação"}</button></form>` });
  const f = $("#formRotina", sh.el);
  f.onsubmit = async (e) => {
    e.preventDefault(); const b = $("#salvarRotina", sh.el), erro = $("#erroRotina", sh.el); b.disabled = true; b.textContent = evento ? "Enviando…" : "Salvando…"; erro.hidden = true;
    try {
      const base = { dep: dep.id, departamentoNome: dep.nome, titulo: f.elements.namedItem("titulo").value.trim(), atualizadoEm: serverTimestamp() };
      const autoria = { autorUid: u.uid, autorNome: u.nome || (u.nivelDepartamento === "vice" ? "Vice-liderança" : "Liderança") };
      if (comunicado) {
        const dados = { ...base, texto: f.elements.namedItem("texto").value.trim(), ativo: true, publicado: f.elements.namedItem("publicado").checked };
        if (edicao) { const { dep: _d, departamentoNome: _n, ...muda } = dados; await updateDoc(doc(db, "comunicadosDept", item.id), muda); Object.assign(item, muda); }
        else { const ref = await addDoc(collection(db, "comunicadosDept"), { ...dados, ...autoria, criadoEm: serverTimestamp() }); await avisarMidiaRotina("comunicado", ref.id); }
      } else {
        const [a,m,d] = f.elements.namedItem("data").value.split("-").map(Number); const data = Timestamp.fromDate(new Date(a,m-1,d,12,0,0));
        const dados = { ...base, data, hora: f.elements.namedItem("hora").value || "", local: f.elements.namedItem("local").value.trim(), detalhes: f.elements.namedItem("detalhes").value.trim() };
        if (evento) {
          const necessidades = [...f.querySelectorAll('input[name="necessidades"]:checked')].map((el) => el.value);
          const dadosEvento = { ...dados, categoria: f.elements.namedItem("categoria").value, dataFim: f.elements.namedItem("dataFim").value || "", tema: f.elements.namedItem("tema").value.trim(), versiculo: f.elements.namedItem("versiculo").value.trim(), publico: f.elements.namedItem("publico").value.trim(), estimativa: Number(f.elements.namedItem("estimativa").value) || null, necessidades };
          const ref = await addDoc(collection(db, "pedidosEventoDept"), { ...dadosEvento, ...autoria, status: "novo", criadoEm: serverTimestamp(), nivelSolicitante: u.nivelDepartamento || "lider" });
          await avisarMidiaEvento(ref.id);
        } else {
          dados.publicado = f.elements.namedItem("publicado").checked;
          if (edicao) { const { dep: _d, departamentoNome: _n, ...muda } = dados; await updateDoc(doc(db, "programacoesDept", item.id), muda); Object.assign(item, muda); }
          else { const ref = await addDoc(collection(db, "programacoesDept"), { ...dados, ...autoria, criadoEm: serverTimestamp() }); await avisarMidiaRotina("programacao", ref.id); }
        }
      }
      toast(evento ? "Solicitação enviada! A Mídia verá na Central." : comunicado ? (edicao ? "Comunicado atualizado." : "Comunicado publicado.") : (edicao ? "Programação atualizada." : "Programação cadastrada."));
      sh.fechar(); desenhar();
    } catch (err) { console.error("Falha ao salvar rotina do departamento:", err); erro.textContent = err.code === "permission-denied" ? "Sua conta não tem permissão para esta alteração. Confira o nível de acesso e as regras do Firestore." : "Não foi possível salvar. Confira a conexão e tente novamente."; erro.hidden = false; b.disabled = false; b.textContent = evento ? "Enviar solicitação à Mídia" : edicao ? "Salvar alterações" : comunicado ? "Publicar comunicado" : "Salvar programação"; }
  };
}
function abrirDetalheAtividade(id) {
  const x = programacoes.find((p) => p.id === id); if (!x) return;
  const podeGerenciar = u.nivelDepartamento === "lider" || x.autorUid === u.uid;
  const s = abrirSheet({ titulo: "Detalhes da programação", html: `<div class="dp-card leader-detail-card"><span class="leader-kicker">${x.publicado === true ? "VISÍVEL NO LINK PÚBLICO" : "AGENDA INTERNA"}</span><h2>${esc(x.titulo)}</h2><p>${dataBonita(x.data)}${x.hora ? ` · ${esc(x.hora)}` : ""}</p>${x.local ? `<p>${svgIcon("pin",15)} ${esc(x.local)}</p>` : ""}${x.detalhes ? `<div class="leader-detail-note">${esc(x.detalhes)}</div>` : ""}<p class="leader-detail-meta">Criado por ${esc(x.autorNome || "Liderança")}</p>${podeGerenciar ? `<button class="dp-btn" id="editarAtividade">${svgIcon("edit",16)} Editar programação</button><button class="dp-btn perigo" id="excluirAtividade" style="margin-top:8px">${svgIcon("trash",16)} Excluir programação</button>` : ""}</div>` });
  $("#editarAtividade", s.el)?.addEventListener("click", () => { s.fechar(); abrirFormularioRotina("programacao", x); });
  $("#excluirAtividade", s.el)?.addEventListener("click", async () => { if (!confirm("Excluir esta programação?")) return; try { await deleteDoc(doc(db,"programacoesDept",id)); programacoes = programacoes.filter((p)=>p.id!==id); toast("Programação excluída."); s.fechar(); desenhar(); } catch { toast("Não foi possível excluir a programação."); } });
}
function abrirDetalheComunicado(id) {
  const x = comunicados.find((p) => p.id === id); if (!x) return;
  const podeGerenciar = u.nivelDepartamento === "lider" || x.autorUid === u.uid;
  const s = abrirSheet({ titulo: "Comunicado do departamento", html: `<div class="dp-card leader-detail-card"><span class="leader-kicker">${x.publicado === true ? "VISÍVEL NO LINK PÚBLICO" : "SOMENTE EQUIPE"}</span><h2>${esc(x.titulo)}</h2><div class="leader-detail-note">${esc(x.texto)}</div><p class="leader-detail-meta">Publicado por ${esc(x.autorNome || "Liderança")} · ${quando(x.criadoEm)}</p>${podeGerenciar ? `<button class="dp-btn" id="editarComunicado">${svgIcon("edit",16)} Editar comunicado</button><button class="dp-btn perigo" id="excluirComunicado" style="margin-top:8px">${svgIcon("trash",16)} Excluir comunicado</button>` : ""}</div>` });
  $("#editarComunicado", s.el)?.addEventListener("click", () => { s.fechar(); abrirFormularioRotina("comunicado", x); });
  $("#excluirComunicado", s.el)?.addEventListener("click", async () => { if (!confirm("Excluir este comunicado?")) return; try { await deleteDoc(doc(db,"comunicadosDept",id)); comunicados = comunicados.filter((p)=>p.id!==id); toast("Comunicado excluído."); s.fechar(); desenhar(); } catch { toast("Não foi possível excluir o comunicado."); } });
}
function abrirDetalhePedidoEvento(id) {
  const x = pedidoEventoDep.find((p) => p.id === id); if (!x) return;
  const status = { novo: "Recebido pela Mídia", em_analise: "Em análise", criado: "Evento criado", recusado: "Não aprovado" };
  abrirSheet({ titulo: "Acompanhamento do pedido", html: `<div class="dp-card leader-detail-card"><span class="leader-kicker">SOLICITAÇÃO ENVIADA À MÍDIA</span><h2>${esc(x.titulo)}</h2><p>${dataBonita(x.data)}${x.hora ? ` · ${esc(x.hora)}` : ""}</p>${x.local ? `<p>${svgIcon("pin",15)} ${esc(x.local)}</p>` : ""}${x.categoria ? `<p><b>Tipo:</b> ${esc(x.categoria)}</p>` : ""}${x.dataFim ? `<p><b>Término:</b> ${esc(x.dataFim)}</p>` : ""}${x.tema ? `<p><b>Tema:</b> ${esc(x.tema)}</p>` : ""}${x.versiculo ? `<p><b>Versículo:</b> ${esc(x.versiculo)}</p>` : ""}${x.publico ? `<p><b>Público:</b> ${esc(x.publico)}</p>` : ""}${x.estimativa ? `<p><b>Estimativa:</b> ${esc(x.estimativa)} pessoas</p>` : ""}${x.necessidades?.length ? `<p><b>Necessidades:</b> ${x.necessidades.map(esc).join(" · ")}</p>` : ""}${x.detalhes ? `<div class="leader-detail-note">${esc(x.detalhes)}</div>` : ""}<div class="leader-request-status"><b>${status[x.status] || "Recebido"}</b>${x.status === "criado" ? `<p>O evento já foi criado pela Mídia. Acesse a aba Eventos do SINAL para conferir.</p>` : x.status === "recusado" ? `<p>A Mídia não conseguiu atender a solicitação. Você pode conversar com a equipe pelo pedido de mídia.</p>` : `<p>A Mídia verá a solicitação na Central e atualizará o andamento por aqui.</p>`}</div>${x.eventoId ? `<a class="dp-btn" href="/evento/${encodeURIComponent(x.eventoId)}">Ver evento criado</a>` : ""}</div>` });
}

function telaDepto() {
  const permissao = suportaAvisos() ? Notification.permission : "indisponivel";
  const avisoTxt = { granted: "Ativados neste aparelho", denied: "Bloqueados. Libere nas configurações do navegador.", default: "Desativados", indisponivel: ios && !app.instalado ? "No iPhone, instale o app primeiro." : "Este navegador não recebe avisos." }[permissao];
  $("#hero").innerHTML = cabecalho("Meu departamento", "Link, avisos e sua conta");
  $("#vista").innerHTML = `
    <div class="dp-card lid-identidade">${logoDep(dep, "grande")}<h2>${esc(dep.nome)}</h2><p>${[dep.lider && `Líder: ${dep.lider}`, dep.vice && `Vice: ${dep.vice}`].filter(Boolean).map(esc).join(" · ") || "Departamento"}</p></div>
    ${painelMembros(membros)}
    <div class="dp-card"><h2>🔗 Link do departamento</h2><p>Quem tiver esse link consegue mandar pedidos para a Mídia em nome do seu departamento. Compartilhe só com a sua equipe.</p><div class="dp-campo" style="margin:12px 0 0"><input readonly value="${esc(linkDep())}" aria-label="Link do departamento"></div><div class="dp-acoes"><button class="dp-btn sec" data-acao="copiar">Copiar link</button><button class="dp-btn verde" data-acao="zap-link">Enviar no WhatsApp</button></div></div>
    <div class="dp-card"><h2>Ajustes</h2>
      <label class="dp-switch" style="margin-top:12px"><span>Letras maiores</span><input type="checkbox" id="chkLetra" ${document.documentElement.classList.contains("grande") ? "checked" : ""}></label>
      <div class="dp-switch" style="margin-top:10px"><span>Avisos<br><small style="font-weight:500;color:var(--dim)">${avisoTxt}</small></span>${permissao === "default" ? `<button class="dp-btn peq" data-acao="avisos">Ativar</button>` : ""}</div>
      <button class="dp-btn sec" data-instalar data-acao="instalar" style="margin-top:10px" ${app.instalado ? "hidden" : ""}>📲 Baixar o app</button></div>
    <button class="dp-btn perigo" data-acao="sair">Sair da conta</button>`;
  $("#chkLetra").onchange = (e) => letra(e.target.checked);
}


async function compartilharMaterial(p) {
  const texto = `Olá! A Equipe de Mídia da IEADERN Parque Verde disponibilizou este material para o departamento ${dep.nome}.\n\n📎 ${p.titulo}\n${p.material}`;
  try {
    if (navigator.share && navigator.canShare) {
      const r = await fetch(p.material, { mode: "cors", credentials: "omit" });
      if (r.ok) {
        const blob = await r.blob();
        const ext = (blob.type || "image/jpeg").includes("png") ? "png" : (blob.type || "").includes("webp") ? "webp" : "jpg";
        const arquivo = new File([blob], `${String(p.titulo || "material").replace(/[^a-z0-9_-]/gi,"-")}.${ext}`, { type: blob.type || "image/jpeg" });
        const dados = { files: [arquivo], title: p.titulo, text: texto.replace(`\n${p.material}`, "") };
        if (navigator.canShare(dados)) { await navigator.share(dados); return; }
      }
    }
  } catch (e) { if (e?.name === "AbortError") return; }
  zap(texto);
}
function abrirEdicaoPedido(p) {
  if (!["aguardando", "visualizado"].includes(p.status) || p.arquivado || p.cancelado) return toast("Este pedido já está em atendimento e não pode mais ser editado.");
  const s = abrirSheet({ titulo: "Corrigir pedido", html: `<form id="editarPedidoLider" class="dp-card"><label class="dp-campo"><span>Título</span><input name="titulo" maxlength="120" required value="${esc(p.titulo)}"></label><label class="dp-campo"><span>Data</span><input name="data" type="date" value="${esc(p.data || "")}"></label><div class="dp-dois"><label class="dp-campo"><span>Horário</span><input name="hora" type="time" value="${esc(p.hora || "")}"></label><label class="dp-campo"><span>Local</span><input name="local" maxlength="120" value="${esc(p.local || "")}"></label></div><label class="dp-campo"><span>Informações e detalhes</span><textarea name="detalhes" maxlength="2000">${esc(p.detalhes || "")}</textarea></label><label class="dp-campo"><span>Texto para a arte</span><textarea name="texto" maxlength="1000">${esc(p.texto || "")}</textarea></label><p class="dp-erro" id="erroEditarPedido" hidden></p><button class="dp-btn" id="salvarEdicaoPedido">Salvar correções</button></form>` });
  $("#editarPedidoLider",s.el).onsubmit=async(e)=>{e.preventDefault();const f=e.currentTarget,b=$("#salvarEdicaoPedido",s.el),err=$("#erroEditarPedido",s.el);b.disabled=true;b.textContent="Salvando…";err.hidden=true;try{await updateDoc(doc(db,"pedidosDep",p.id),{titulo:f.titulo.value.trim(),data:f.data.value||"",hora:f.hora.value||"",local:f.local.value.trim(),detalhes:f.detalhes.value.trim(),texto:f.texto.value.trim(),atualizadoEm:serverTimestamp()});avisarMidia(p.id,"mensagem");toast("Pedido corrigido. A Mídia foi avisada.");s.fechar();}catch{err.textContent="Não foi possível salvar. Confira a conexão e as permissões.";err.hidden=false;b.disabled=false;b.textContent="Salvar correções";}};
}

$("#app").addEventListener("input", (e) => { if (e.target.id === "buscaMateriais") { buscaMateriais=e.target.value; materiaisVisiveis=8; const pos=e.target.selectionStart; desenhar(); const campo=$("#buscaMateriais"); campo?.focus(); campo?.setSelectionRange(pos,pos); } });

// ---------- toques ----------
$("#app").addEventListener("click", async (e) => {
  const t = e.target.closest("[data-p],[data-ir],[data-filtro],[data-acao],[data-atividade],[data-comunicado],[data-pedido-evento],[data-membro],[data-parabens],[data-fotos]"); if (!t) return;
  if (t.dataset.membro) return editarMembro(membros.find((m) => m.id === t.dataset.membro), u.departamento, u.uid);
  if (t.dataset.parabens) return parabens(membros.find((m) => m.id === t.dataset.parabens));
  if (t.dataset.fotos) return abrirFotos(cultosPassados.find((c) => c.id === t.dataset.fotos));
  if (t.dataset.p) return ir("detalhe", t.dataset.p);
  if (t.dataset.atividade) return abrirDetalheAtividade(t.dataset.atividade);
  if (t.dataset.comunicado) return abrirDetalheComunicado(t.dataset.comunicado);
  if (t.dataset.pedidoEvento) return abrirDetalhePedidoEvento(t.dataset.pedidoEvento);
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
  if (a === "mais-pedidos") { pedidosVisiveis += 20; return desenhar(); }
  if (a === "mais-materiais") { materiaisVisiveis += 8; return desenhar(); }
  if (a === "mais-eventos") { eventosVisiveis += 6; return desenhar(); }
  if (a === "editar-pedido") { const p = pedidos.find((x) => x.id === aberto); if (p) return abrirEdicaoPedido(p); }
  if (a === "cancelar-pedido") { const p = pedidos.find((x) => x.id === aberto); if (!p || !confirm("Cancelar este pedido? A Mídia será avisada e o histórico será preservado.")) return; try { await updateDoc(doc(db,"pedidosDep",p.id),{cancelado:true,canceladoEm:serverTimestamp(),canceladoPor:u.uid,atualizadoEm:serverTimestamp()}); avisarMidia(p.id,"mensagem"); toast("Pedido cancelado. O histórico foi preservado."); ir("pedidos"); } catch { toast("Não foi possível cancelar o pedido."); } return; }
  if (a === "arquivar-pedido" || a === "restaurar-pedido") { const p = pedidos.find((x) => x.id === aberto); if (!p) return; const arquivado = a === "arquivar-pedido"; try { await updateDoc(doc(db,"pedidosDep",p.id),{arquivado,arquivadoEm:arquivado?serverTimestamp():null,atualizadoEm:serverTimestamp()}); toast(arquivado?"Pedido arquivado.":"Pedido restaurado."); ir("pedidos"); } catch { toast("Não foi possível atualizar o arquivamento."); } return; }
  if (a === "baixar-material") return baixarImagem(t.dataset.url, t.dataset.nome || "material", t);
  if (a === "feedback-material") {
    const p = pedidos.find((x) => x.id === aberto); if (!p) return;
    const tipo = t.dataset.feedback, texto = tipo === "ajuste" ? prompt("O que precisa ser ajustado neste material?") : "";
    if (tipo === "ajuste" && !texto?.trim()) return;
    try { await updateDoc(doc(db, "pedidosDep", p.id), { feedbackLider: tipo, feedbackTexto: texto || "", feedbackEm: serverTimestamp() }); avisarMidia(p.id, "mensagem"); toast(tipo === "ajuste" ? "Pedido de ajuste enviado à Mídia." : tipo === "aprovado" ? "Material aprovado!" : "Recebimento confirmado!"); }
    catch { toast("Não foi possível registrar seu retorno. Confira as permissões do Firestore."); }
    return;
  }
  if (a === "zap-material") { const p = pedidos.find((x) => x.id === aberto); if (p) return compartilharMaterial(p); }
  if (a === "avisos") {
    try {
      const r = await Notification.requestPermission();
      if (r === "granted") { await registrarTokenNotificacao(u); escutarNotificacoes(); toast("Avisos ativados!"); }
      else toast(r === "denied" ? "Avisos bloqueados. Libere nas configurações do navegador." : "Tudo bem, você pode ativar depois.");
    } catch { toast("Não foi possível ativar os avisos agora."); }
    desenhar();
  }
});
