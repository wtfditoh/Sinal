// Central da Mídia: a equipe vê os pedidos dos departamentos, responde, atualiza o andamento e gerencia departamentos e contas de líder.
import { exigirLogin } from "./auth.js";
import { chamarFuncao } from "./api.js";
import { uploadImagemSinal } from "./imgbb-upload.js";
import { prepararFoto } from "./foto-upload.js";
import { AUTH_DOMAIN_SUFFIX } from "./firebase-config.js";
import { db, doc, getDoc, setDoc, updateDoc, collection, query, where, onSnapshot, serverTimestamp, arrayUnion, conversa, zap, $, $$, esc, STATUS, icone, resumo, recentes, quando, toast, abrirSheet, corValida, TIPOS } from "./dep.js";

let deps = [], pedidos = [], lideres = [], pedidosEvento = [], aba = "pedidos", fDep = "", fSt = "abertos", aberta = null;
let pedidoDaNotificacao = new URLSearchParams(location.search).get("p");
let eventoDaNotificacao = new URLSearchParams(location.search).get("evento");
const GRUPOS = {
  abertos: (p) => p.status !== "concluido", novos: (p) => p.status === "aguardando",
  andamento: (p) => ["visualizado", "respondido", "producao"].includes(p.status), concluidos: (p) => p.status === "concluido", todos: () => true
};
const NOME = { abertos: "Em aberto", novos: "Novos", andamento: "Em andamento", concluidos: "Concluídos", todos: "Todos" };
const depDe = (id) => deps.find((d) => d.id === id) || { id, nome: id };
const linkDe = (id) => `${location.origin}/departamento/${id}`;
const logoLogin = (n) => n.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, ".");
const slugar = (t) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
const PRESETS = ["#5B3DF5", "#0E9F77", "#D6335A", "#C9760A", "#2B7BE4", "#7A3DB8", "#0F766E", "#B42318"];
const clarear = (hex) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) + (255 - parseInt(hex.slice(i, i + 2), 16)) * 0.28).toString(16).padStart(2, "0")).join("");
const avisar = (pedidoId, aviso) => chamarFuncao("notificar-lider", { pedidoId, aviso }).catch(() => {});

exigirLogin((u) => {
  if (u.papel !== "admin") return location.replace("/inicio.html");
  onSnapshot(collection(db, "departamentos"), (s) => { deps = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.nome || "").localeCompare(b.nome || "", "pt-BR")); desenhar(); }, () => toast("Não foi possível carregar os departamentos."));
  onSnapshot(collection(db, "pedidosDep"), (s) => {
    pedidos = recentes(s); desenhar(); aberta?.atualizar();
    if (pedidoDaNotificacao && pedidos.some((p) => p.id === pedidoDaNotificacao)) {
      const id = pedidoDaNotificacao; pedidoDaNotificacao = null; abrirPedido(id);
      history.replaceState(history.state, "", "/central-midia.html");
    }
  }, () => toast("Não foi possível carregar os pedidos."));
  onSnapshot(query(collection(db, "usuarios"), where("papel", "==", "lider")), (s) => { lideres = s.docs.map((d) => ({ id: d.id, ...d.data() })); if (aba === "deps") desenhar(); });
  onSnapshot(collection(db, "pedidosEventoDept"), (s) => { pedidosEvento = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a,b) => (b.criadoEm?.seconds || 0) - (a.criadoEm?.seconds || 0)); if (aba === "eventos") desenhar(); if (eventoDaNotificacao && pedidosEvento.some((x) => x.id === eventoDaNotificacao)) { const id = eventoDaNotificacao; eventoDaNotificacao = null; aba = "eventos"; desenhar(); abrirPedidoEvento(id); history.replaceState(history.state, "", "/central-midia.html"); } }, () => toast("Não foi possível carregar os pedidos de evento."));
});

// ---------- telas ----------
function desenhar() {
  const novos = pedidos.filter(GRUPOS.novos).length;
  $("#hero").innerHTML = `<div class="dp-top" style="padding-left:56px"><div class="dp-quem"><b class="brand-name">SINAL</b><small>Equipe de Mídia</small></div></div><h1>Central da Mídia</h1><p>${novos ? `${novos} ${novos === 1 ? "pedido novo esperando" : "pedidos novos esperando"} resposta` : "Tudo em dia por aqui 🎉"}</p>`;
  const abertos = pedidos.filter((p) => p.status !== "concluido").length;
  $("#corpo").innerHTML = `<div class="cm-overview"><div><b>${pedidos.filter(GRUPOS.novos).length}</b><small>Pedidos novos</small></div><div><b>${abertos}</b><small>Em aberto</small></div><div><b>${pedidosEvento.filter((x) => x.status === "novo").length}</b><small>Eventos solicitados</small></div><div><b>${deps.length}</b><small>Departamentos</small></div></div><div class="dp-seg" role="tablist"><button class="${aba === "pedidos" ? "on" : ""}" data-aba="pedidos">Pedidos</button><button class="${aba === "eventos" ? "on" : ""}" data-aba="eventos">Eventos ${pedidosEvento.filter((x) => x.status === "novo").length ? `(${pedidosEvento.filter((x) => x.status === "novo").length})` : ""}</button><button class="${aba === "deps" ? "on" : ""}" data-aba="deps">Departamentos</button></div>${aba === "pedidos" ? listaPedidos() : aba === "eventos" ? listaPedidosEvento() : listaDeps()}`;
}
function listaPedidos() {
  const base = pedidos.filter((p) => !fDep || p.dep === fDep), lista = base.filter(GRUPOS[fSt]);
  if (!deps.length && !pedidos.length) return `<div class="dp-vazio dp-card"><span>🏛️</span><b>Comece criando um departamento</b><p>Cada departamento ganha um link para pedir e uma conta de líder.</p><button class="dp-btn" data-acao="novo-dep">＋ Novo departamento</button></div>`;
  return `<div class="dp-nums"><button class="dp-num" data-st="novos"><b>${pedidos.filter(GRUPOS.novos).length}</b><span>Novos</span></button><button class="dp-num" data-st="andamento"><b>${pedidos.filter(GRUPOS.andamento).length}</b><span>Em andamento</span></button></div>
    <div class="dp-chips">${Object.keys(GRUPOS).map((k) => `<button class="${fSt === k ? "on" : ""}" data-st="${k}">${NOME[k]} (${base.filter(GRUPOS[k]).length})</button>`).join("")}</div>
    <label class="dp-campo" style="margin:0"><select id="selDep" aria-label="Departamento"><option value="">Todos os departamentos</option>${deps.map((d) => `<option value="${esc(d.id)}" ${fDep === d.id ? "selected" : ""}>${esc(d.nome)}</option>`).join("")}</select></label>
    ${lista.length ? `<div class="dp-lista">${lista.map(itemPedido).join("")}</div>` : `<div class="dp-vazio dp-card"><span>${pedidos.length ? "🔎" : "📭"}</span><b>${pedidos.length ? "Nada nessa lista" : "Nenhum pedido ainda"}</b><p>${pedidos.length ? "Mude o filtro para ver os outros pedidos." : "Compartilhe o link de um departamento para os pedidos começarem a chegar."}</p></div>`}`;
}
function itemPedido(p) {
  const d = depDe(p.dep);
  return `<button class="dp-item" data-p="${esc(p.id)}"><span class="dp-ico" style="--cor:${corValida(d.cor)}">${icone(p.tipo)}</span><span class="dp-item-txt"><b>${esc(p.titulo)}</b><small>${esc(d.nome)} · ${esc(p.tipo)} · ${quando(p.criadoEm)}</small><span class="dp-selo ${esc(p.status)}">${STATUS[p.status] || ""}</span></span>${p.status === "aguardando" ? `<i class="dp-novo" aria-label="Novo"></i>` : ""}</button>`;
}
function dataPedidoEvento(ts) {
  return ts?.toDate ? ts.toDate().toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" }) : "Data não informada";
}
function listaPedidosEvento() {
  if (!pedidosEvento.length) return `<div class="dp-vazio dp-card"><span>🎟️</span><b>Nenhuma solicitação de evento</b><p>Quando um líder pedir a criação de um evento, ela aparecerá aqui para a equipe avaliar.</p></div>`;
  const status = { novo: "Novo pedido", em_analise: "Em análise", criado: "Evento criado", recusado: "Não aprovado" };
  return `<section class="cm-event-requests"><div class="cm-event-intro"><span>ORGANIZAÇÃO DOS DEPARTAMENTOS</span><h2>Solicitações de eventos</h2><p>Os líderes enviam por aqui as informações iniciais. A equipe pode avaliar e seguir com a criação na área de Eventos.</p></div>${pedidosEvento.map((x) => `<button class="cm-event-request" data-evento-request="${esc(x.id)}"><span class="cm-event-icon">🎟️</span><span class="cm-event-copy"><b>${esc(x.titulo)}</b><small>${esc(depDe(x.dep).nome)} · ${dataPedidoEvento(x.data)}${x.hora ? ` · ${esc(x.hora)}` : ""}</small><em>${status[x.status] || "Recebido"}</em></span><span class="cm-event-arrow">›</span></button>`).join("")}</section>`;
}
function abrirPedidoEvento(id) {
  const x = pedidosEvento.find((p) => p.id === id); if (!x) return;
  const status = { novo: "Novo pedido", em_analise: "Em análise", criado: "Evento criado", recusado: "Não aprovado" };
  const s = abrirSheet({ titulo: "Solicitação de evento", html: `<div class="dp-card cm-event-detail"><span class="cm-event-label">${esc(depDe(x.dep).nome)}</span><h2>${esc(x.titulo)}</h2><p><b>Data:</b> ${dataPedidoEvento(x.data)}${x.hora ? ` · ${esc(x.hora)}` : ""}</p>${x.local ? `<p><b>Local:</b> ${esc(x.local)}</p>` : ""}${x.detalhes ? `<p class="cm-event-notes">${esc(x.detalhes)}</p>` : ""}<p><b>Solicitado por:</b> ${esc(x.autorNome || depDe(x.dep).lider || "Liderança")}</p><label class="dp-campo"><span>Status</span><select id="statusEvento">${Object.entries(status).map(([k,v]) => `<option value="${k}" ${x.status === k ? "selected" : ""}>${v}</option>`).join("")}</select></label><p class="dp-erro" id="erroEvento" hidden></p><button class="dp-btn" id="salvarStatusEvento">Salvar andamento</button><button type="button" class="dp-btn sec" id="copiarDadosEvento" style="margin-top:9px">Copiar dados para criação</button><a class="dp-btn sec" href="/eventos.html" style="margin-top:9px">Abrir aba Eventos para criar</a></div>` });
  $("#copiarDadosEvento", s.el).onclick = async () => {
    const texto = [`Evento: ${x.titulo}`, `Departamento: ${depDe(x.dep).nome}`, `Data: ${dataPedidoEvento(x.data)}`, `Horário: ${x.hora || "A definir"}`, `Local: ${x.local || "A definir"}`, `Detalhes: ${x.detalhes || "Não informado"}`].join("\n");
    try { await navigator.clipboard.writeText(texto); toast("Informações copiadas!"); } catch { window.prompt("Copie as informações do evento:", texto); }
  };
  $("#salvarStatusEvento", s.el).onclick = async (e) => {
    const b = e.currentTarget, erro = $("#erroEvento", s.el); b.disabled = true; b.textContent = "Salvando…"; erro.hidden = true;
    try { const novoStatus = $("#statusEvento", s.el).value; await updateDoc(doc(db, "pedidosEventoDept", id), { status: novoStatus, atualizadoEm: serverTimestamp() }); chamarFuncao("notificar-lider-evento", { pedidoId: id, status: novoStatus }).catch(() => {}); toast("Andamento atualizado!"); s.fechar(); }
    catch { erro.textContent = "Não foi possível atualizar a solicitação."; erro.hidden = false; b.disabled = false; b.textContent = "Salvar andamento"; }
  };
}

function listaDeps() {
  return `<button class="dp-btn" data-acao="novo-dep">＋ Novo departamento</button>
    ${deps.length ? `<div class="dp-lista">${deps.map((d) => {
      const lids = lideres.filter((l) => l.departamento === d.id), abertos = pedidos.filter((p) => p.dep === d.id && p.status !== "concluido").length;
      return `<div class="dp-card" style="--cor:${corValida(d.cor)}"><div class="dp-dep"><span class="dp-ico" style="width:54px;height:54px">${d.logo ? `<img src="${esc(d.logo)}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:15px">` : "👥"}</span><div class="dp-dep-txt"><b>${esc(d.nome)}</b><small>${d.ativo === false ? "⏸️ Desativado" : abertos ? `${abertos} em aberto` : "Sem pedidos em aberto"}</small></div></div>
        <p style="margin:12px 0 0;font-size:.85rem">${lids.length ? `🔑 Acesso: ${lids.map((l) => esc(l.nome)).join(", ")}` : "Nenhum líder com acesso ainda."}</p>
        <div class="dp-acoes"><button class="dp-btn sec peq" data-acao="conta" data-d="${esc(d.id)}">＋ Conta de líder</button><button class="dp-btn sec peq" data-acao="link" data-d="${esc(d.id)}">Copiar link</button><button class="dp-btn contorno peq" data-acao="editar" data-d="${esc(d.id)}">Editar</button></div></div>`;
    }).join("")}</div>` : `<div class="dp-vazio dp-card"><span>🏛️</span><b>Nenhum departamento ainda</b><p>Crie o primeiro para gerar o link de pedidos.</p></div>`}`;
}

// ---------- toques da tela principal ----------
$("#corpo").addEventListener("click", (e) => {
  const t = e.target.closest("[data-aba],[data-st],[data-p],[data-acao],[data-evento-request]"); if (!t) return;
  if (t.dataset.aba) { aba = t.dataset.aba; return desenhar(); }
  if (t.dataset.st) { fSt = t.dataset.st; aba = "pedidos"; return desenhar(); }
  if (t.dataset.p) return abrirPedido(t.dataset.p);
  if (t.dataset.eventoRequest) return abrirPedidoEvento(t.dataset.eventoRequest);
  const a = t.dataset.acao, d = t.dataset.d;
  if (a === "novo-dep") return abrirDep(null);
  if (a === "editar") return abrirDep(d);
  if (a === "conta") return abrirConta(d);
  if (a === "link") navigator.clipboard.writeText(linkDe(d)).then(() => toast("Link copiado!"), () => toast(linkDe(d)));
});
$("#corpo").addEventListener("change", (e) => { if (e.target.id === "selDep") { fDep = e.target.value; desenhar(); } });

// ---------- pedido: ver, responder, atualizar ----------
function mensagem(p, antes) {
  const d = depDe(p.dep), partes = [`Olá! Sobre o pedido "${p.titulo}" (${d.nome}):`, { respondido: "Temos uma resposta sobre o seu pedido. 💬", producao: "Seu pedido já está em produção. 🎨", concluido: "Seu pedido ficou pronto! ✅", visualizado: "Já vimos o seu pedido. 👀" }[p.status] || ""];
  if (p.resposta) partes.push(p.resposta); if (p.material) partes.push(`🎁 Material: ${p.material}`);
  return partes.filter(Boolean).join("\n");
}
function abrirPedido(id) {
  const p0 = pedidos.find((p) => p.id === id); if (!p0) return;
  let status = p0.status === "aguardando" ? "visualizado" : p0.status, parar = null;
  const s = abrirSheet({ titulo: p0.titulo, aoFechar: () => { parar?.(); aberta = null; }, html: `
    <div id="pdInfo" class="dp-card"></div>
    <form class="dp-card" id="pdForm"><h2>Andamento</h2>
      <div class="dp-status" style="margin-top:10px">${Object.entries(STATUS).map(([k, v]) => `<button type="button" data-s="${k}" class="${status === k ? "on" : ""}">${v}</button>`).join("")}</div>
      <label class="dp-campo" style="margin-top:14px"><span>Resposta para o líder</span><textarea name="resposta" maxlength="1000" placeholder="Ex.: Recebemos! Entregamos até sexta."></textarea></label>
      <label class="dp-campo"><span>Link do material pronto</span><input name="material" type="url" inputmode="url" placeholder="https://"><small>Cole o link da arte, ou envie a imagem abaixo.</small></label>
      <label class="dp-btn sec" style="margin-bottom:14px;cursor:pointer" id="rotArte">🖼️ Enviar imagem da arte<input id="arqArte" type="file" accept="image/*" hidden></label>
      <p class="dp-erro" id="pdErro" hidden></p>
      <button class="dp-btn" id="pdSalvar">Salvar e avisar o líder</button>
      <button type="button" class="dp-btn verde" id="pdZap" style="margin-top:10px">Avisar pelo WhatsApp</button></form>
    <div class="dp-card dp-chat" id="pdChat"></div>` });
  const f = $("#pdForm", s.el); f.resposta.value = p0.resposta || ""; f.material.value = p0.material || "";
  const atual = () => pedidos.find((p) => p.id === id);
  const info = () => { const p = atual(); if (!p) return; const d = depDe(p.dep); $("#pdInfo", s.el).innerHTML = `<div class="dp-dep" style="margin-bottom:6px"><span class="dp-ico" style="--cor:${corValida(d.cor)}">${icone(p.tipo)}</span><div class="dp-dep-txt"><b>${esc(d.nome)}</b><small>${quando(p.criadoEm)}${d.lider ? ` · Líder: ${esc(d.lider)}` : ""}</small></div><span class="dp-selo ${esc(p.status)}">${STATUS[p.status] || ""}</span></div>${resumo(p)}${p.feedbackLider ? `<div class="cm-leader-feedback"><b>Retorno da liderança: ${p.feedbackLider === "aprovado" ? "Material aprovado" : p.feedbackLider === "recebido" ? "Recebimento confirmado" : "Solicitou ajuste"}</b>${p.feedbackTexto ? `<p>${esc(p.feedbackTexto)}</p>` : ""}</div>` : ""}`; };
  aberta = { atualizar: info }; info();
  if (p0.status === "aguardando") { updateDoc(doc(db, "pedidosDep", id), { status: "visualizado", historico: arrayUnion({ s: "visualizado", em: Date.now() }), atualizadoEm: serverTimestamp() }).then(() => avisar(id, "visualizado")).catch(() => {}); }
  parar = conversa($("#pdChat", s.el), id, "midia", () => avisar(id, "mensagem"));
  $$("[data-s]", s.el).forEach((b) => (b.onclick = () => { status = b.dataset.s; $$("[data-s]", s.el).forEach((x) => x.classList.toggle("on", x === b)); }));
  $("#arqArte", s.el).onchange = async (e) => {
    const a = e.target.files[0]; e.target.value = ""; if (!a) return; const r = $("#rotArte", s.el);
    r.firstChild.textContent = "⏳ Enviando imagem…";
    try { const prep = await prepararFoto(a); const up = await uploadImagemSinal(prep.arquivo); f.material.value = up.data.url; toast("Imagem enviada! Toque em Salvar para avisar o líder."); }
    catch (x) { $("#pdErro", s.el).textContent = x.message || "Não foi possível enviar a imagem."; $("#pdErro", s.el).hidden = false; }
    r.firstChild.textContent = "🖼️ Enviar imagem da arte";
  };
  $("#pdZap", s.el).onclick = () => { const p = atual(); zap(mensagem({ ...p, status, resposta: f.resposta.value.trim(), material: f.material.value.trim() }), depDe(p.dep).whatsapp); };
  f.onsubmit = async (e) => {
    e.preventDefault(); const p = atual(), b = $("#pdSalvar", s.el), erro = $("#pdErro", s.el); erro.hidden = true;
    const material = f.material.value.trim(); if (material && !/^https?:\/\//i.test(material)) { erro.textContent = "O link do material precisa começar com http:// ou https://"; erro.hidden = false; return; }
    const dados = { status, resposta: f.resposta.value.trim().slice(0, 1000), material: material.slice(0, 500) };
    const aviso = dados.material && dados.material !== (p.material || "") ? "material" : p.status !== status && ["visualizado", "producao", "concluido", "respondido"].includes(status) ? status : dados.resposta !== (p.resposta || "") ? "respondido" : null;
    if (p.status !== status) dados.historico = arrayUnion({ s: status, em: Date.now() });
    b.disabled = true; b.textContent = "Salvando…";
    try { await updateDoc(doc(db, "pedidosDep", id), { ...dados, atualizadoEm: serverTimestamp() }); if (aviso) avisar(id, aviso); toast(aviso ? "Salvo! O líder foi avisado." : "Salvo."); }
    catch { erro.textContent = "Não foi possível salvar. Confira a internet."; erro.hidden = false; }
    b.disabled = false; b.textContent = "Salvar e avisar o líder";
  };
}

// ---------- departamento: criar e editar ----------
function abrirDep(id) {
  const d = id ? depDe(id) : {}, novo = !id; let cor = corValida(d.cor), logo = d.logo || "";
  const s = abrirSheet({ titulo: novo ? "Novo departamento" : "Editar departamento", html: `<form id="fDep" class="dp-card">
    <label class="dp-campo"><span>Nome do departamento</span><input name="nome" required maxlength="60" placeholder="Ex.: Jovens" value="${esc(d.nome || "")}"></label>
    <label class="dp-campo"><span>Endereço do link</span><input name="slug" required pattern="[a-z0-9\\-]{2,40}" maxlength="40" value="${esc(d.id || "")}" ${novo ? "" : "readonly"}><small>${novo ? "Só letras minúsculas, números e hífen. Não dá para mudar depois." : "O link não pode ser mudado."}</small></label>
    <div class="dp-dois"><label class="dp-campo"><span>Líder</span><input name="lider" maxlength="60" value="${esc(d.lider || "")}"></label><label class="dp-campo"><span>Vice</span><input name="vice" maxlength="60" value="${esc(d.vice || "")}"></label></div>
    <label class="dp-campo"><span>WhatsApp do líder</span><input name="whatsapp" inputmode="tel" placeholder="(84) 90000-0000" value="${esc(d.whatsapp || "")}"></label>
    <div class="dp-campo"><span>Logo</span><div class="dp-dep"><span class="dp-ico" id="logoPrev" style="width:64px;height:64px;overflow:hidden">${logo ? `<img src="${esc(logo)}" alt="" style="width:100%;height:100%;object-fit:cover">` : "👥"}</span><label class="dp-btn sec peq" style="cursor:pointer">Escolher imagem<input id="arqLogo" type="file" accept="image/*" hidden></label></div></div>
    <div class="dp-campo"><span>Cor do departamento</span><div class="dp-cores" id="cores">${PRESETS.map((c) => `<button type="button" data-c="${c}" style="background:${c}" class="${c.toLowerCase() === cor.toLowerCase() ? "on" : ""}" aria-label="Cor ${c}"></button>`).join("")}</div></div>
    <label class="dp-switch" style="margin-bottom:14px"><span>Recebendo pedidos</span><input type="checkbox" name="ativo" ${d.ativo === false ? "" : "checked"}></label>
    <p class="dp-erro" id="erroDep" hidden></p><button class="dp-btn" id="salvarDep">Salvar departamento</button></form>` });
  const f = $("#fDep", s.el);
  if (novo) f.nome.oninput = () => { if (!f.slug.dataset.mexeu) f.slug.value = slugar(f.nome.value); }, (f.slug.oninput = () => { f.slug.dataset.mexeu = "1"; });
  $("#cores", s.el).onclick = (e) => { const b = e.target.closest("[data-c]"); if (!b) return; cor = b.dataset.c; $$("#cores button", s.el).forEach((x) => x.classList.toggle("on", x === b)); };
  $("#arqLogo", s.el).onchange = async (e) => {
    const a = e.target.files[0]; e.target.value = ""; if (!a) return; $("#logoPrev", s.el).textContent = "⏳";
    try { const prep = await prepararFoto(a); logo = (await uploadImagemSinal(prep.arquivo)).data.url; $("#logoPrev", s.el).innerHTML = `<img src="${esc(logo)}" alt="" style="width:100%;height:100%;object-fit:cover">`; }
    catch { $("#logoPrev", s.el).textContent = "👥"; toast("Não foi possível enviar a logo."); }
  };
  f.onsubmit = async (e) => {
    e.preventDefault(); const erro = $("#erroDep", s.el), b = $("#salvarDep", s.el); erro.hidden = true;
    const slug = f.slug.value.trim().toLowerCase(), nome = f.nome.value.trim();
    if (!/^[a-z0-9-]{2,40}$/.test(slug)) { erro.textContent = "O endereço do link precisa ter de 2 a 40 letras minúsculas, números ou hífen."; erro.hidden = false; return; }
    b.disabled = true; b.textContent = "Salvando…";
    try {
      if (novo && (await getDoc(doc(db, "departamentos", slug))).exists()) throw new Error("Já existe um departamento com esse endereço. Escolha outro.");
      await setDoc(doc(db, "departamentos", slug), { nome, lider: f.lider.value.trim(), vice: f.vice.value.trim(), whatsapp: f.whatsapp.value.trim(), logo, cor, cor2: clarear(cor), ativo: f.ativo.checked, atualizadoEm: serverTimestamp() }, { merge: true });
      toast("Departamento salvo!"); s.fechar();
      if (novo) abrirConta(slug);
    } catch (x) { erro.textContent = x.message || "Não foi possível salvar."; erro.hidden = false; b.disabled = false; b.textContent = "Salvar departamento"; }
  };
}

// ---------- conta de líder ----------
const senhaFacil = () => { const a = "abcdefghjkmnpqrstuvwxyz23456789", v = crypto.getRandomValues(new Uint32Array(8)); return [...v].map((n) => a[n % a.length]).join(""); };
function abrirConta(depId) {
  const d = depDe(depId);
  const s = abrirSheet({ titulo: `Conta de líder · ${d.nome}`, html: `<form id="fConta" class="dp-card">
    <label class="dp-campo"><span>Nome da pessoa</span><input name="nome" required maxlength="60" placeholder="Ex.: Ana Souza" autocomplete="off"><small id="loginPrev">Ela vai entrar com o nome de acesso aqui.</small></label>
    <label class="dp-campo"><span>Senha</span><div class="dp-senha"><input name="senha" required minlength="6" maxlength="40" value="${senhaFacil()}" autocomplete="off"><button type="button" id="gerar">Gerar</button></div><small>Mínimo 6 letras ou números. Anote para enviar.</small></label>
    <p class="dp-erro" id="erroConta" hidden></p><button class="dp-btn" id="criarConta">Criar conta</button></form><div id="contaOk"></div>` });
  const f = $("#fConta", s.el);
  f.nome.oninput = () => { $("#loginPrev", s.el).innerHTML = f.nome.value.trim() ? `Nome de acesso: <b>${esc(logoLogin(f.nome.value))}</b>` : "Ela vai entrar com o nome de acesso aqui."; };
  $("#gerar", s.el).onclick = () => { f.senha.value = senhaFacil(); };
  f.onsubmit = async (e) => {
    e.preventDefault(); const b = $("#criarConta", s.el), erro = $("#erroConta", s.el); erro.hidden = true; b.disabled = true; b.textContent = "Criando…";
    const nome = f.nome.value.trim(), senha = f.senha.value;
    try {
      const r = await chamarFuncao("criar-usuario", { nome, senha, papel: "lider", departamento: depId }), dados = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(dados.erro || "Não foi possível criar a conta.");
      const acesso = logoLogin(nome), texto = `Olá, ${nome.split(" ")[0]}! Seu acesso ao app *SINAL Líder* (${d.nome}) está pronto 🎉\n\n1) Abra no Chrome ou Safari: ${location.origin}/lider.html\n2) Entre com:\n   Nome: ${acesso}\n   Senha: ${senha}\n3) Toque em *Baixar o app* para ter o ícone no celular.`;
      f.hidden = true;
      $("#contaOk", s.el).innerHTML = `<div class="dp-card"><div class="dp-ok">Conta criada!</div><dl class="dp-dl"><div><dt>Nome de acesso</dt><dd><b>${esc(acesso)}</b></dd></div><div><dt>Senha</dt><dd><b>${esc(senha)}</b></dd></div></dl><div class="dp-acoes"><button class="dp-btn verde" id="zapConta">Enviar no WhatsApp</button><button class="dp-btn sec" id="copiarConta">Copiar mensagem</button></div></div>`;
      $("#zapConta", s.el).onclick = () => zap(texto, d.whatsapp);
      $("#copiarConta", s.el).onclick = () => navigator.clipboard.writeText(texto).then(() => toast("Mensagem copiada!"), () => toast("Não foi possível copiar."));
    } catch (x) { erro.textContent = x.message; erro.hidden = false; b.disabled = false; b.textContent = "Criar conta"; }
  };
}
