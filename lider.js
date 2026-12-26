import { exigirLogin } from "./auth.js";
import { registrarTokenNotificacao, escutarNotificacoes } from "./notificacoes.js";
import { auth, AUTH_DOMAIN_SUFFIX } from "./firebase-config.js";
import { signInWithEmailAndPassword, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { db, doc, getDoc, collection, query, where, onSnapshot, $, esc, formulario, resumo, recentes, STATUS, conversa, zap, updateDoc, arrayRemove } from "./dep.js";

let convite;
if (matchMedia("(display-mode: standalone)").matches || navigator.standalone) $("#instalar").hidden = true;
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); convite = e; });

$("#instalar").onclick = (e) => {
  e.preventDefault();
  $("#ajuda").hidden = false;
  if (convite) { convite.prompt(); convite = null; return; }
  $("#ajuda").textContent = /iPhone|iPad/.test(navigator.userAgent)
    ? "No iPhone, abra esta página no Safari, toque em Compartilhar e depois em ‘Adicionar à Tela de Início’."
    : "Toque nos três pontinhos do navegador e depois em ‘Instalar app’ ou ‘Adicionar à tela inicial’.";
};

$("#letra").onclick = () => document.documentElement.classList.toggle("grande");
$("#sair").onclick = async () => {
  if (window.Notification?.permission === "granted" && auth.currentUser) {
    const t = await registrarTokenNotificacao(auth.currentUser).catch(() => null);
    if (t) await updateDoc(doc(db, "usuarios", auth.currentUser.uid), { pushTokens: arrayRemove(t), push: null }).catch(() => {});
  }
  await signOut(auth);
  location.reload();
};

$("#entrar").onsubmit = async (e) => {
  e.preventDefault();
  const f = e.target;
  const nome = f.elements.nome.value.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, ".");
  const alerta = f.querySelector('[role="alert"]');
  alerta.textContent = "";
  const botao = f.querySelector('button[type="submit"]');
  botao.disabled = true;
  botao.textContent = "Entrando…";
  try { await signInWithEmailAndPassword(auth, nome + AUTH_DOMAIN_SUFFIX, f.elements.senha.value); }
  catch { alerta.textContent = "Nome ou senha não conferem. Tente de novo."; }
  finally { botao.disabled = false; botao.textContent = "Entrar no SINAL"; }
};

navigator.serviceWorker?.register("/sw.js");
let iniciado = false;
onAuthStateChanged(auth, (user) => {
  $("#entrar").hidden = !!user;
  $("#painel").hidden = !user;
  if (!user || iniciado) return;
  iniciado = true;

  exigirLogin(async (u) => {
    if (u.papel !== "lider") {
      $("#painel").innerHTML = `<div class="leader-login"><h2>Esta área é exclusiva da liderança</h2><p>Você está conectado com uma conta da equipe. Saia e entre com o acesso do líder do departamento.</p><button class="btn btn-primary" id="trocarConta" type="button">Sair e trocar de conta</button></div>`;
      $("#trocarConta").onclick = async () => { await signOut(auth); location.reload(); };
      return;
    }

    $("#saudacao").textContent = "A paz do Senhor, " + String(u.nome || "").split(" ")[0];
    $("#avatar").textContent = String(u.nome || "S")[0].toUpperCase();

    let d;
    try { d = (await getDoc(doc(db, "departamentos", u.departamento))).data(); }
    catch { $("#nome").textContent = "Não foi possível carregar o departamento"; $("#ajuda").hidden = false; $("#ajuda").textContent = "Confira sua conexão e tente atualizar a página."; return; }
    if (!d?.ativo) { $("#nome").textContent = "Departamento indisponível"; return; }

    $("#nome").textContent = d.nome;
    document.documentElement.style.setProperty("--cor", d.cor || "#5B3DF5");
    document.documentElement.style.setProperty("--cor2", d.cor2 || d.cor || "#7C5CFF");
    if (d.logo) $("#avatar").innerHTML = `<img src="${esc(d.logo)}" alt="">`;
    $("#dados").innerHTML = `<div class="leader-department-heading">${d.logo ? `<img src="${esc(d.logo)}" alt="">` : `<span>${esc((d.nome || "D").slice(0, 1).toUpperCase())}</span>`}<div><b>${esc(d.nome)}</b><small>Departamento no SINAL</small></div></div><div class="leader-department-meta"><p><b>Líder</b><span>${esc(d.lider) || "—"}</span></p><p><b>Vice-líder</b><span>${esc(d.vice) || "—"}</span></p><p><b>Contato</b><span>${esc(d.whatsapp) || "—"}</span></p></div>`;
    $("#compartilhar").onclick = () => zap(`Faça seu pedido à Mídia (${d.nome}): ${location.origin}/departamento/${u.departamento}`, d.whatsapp || "");

    const GRUPOS = {
      todos: ["Todos"],
      espera: ["Aguardando", "aguardando", "visualizado"],
      producao: ["Em produção", "producao"],
      respondido: ["Respondidos", "respondido"],
      concluido: ["Concluídos", "concluido"]
    };
    let pedidos = [], filtro = "todos", aberto = null, parar;

    const aba = (n) => {
      for (const id of ["inicio", "pedidos", "detalhe", "depto"]) $("#" + id).hidden = id !== n;
      document.querySelectorAll(".leader-bottom-nav [data-aba]").forEach((b) => b.classList.toggle("on", b.dataset.aba === n));
      if (n !== "detalhe") { aberto = null; parar?.(); parar = null; }
      scrollTo(0, 0);
    };
    const lista = (g) => pedidos.filter((p) => g === "todos" || GRUPOS[g]?.includes(p.status));

    function mostrar() {
      const totais = [
        ["espera", "Aguardando", pedidos.filter((p) => ["aguardando", "visualizado"].includes(p.status)).length],
        ["producao", "Em produção", pedidos.filter((p) => p.status === "producao").length],
        ["respondido", "Respondidos", pedidos.filter((p) => p.status === "respondido").length],
        ["concluido", "Concluídos", pedidos.filter((p) => p.status === "concluido").length]
      ];
      $("#nums").innerHTML = totais.map(([g, n, qtd]) => `<button class="dp-num" type="button" data-g="${g}"><b>${qtd}</b><span>${n}</span></button>`).join("");
      $("#chips").innerHTML = Object.entries(GRUPOS).map(([g, [n]]) => `<button type="button" class="${g === filtro ? "on" : ""}" data-g="${g}">${n}</button>`).join("");
      $("#lista").innerHTML = lista(filtro).map((p) => `<button class="dp-item" type="button" data-id="${esc(p.id)}"><span class="dp-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3h7l5 5v13H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M14 3v6h5M9 14h6M9 17h6"/></svg></span><span class="dp-item-txt"><b>${esc(p.titulo || "Solicitação sem título")}</b><small>${esc(p.tipo || "Pedido à Mídia")}${p.data ? ` · ${esc(p.data.split("-").reverse().join("/"))}` : ""}</small><small>${p.material ? "Material disponível · " : ""}${esc(STATUS[p.status] || "Em análise")}</small></span><span class="dp-selo ${esc(p.status || "aguardando")}">${esc(STATUS[p.status] || "Aguardando")}</span></button>`).join("") || `<div class="dp-vazio"><span>＋</span><b>Nenhuma solicitação por aqui</b><p>Quando você enviar um pedido à Mídia, ele aparecerá nesta lista.</p><button class="btn btn-primary" type="button" data-novo-pedido>Fazer uma solicitação</button></div>`;

      const destaque = pedidos.find((x) => x.status !== "concluido") || pedidos[0];
      $("#destaque").dataset.id = destaque?.id || "";
      $("#destaque").setAttribute("aria-label", destaque ? `Acompanhar ${destaque.titulo}` : "Criar primeira solicitação");
      $("#destaque").innerHTML = destaque
        ? `<span class="proximo-culto-label">${esc(STATUS[destaque.status] || "Solicitação")}</span><div class="proximo-culto-nome">${esc(destaque.titulo || "Solicitação")}</div><div class="proximo-culto-sub">${esc(destaque.tipo || "Pedido à Mídia")} · toque para acompanhar</div><progress max="4" value="${{ aguardando: 1, visualizado: 2, respondido: 2, producao: 3, concluido: 4 }[destaque.status] || 1}"></progress>`
        : `<span class="proximo-culto-label">Comece por aqui</span><div class="proximo-culto-nome">Vamos organizar suas próximas programações?</div><div class="proximo-culto-sub">Faça seu primeiro pedido e acompanhe tudo diretamente pelo SINAL.</div>`;

      const recentesHtml = pedidos.slice(0, 3).map((p) => `<button class="leader-recent-item" type="button" data-id="${esc(p.id)}"><span class="leader-recent-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3h7l5 5v13H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M14 3v6h5M9 14h6M9 17h6"/></svg></span><span class="leader-recent-text"><b>${esc(p.titulo || "Solicitação")}</b><small>${esc(p.tipo || "Pedido à Mídia")}</small></span><span class="leader-recent-status">${esc(STATUS[p.status] || "Aguardando")}</span><svg class="leader-chevron" viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg></button>`).join("");
      const recentesBox = $("#leaderRecentes");
      $("#leaderRecentList")?.remove();
      recentesBox.insertAdjacentHTML("beforeend", recentesHtml
        ? `<div id="leaderRecentList" class="leader-recent-list">${recentesHtml}</div>`
        : `<div id="leaderRecentList" class="leader-recent-empty"><b>Seu histórico começa aqui.</b><span>Assim que enviar uma solicitação, você poderá acompanhar as atualizações nesta área.</span></div>`);

      const p = pedidos.find((x) => x.id === aberto);
      if (!p) return;
      const material = /^https?:\/\//.test(p.material || "") ? p.material : "";
      const criado = p.criadoEm?.toDate ? p.criadoEm.toDate().toLocaleString("pt-BR") : "agora";
      $("#info").innerHTML = `<section class="dp-card"><span class="dp-selo ${esc(p.status || "aguardando")}">${esc(STATUS[p.status] || "Aguardando")}</span><h2 class="leader-detail-title">${esc(p.titulo || "Solicitação")}</h2><p class="leader-detail-type">${esc(p.tipo || "Pedido à Mídia")}</p>${resumo(p)}${p.resposta ? `<div class="leader-answer"><b>Resposta da equipe de Mídia</b><p>${esc(p.resposta)}</p></div>` : ""}${material ? `<a class="btn btn-primary leader-material-link" href="${esc(material)}" target="_blank" rel="noopener">Abrir material pronto</a><button class="btn leader-secondary-action" id="enviar" type="button">Compartilhar no WhatsApp</button>` : ""}</section><section class="dp-card leader-history"><h3>Histórico da solicitação</h3><p>Enviado em ${esc(criado)}</p>${(p.historico || []).map((h) => `<p>${esc(STATUS[h.s] || h.s)} · ${new Date(h.em).toLocaleString("pt-BR")}</p>`).join("")}</section>`;
      if (material) $("#enviar").onclick = () => zap(`${p.titulo}: ${material}`);
    }

    const abrirPedido = (id) => {
      if (!id) return;
      aba("detalhe"); aberto = id; mostrar();
      parar = conversa($("#chat"), id, "lider");
    };
    const fecharFormulario = () => {
      const host = $("#pedidoHost"); if (host) host.innerHTML = "";
      $("#destaque").hidden = false;
      $("#visao").hidden = false;
    };
    const abrirNovo = () => {
      aba("inicio");
      $("#destaque").hidden = true;
      $("#visao").hidden = true;
      formulario(u.departamento, true, fecharFormulario);
    };

    const escolher = (e) => {
      const g = e.target.closest("[data-g]")?.dataset.g;
      if (!g) return;
      filtro = g; mostrar(); aba("pedidos");
    };
    $("#nums").onclick = $("#chips").onclick = escolher;
    $("#lista").onclick = (e) => {
      if (e.target.closest("[data-novo-pedido]")) return abrirNovo();
      abrirPedido(e.target.closest("[data-id]")?.dataset.id);
    };
    $("#leaderRecentes").onclick = (e) => abrirPedido(e.target.closest("[data-id]")?.dataset.id);
    $("#destaque").onclick = () => $("#destaque").dataset.id ? abrirPedido($("#destaque").dataset.id) : abrirNovo();
    $("#destaque").onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); $("#destaque").click(); } };
    $("#novo").onclick = abrirNovo;
    $("#novoLista").onclick = abrirNovo;
    $("#verlista").onclick = $("#verlista2").onclick = () => aba("pedidos");
    $("#verdep").onclick = () => aba("depto");
    $("#volta").onclick = () => aba("pedidos");
    $(".leader-bottom-nav").onclick = (e) => {
      const n = e.target.closest("[data-aba]")?.dataset.aba;
      if (n) aba(n);
    };

    aba("inicio");
    const avisos = $("#avisos");
    const recado = (t) => { const el = avisos.querySelector(".leader-notification-status"); if (el) el.textContent = t; };
    if (window.Notification?.permission === "granted") avisos.hidden = true;
    $("#ativar").onclick = async () => {
      if (!window.Notification) return recado("Instale o app primeiro e abra pelo ícone do SINAL.");
      if ((await Notification.requestPermission()) !== "granted") return recado("Os avisos estão bloqueados nas configurações do navegador.");
      recado("Ativando…");
      if (!(await registrarTokenNotificacao(u))) return recado("Não deu certo. Tente de novo.");
      escutarNotificacoes();
      recado("Pronto! Você vai receber os avisos.");
    };

    let doAviso = new URLSearchParams(location.search).get("p");
    onSnapshot(query(collection(db, "pedidosDep"), where("dep", "==", u.departamento)), (snap) => {
      pedidos = recentes(snap); mostrar();
      if (doAviso && pedidos.some((p) => p.id === doAviso)) {
        const id = doAviso; doAviso = null; abrirPedido(id);
      }
    }, () => { $("#lista").textContent = "Não foi possível carregar os pedidos."; });
  });
});
