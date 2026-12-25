import { exigirLogin } from "./auth.js";
import { registrarTokenNotificacao, escutarNotificacoes } from "./notificacoes.js";
import { auth, AUTH_DOMAIN_SUFFIX } from "./firebase-config.js";
import { signInWithEmailAndPassword, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { db, doc, getDoc, collection, query, where, onSnapshot, $, esc, formulario, resumo, recentes, STATUS, conversa, zap, updateDoc, arrayRemove } from "./dep.js";
let convite;
if (matchMedia("(display-mode: standalone)").matches || navigator.standalone) $("#app-box").hidden = true;
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); convite = e; });
$("#instalar").onclick = () => {
  if (convite) { convite.prompt(); convite = null; return; }
  $("#ajuda").textContent = /iPhone|iPad/.test(navigator.userAgent)
    ? "No iPhone, abra esta página no Safari, toque em Compartilhar e depois em “Adicionar à Tela de Início”."
    : "Toque nos três pontinhos do navegador e depois em “Instalar app” ou “Adicionar à tela inicial”.";
};
$("#letra").onclick = () => document.documentElement.classList.toggle("grande");
$("#sair").onclick = async () => {
  // celular compartilhado: este aparelho deixa de receber os avisos desta conta
  if (window.Notification?.permission === "granted") {
    const t = await registrarTokenNotificacao(auth.currentUser);
    if (t) await updateDoc(doc(db, "usuarios", auth.currentUser.uid), { pushTokens: arrayRemove(t), push: null }).catch(() => {});
  }
  await signOut(auth); location.reload();
};
$("#entrar").onsubmit = async (e) => {
  e.preventDefault();
  const f = e.target, nome = f.elements.nome.value.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, ".");
  try { await signInWithEmailAndPassword(auth, nome + AUTH_DOMAIN_SUFFIX, f.elements.senha.value); }
  catch { f.querySelector("[role=alert]").textContent = "Nome ou senha não conferem. Tente de novo."; }
};
navigator.serviceWorker?.register("/sw.js");
let iniciado;
onAuthStateChanged(auth, (user) => {
  $("#entrar").hidden = !!user;
  $("#painel").hidden = !user;
  if (!user || iniciado) return;
  iniciado = true;
exigirLogin(async (u) => {
  if (u.papel !== "lider") return location.replace("/inicio.html");
  const d = (await getDoc(doc(db, "departamentos", u.departamento))).data();
  if (!d?.ativo) return ($("#nome").textContent = "Departamento indisponível");
  $("#nome").textContent = d.nome;
  document.documentElement.style.setProperty("--cor", d.cor);
  document.documentElement.style.setProperty("--cor2", d.cor2 || d.cor);
  if (d.logo) { $("#logo").src = d.logo; $("#logo").hidden = false; }
  $("#dados").innerHTML = `<p><b>${esc(d.nome)}</b></p><p>Líder: ${esc(d.lider) || "—"}<br>Vice: ${esc(d.vice) || "—"}<br>Contato: ${esc(d.whatsapp) || "—"}</p>`;
  $("#compartilhar").onclick = () => zap(`Faça seu pedido à Mídia (${d.nome}): ${location.origin}/departamento/${u.departamento}`);
  const GRUPOS = { todos: ["📋 Todos"], espera: ["⏳ Aguardando", "aguardando", "visualizado"], producao: ["🎨 Em andamento", "producao"], respondido: ["💬 Respondidos", "respondido"], concluido: ["✅ Concluídos", "concluido"] };
  let pedidos = [], filtro = "todos", aberto = null, parar;
  const aba = (n) => {
    for (const id of ["inicio", "pedidos", "detalhe", "depto"]) $("#" + id).hidden = id !== n;
    document.querySelectorAll("nav button").forEach((b) => b.classList.toggle("on", b.dataset.aba === n));
    if (n !== "detalhe") { aberto = null; parar?.(); }
    scrollTo(0, 0);
  };
  const lista = (g) => pedidos.filter((p) => g === "todos" || GRUPOS[g].includes(p.status));
  function mostrar() {
    $("#nums").innerHTML = Object.entries(GRUPOS).slice(1).map(([g, [n]]) => `<button class="sec" data-g="${g}"><b>${lista(g).length}</b>${n}</button>`).join("");
    $("#chips").innerHTML = Object.entries(GRUPOS).map(([g, [n]]) => `<button class="sec ${g === filtro ? "on" : ""}" data-g="${g}">${n}</button>`).join("");
    $("#lista").innerHTML = lista(filtro).map((p) => `<button class="op" data-id="${p.id}"><b>${esc(p.titulo)}</b><br>${STATUS[p.status]}${p.material ? " · 🎁 material pronto" : ""}<br><small>${esc(p.tipo)}</small></button>`).join("") || `<div class="card">Nenhum pedido aqui ainda.</div>`;
    const p = pedidos.find((x) => x.id === aberto);
    if (!p) return;
    const material = /^https?:\/\//.test(p.material) ? p.material : "";
    $("#info").innerHTML = `<div class="card">${resumo(p)}${p.resposta ? `<p><b>Resposta da Mídia:</b> ${esc(p.resposta)}</p>` : ""}${material ? `<a class="op" href="${esc(material)}" target="_blank" rel="noopener">🎁 Abrir material pronto</a><button id="enviar">Compartilhar no WhatsApp</button>` : ""}</div><div class="card"><b>Histórico</b><br>Enviado: ${p.criadoEm?.toDate().toLocaleString("pt-BR") || "agora"}${(p.historico || []).map((h) => `<br>${STATUS[h.s]}: ${new Date(h.em).toLocaleString("pt-BR")}`).join("")}</div>`;
    if (material) $("#enviar").onclick = () => zap(`${p.titulo}: ${material}`);
  }
  const escolher = (e) => { const g = e.target.closest("[data-g]")?.dataset.g; if (g) { filtro = g; mostrar(); aba("pedidos"); } };
  $("#nums").onclick = $("#chips").onclick = escolher;
  $("#lista").onclick = (e) => {
    const id = e.target.closest("[data-id]")?.dataset.id;
    if (!id) return;
    aba("detalhe"); aberto = id; mostrar(); parar = conversa($("#chat"), id, "lider");
  };
  $("#volta").onclick = () => aba("pedidos");
  document.querySelector("nav").onclick = (e) => e.target.dataset.aba && aba(e.target.dataset.aba);
  const fechar = () => { $("main").innerHTML = ""; $("#novo").hidden = $("#visao").hidden = false; };
  $("#novo").onclick = () => { $("#novo").hidden = $("#visao").hidden = true; formulario($("main"), u.departamento, true, fechar); };
  aba("inicio");
  const avisos = $("#avisos"), recado = (t) => (avisos.querySelector("p").textContent = t);
  if (window.Notification?.permission === "granted") avisos.hidden = true;
  $("#ativar").onclick = async () => {
    if (!window.Notification) return recado("Instale o app primeiro (no iPhone precisa estar na Tela de Início) e abra por ele.");
    if ((await Notification.requestPermission()) !== "granted") return recado("Os avisos estão bloqueados. Libere as notificações deste site nas configurações do celular.");
    recado("Ativando…");
    if (!(await registrarTokenNotificacao(u))) return recado("Não deu certo. Tente de novo.");
    escutarNotificacoes();
    recado("Pronto! Você vai receber os avisos. ✅");
  };
  let doAviso = new URLSearchParams(location.search).get("p");
  onSnapshot(query(collection(db, "pedidosDep"), where("dep", "==", u.departamento)), (snap) => { pedidos = recentes(snap); mostrar();
    if (doAviso && pedidos.some((p) => p.id === doAviso)) { aba("detalhe"); aberto = doAviso; doAviso = null; mostrar(); parar = conversa($("#chat"), aberto, "lider"); } }, () => ($("#lista").textContent = "Não foi possível carregar os pedidos."));
});
});
