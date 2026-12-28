// Central da Mídia: a equipe vê os pedidos dos departamentos, responde, atualiza o andamento e gerencia departamentos e contas de líder.
import { calendario, mudarMes } from "./calendario.js";
import { exigirLogin } from "./auth.js";
import { chamarFuncao } from "./api.js";
import { uploadImagemSinal } from "./imgbb-upload.js";
import { prepararFoto } from "./foto-upload.js";
import { AUTH_DOMAIN_SUFFIX } from "./firebase-config.js";
import { db, doc, getDoc, setDoc, updateDoc, collection, query, where, onSnapshot, serverTimestamp, arrayUnion, conversa, zap, $, $$, esc, STATUS, icone, resumo, recentes, quando, toast, abrirSheet, logoDep, corValida, TIPOS, deleteDoc, Timestamp } from "./dep.js";

let prazoDias = 7, deps = [], pedidos = [], lideres = [], pedidosEvento = [], programacoesDept = [], comunicadosDept = [], aba = "pedidos", fDep = "", fSt = "abertos", buscaPedidos = "", limitePedidos = 20, limiteEventos = 12, fEventoSt = "ativos", aberta = null;
let pedidoDaNotificacao = new URLSearchParams(location.search).get("p");
let eventoDaNotificacao = new URLSearchParams(location.search).get("evento");
const GRUPOS = {
  abertos: (p) => !p.arquivado && !p.cancelado && (p.status !== "concluido" || p.feedbackLider === "ajuste"), ajustes: (p) => !p.arquivado && p.feedbackLider === "ajuste", novos: (p) => !p.arquivado && !p.cancelado && p.status === "aguardando",
  andamento: (p) => !p.arquivado && !p.cancelado && ["visualizado", "respondido", "producao"].includes(p.status), concluidos: (p) => !p.arquivado && !p.cancelado && p.status === "concluido", arquivados: (p) => p.arquivado === true, todos: () => true
};
const NOME = { abertos: "Em aberto", ajustes: "Pedem ajuste", novos: "Novos", andamento: "Em andamento", concluidos: "Concluídos", arquivados: "Arquivados", todos: "Todos" };
const depDe = (id) => deps.find((d) => d.id === id) || { id, nome: id };
const linkDe = (id) => `${location.origin}/departamento/${id}`;
const logoLogin = (n) => n.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, ".");
const slugar = (t) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
const PRESETS = ["#5B3DF5", "#0E9F77", "#D6335A", "#C9760A", "#2B7BE4", "#7A3DB8", "#0F766E", "#B42318"];
const clarear = (hex) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) + (255 - parseInt(hex.slice(i, i + 2), 16)) * 0.28).toString(16).padStart(2, "0")).join("");
const avisar = (pedidoId, aviso) => chamarFuncao("notificar-lider", { pedidoId, aviso }).catch(() => {});
const arquivandoAutomaticamente = new Set();
function arquivarConcluidosAntigos(lista) {
  const limite = Date.now() - 30 * 86400000;
  for (const p of lista) {
    const quandoConcluiu = p.concluidoEm?.toDate?.().getTime?.();
    if (p.status === "concluido" && !p.arquivado && quandoConcluiu && quandoConcluiu < limite && !arquivandoAutomaticamente.has(p.id)) {
      arquivandoAutomaticamente.add(p.id);
      updateDoc(doc(db, "pedidosDep", p.id), { arquivado: true, arquivadoEm: serverTimestamp(), atualizadoEm: serverTimestamp() })
        .catch(() => arquivandoAutomaticamente.delete(p.id));
    }
  }
}

exigirLogin((u) => {
  if (u.papel !== "admin") return location.replace("/inicio.html");
  const abaInicial = new URLSearchParams(location.search).get("aba");
  if (["pedidos", "eventos", "rotina", "cal", "deps"].includes(abaInicial)) aba = abaInicial;
  onSnapshot(doc(db, "configuracoes", "departamentos"), (s) => { prazoDias = s.data()?.prazoDias ?? 7; if (aba === "deps") desenhar(); });
  onSnapshot(collection(db, "departamentos"), (s) => { deps = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.nome || "").localeCompare(b.nome || "", "pt-BR")); desenhar(); }, () => toast("Não foi possível carregar os departamentos."));
  onSnapshot(collection(db, "pedidosDep"), (s) => {
    pedidos = recentes(s); arquivarConcluidosAntigos(pedidos); desenhar(); aberta?.atualizar();
    if (pedidoDaNotificacao && pedidos.some((p) => p.id === pedidoDaNotificacao)) {
      const id = pedidoDaNotificacao; pedidoDaNotificacao = null; abrirPedido(id);
      history.replaceState(history.state, "", "/central-midia.html");
    }
  }, () => toast("Não foi possível carregar os pedidos."));
  onSnapshot(query(collection(db, "usuarios"), where("papel", "==", "lider")), (s) => { lideres = s.docs.map((d) => ({ id: d.id, ...d.data() })); if (aba === "deps") desenhar(); });
  onSnapshot(collection(db, "pedidosEventoDept"), (s) => { pedidosEvento = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a,b) => (b.criadoEm?.seconds || 0) - (a.criadoEm?.seconds || 0)); desenhar(); if (eventoDaNotificacao && pedidosEvento.some((x) => x.id === eventoDaNotificacao)) { const id = eventoDaNotificacao; eventoDaNotificacao = null; aba = "eventos"; desenhar(); abrirPedidoEvento(id); history.replaceState(history.state, "", "/central-midia.html"); } }, () => toast("Não foi possível carregar os pedidos de evento."));
  onSnapshot(collection(db, "programacoesDept"), (s) => { programacoesDept = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a,b) => (a.data?.seconds || 0) - (b.data?.seconds || 0)); desenhar(); }, () => toast("Não foi possível carregar as programações dos departamentos."));
  onSnapshot(collection(db, "comunicadosDept"), (s) => { comunicadosDept = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a,b) => (b.criadoEm?.seconds || 0) - (a.criadoEm?.seconds || 0)); if (aba === "rotina") desenhar(); }, () => toast("Não foi possível carregar os comunicados dos departamentos."));
});

// ---------- telas ----------
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
function desenhar() {
  const novos = pedidos.filter(GRUPOS.novos).length, ajustes = pedidos.filter(GRUPOS.ajustes).length;
  const eventosNovos = pedidosEvento.filter((x) => x.status === "novo").length;
  const esperando = [novos && plural(novos, "pedido novo", "pedidos novos"), ajustes && plural(ajustes, "ajuste pedido", "ajustes pedidos"), eventosNovos && plural(eventosNovos, "evento solicitado", "eventos solicitados")].filter(Boolean);
  $("#cmSub").textContent = esperando.length ? `Esperando você: ${esperando.join(", ")}.` : "Tudo em dia com os departamentos.";
  const tab = (id, nome, n) => `<button role="tab" aria-selected="${aba === id}" class="${aba === id ? "on" : ""}" data-aba="${id}">${nome}${n ? ` <i>${n}</i>` : ""}</button>`;
  $("#corpo").innerHTML = `<div class="dp-seg cm-tabs" role="tablist">${tab("pedidos", "Pedidos", novos + ajustes)}${tab("eventos", "Eventos", eventosNovos)}${tab("rotina", "Rotina")}${tab("cal", "Calendário")}${tab("deps", "Departamentos")}</div>
    ${aba === "pedidos" ? listaPedidos() : aba === "eventos" ? listaPedidosEvento() : aba === "rotina" ? listaRotina() : aba === "cal" ? calendario(deps, programacoesDept, () => aba === "cal" && desenhar()) : listaDeps()}`;
}

function listaPedidos() {
  const base = pedidos.filter((p) => !fDep || p.dep === fDep).filter((p) => !buscaPedidos || `${p.titulo} ${p.tipo} ${depDe(p.dep).nome}`.toLowerCase().includes(buscaPedidos.toLowerCase()));
  const lista = base.filter(GRUPOS[fSt]);
  const filtros = `<div class="cm-filtros">${["abertos", "novos", "andamento", "ajustes", "concluidos", "arquivados"].map((k) => `<button type="button" class="${fSt === k ? "on" : ""}" data-st="${k}"><b>${base.filter(GRUPOS[k]).length}</b><span>${NOME[k]}</span></button>`).join("")}</div>`;
  const grupos = fSt === "todos" || fSt === "abertos" ? [["Pedem ajuste", GRUPOS.ajustes], ["Novos", GRUPOS.novos], ["Em andamento", GRUPOS.andamento], ["Concluídos", GRUPOS.concluidos]] : [[NOME[fSt] || "Pedidos", GRUPOS[fSt]]];
  const resto = [...lista].sort((a, b) => (b.criadoEm?.seconds || 0) - (a.criadoEm?.seconds || 0));
  let mostrados = 0;
  const blocos = grupos.map(([nome, teste]) => { const g = resto.filter(teste).slice(0, Math.max(0, limitePedidos - mostrados)); g.forEach((p) => { resto.splice(resto.indexOf(p), 1); mostrados++; }); return g.length ? `<h3 class="cm-grupo">${nome} <i>${g.length}</i></h3><div class="cm-grade">${g.map(itemPedido).join("")}</div>` : ""; }).join("");
  return `${filtros}<div class="cm-search-row"><label class="dp-campo"><span>Buscar pedido</span><input id="buscaPedidos" type="search" placeholder="Título, tipo ou departamento" value="${esc(buscaPedidos)}"></label><label class="dp-campo"><span>Departamento</span><select id="selDep"><option value="">Todos os departamentos</option>${deps.map((d) => `<option value="${esc(d.id)}" ${fDep === d.id ? "selected" : ""}>${esc(d.nome)}</option>`).join("")}</select></label></div>
    ${blocos || `<div class="dp-vazio dp-card"><b>${pedidos.length ? "Nada nessa lista" : "Nenhum pedido ainda"}</b><p>${pedidos.length ? "Experimente outro filtro ou busca." : "Compartilhe o link de um departamento para os pedidos começarem a chegar."}</p></div>`}${lista.length > limitePedidos ? `<button type="button" class="dp-btn sec" data-mais-pedidos>Carregar mais ${Math.min(20,lista.length-limitePedidos)} pedidos</button>` : ""}`;
}
function itemPedido(p) {
  const d = depDe(p.dep), dias = p.data ? Math.round((new Date(`${p.data}T00:00`) - new Date().setHours(0, 0, 0, 0)) / 86400000) : null;
  const prazo = dias === null ? "Sem data" : `${p.data.split("-").reverse().slice(0, 2).join("/")}${p.status === "concluido" ? "" : dias < 0 ? " · já passou" : dias === 0 ? " · é hoje" : dias === 1 ? " · amanhã" : ` · em ${dias} dias`}`;
  const foto = (p.imagens || []).find((u) => /^https:\/\//.test(u));
  return `<button class="cm-pedido" data-p="${esc(p.id)}" style="--cor:${corValida(d.cor)}">${logoDep(d, "mini")}<span class="cm-pedido-txt"><b>${esc(p.titulo)}</b><small>${esc(d.nome)} · ${esc(p.tipo)}</small><span><em class="${dias !== null && dias <= 3 && p.status !== "concluido" ? "urgente" : ""}">${prazo}</em><em>${STATUS[p.status] || ""}</em></span></span>${foto ? `<img src="${esc(foto)}" alt="" loading="lazy">` : ""}</button>`;
}
function dataPedidoEvento(ts) {
  return ts?.toDate ? ts.toDate().toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" }) : "Data não informada";
}
function listaPedidosEvento() {
  if (!pedidosEvento.length) return `<div class="dp-vazio dp-card"><span>🎟️</span><b>Nenhuma solicitação de evento</b><p>Quando um líder solicitar um evento, ele aparecerá aqui com todas as informações para a Mídia avaliar e criar no SINAL.</p></div>`;
  const status = { novo: "Novo pedido", em_analise: "Em análise", criado: "Evento criado", recusado: "Não aprovado" };
  const base = pedidosEvento.filter((x) => (!fDep || x.dep === fDep) && (fEventoSt === "arquivados" ? x.arquivado === true : x.arquivado !== true));
  const visiveis = base.slice(0, limiteEventos);
  return `<section class="cm-event-requests"><div class="dp-chips"><button class="${fEventoSt === "ativos" ? "on" : ""}" data-evento-filtro="ativos">Ativos (${pedidosEvento.filter(x=>!x.arquivado).length})</button><button class="${fEventoSt === "arquivados" ? "on" : ""}" data-evento-filtro="arquivados">Arquivados (${pedidosEvento.filter(x=>x.arquivado).length})</button></div><div class="cm-event-intro"><span>FLUXO DE SOLICITAÇÃO</span><h2>Eventos solicitados pelos departamentos</h2><p>Abra uma solicitação, confira os dados e inicie o cadastro do evento com as informações preenchidas automaticamente.</p></div><label class="dp-campo cm-filter"><span>Filtrar departamento</span><select id="selDep"><option value="">Todos os departamentos</option>${deps.map((d) => `<option value="${esc(d.id)}" ${fDep === d.id ? "selected" : ""}>${esc(d.nome)}</option>`).join("")}</select></label>${visiveis.map((x) => `<button type="button" class="cm-event-request" data-evento-request="${esc(x.id)}"><span class="cm-event-icon">${iconSvg("ticket")}</span><span class="cm-event-copy"><b>${esc(x.titulo)}</b><small>${esc(depDe(x.dep).nome)} · ${dataPedidoEvento(x.data)}${x.hora ? ` · ${esc(x.hora)}` : ""}</small><em>${status[x.status] || "Recebido"}</em></span><span class="cm-event-arrow">›</span></button>`).join("") || `<div class="dp-vazio dp-card"><b>Nenhum pedido neste departamento</b></div>`}${base.length>limiteEventos?`<button class="dp-btn sec" data-mais-eventos>Carregar mais solicitações</button>`:""}</section>`;
}
function abrirPedidoEvento(id) {
  const x = pedidosEvento.find((p) => p.id === id); if (!x) return;
  const status = { novo: "Novo pedido", em_analise: "Em análise", criado: "Evento criado", recusado: "Não aprovado" };
  const s = abrirSheet({ titulo: "Solicitação de evento", html: `<div class="dp-card cm-event-detail"><span class="cm-event-label">${esc(depDe(x.dep).nome)} · ${esc(x.nivelSolicitante === "vice" ? "Vice-liderança" : "Liderança")}</span><h2>${esc(x.titulo)}</h2><p><b>Data:</b> ${dataPedidoEvento(x.data)}${x.hora ? ` · ${esc(x.hora)}` : ""}</p>${x.local ? `<p><b>Local:</b> ${esc(x.local)}</p>` : ""}${x.categoria ? `<p><b>Tipo:</b> ${esc(x.categoria)}</p>` : ""}${x.dataFim ? `<p><b>Término:</b> ${esc(x.dataFim)}</p>` : ""}${x.tema ? `<p><b>Tema:</b> ${esc(x.tema)}</p>` : ""}${x.versiculo ? `<p><b>Versículo:</b> ${esc(x.versiculo)}</p>` : ""}${x.publico ? `<p><b>Público:</b> ${esc(x.publico)}</p>` : ""}${x.estimativa ? `<p><b>Participantes estimados:</b> ${esc(x.estimativa)}</p>` : ""}${x.necessidades?.length ? `<p><b>Necessidades:</b> ${x.necessidades.map(esc).join(" · ")}</p>` : ""}${x.detalhes ? `<p class="cm-event-notes">${esc(x.detalhes)}</p>` : ""}<p><b>Solicitado por:</b> ${esc(x.autorNome || depDe(x.dep).lider || "Liderança")}</p><div class="cm-event-current"><small>ANDAMENTO</small><b>${status[x.status] || "Recebido"}</b></div>${x.eventoId ? `<a class="dp-btn" href="/evento/${encodeURIComponent(x.eventoId)}" target="_blank" rel="noopener">${iconSvg("external")} Ver evento criado</a>` : `<button type="button" class="dp-btn" id="criarEventoPedido">${iconSvg("calendar")} Criar evento com estes dados</button>`}${x.eventoId ? "" : `<label class="dp-campo"><span>Atualizar andamento</span><select id="statusEvento">${Object.entries({novo:"Recebido",em_analise:"Em análise",recusado:"Não aprovado"}).map(([k,v]) => `<option value="${k}" ${x.status === k ? "selected" : ""}>${v}</option>`).join("")}</select></label><p class="dp-erro" id="erroEvento" hidden></p><button class="dp-btn sec" id="salvarStatusEvento">Salvar andamento</button>`}<button type="button" class="dp-btn contorno" id="arquivarPedidoEvento">${x.arquivado ? "Restaurar solicitação" : "Arquivar solicitação"}</button></div>` });
  $("#criarEventoPedido", s.el)?.addEventListener("click", () => { location.href = `/admin.html?solicitacaoEvento=${encodeURIComponent(id)}&secao=eventos`; });
  $("#arquivarPedidoEvento", s.el)?.addEventListener("click", async (e) => { const b=e.currentTarget, arquivado=!x.arquivado; b.disabled=true; try { await updateDoc(doc(db,"pedidosEventoDept",id),{arquivado,arquivadoEm:arquivado?serverTimestamp():null,atualizadoEm:serverTimestamp()}); toast(arquivado?"Solicitação arquivada.":"Solicitação restaurada."); s.fechar(); } catch { toast("Não foi possível atualizar a solicitação."); b.disabled=false; } });
  if (!x.eventoId) $("#salvarStatusEvento", s.el).onclick = async (e) => {
    const b = e.currentTarget, erro = $("#erroEvento", s.el); b.disabled = true; b.textContent = "Salvando…"; erro.hidden = true;
    try { const novoStatus = $("#statusEvento", s.el).value; await updateDoc(doc(db, "pedidosEventoDept", id), { status: novoStatus, atualizadoEm: serverTimestamp() }); chamarFuncao("notificar-lider-evento", { pedidoId: id, status: novoStatus }).catch(() => {}); toast("Andamento atualizado e liderança avisada."); s.fechar(); }
    catch { erro.textContent = "Não foi possível atualizar a solicitação."; erro.hidden = false; b.disabled = false; b.textContent = "Salvar andamento"; }
  };
}
function listaRotina() {
  const ps = programacoesDept.filter((x) => !fDep || x.dep === fDep);
  const cs = comunicadosDept.filter((x) => !fDep || x.dep === fDep);
  const data = (ts) => ts?.toDate ? ts.toDate().toLocaleDateString("pt-BR",{day:"2-digit",month:"short",year:"numeric"}) : "Data não informada";
  return `<section class="cm-routine"><div class="cm-routine-head"><div><span>ACOMPANHAMENTO DOS DEPARTAMENTOS</span><h2>Programações e comunicados</h2><p>O que as lideranças estão organizando. Itens internos também aparecem aqui para a Mídia, mas só os publicados ficam no link público do departamento.</p></div></div><label class="dp-campo cm-filter"><span>Filtrar departamento</span><select id="selDep"><option value="">Todos os departamentos</option>${deps.map((d) => `<option value="${esc(d.id)}" ${fDep === d.id ? "selected" : ""}>${esc(d.nome)}</option>`).join("")}</select></label><div class="cm-routine-columns"><section class="cm-routine-group"><div class="cm-routine-title"><h3>Programações</h3><b>${ps.length}</b></div>${ps.length ? ps.map((x) => `<button type="button" class="cm-routine-item" data-rotina="programacao" data-id="${esc(x.id)}"><span class="cm-routine-icon">${iconSvg("calendar")}</span><span><b>${esc(x.titulo)}</b><small>${esc(depDe(x.dep).nome)} · ${data(x.data)}${x.hora ? ` · ${esc(x.hora)}` : ""}</small><em class="${x.publicado === true ? "public" : "private"}">${x.publicado === true ? "Visível no link público" : "Somente liderança e Mídia"}</em></span><i>›</i></button>`).join("") : `<div class="cm-empty">Nenhuma programação cadastrada.</div>`}</section><section class="cm-routine-group"><div class="cm-routine-title"><h3>Comunicados</h3><b>${cs.length}</b></div>${cs.length ? cs.map((x) => `<button type="button" class="cm-routine-item" data-rotina="comunicado" data-id="${esc(x.id)}"><span class="cm-routine-icon">${iconSvg("message")}</span><span><b>${esc(x.titulo)}</b><small>${esc(depDe(x.dep).nome)} · ${quando(x.criadoEm)}</small><em class="${x.publicado === true ? "public" : "private"}">${x.publicado === true ? "Visível no link público" : "Somente liderança e Mídia"}</em></span><i>›</i></button>`).join("") : `<div class="cm-empty">Nenhum comunicado cadastrado.</div>`}</section></div></section>`;
}
const iconSvg = (nome) => {
  const paths = { ticket:'<path d="M3 8a2 2 0 0 0 0 4v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4a2 2 0 0 1 0-4V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v2Z"/><path d="M13 5v2m0 4v2m0 4v2"/>',calendar:'<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',external:'<path d="M14 3h7v7M10 14 21 3M19 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h6"/>',message:'<path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5 9 9 0 0 1-4-.9L3 21l1.9-5.5a9 9 0 0 1-.9-4A8.5 8.5 0 0 1 12.5 3h.5a8.5 8.5 0 0 1 8 8v.5Z"/>'};
  return `<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${paths[nome] || paths.calendar}</svg>`;
};
function abrirDetalheRotina(tipo, id) {
  const colecao = tipo === "programacao" ? "programacoesDept" : "comunicadosDept";
  const lista = tipo === "programacao" ? programacoesDept : comunicadosDept;
  const x = lista.find((v) => v.id === id); if (!x) return;
  const data = x.data?.toDate ? x.data.toDate().toLocaleDateString("pt-BR",{weekday:"long",day:"2-digit",month:"long",year:"numeric"}) : "";
  const s = abrirSheet({ titulo: tipo === "programacao" ? "Programação do departamento" : "Comunicado do departamento", html: `<div class="dp-card cm-routine-detail"><span class="cm-event-label">${esc(depDe(x.dep).nome)} · ${x.publicado === true ? "PÚBLICO" : "INTERNO"}</span><h2>${esc(x.titulo)}</h2>${tipo === "programacao" ? `<p><b>Data:</b> ${data}${x.hora ? ` · ${esc(x.hora)}` : ""}</p>${x.local ? `<p><b>Local:</b> ${esc(x.local)}</p>` : ""}<p>${esc(x.detalhes || "Sem detalhes adicionais.")}</p>` : `<div class="cm-event-notes">${esc(x.texto || "")}</div>`}<p class="cm-routine-author">Criado por ${esc(x.autorNome || "Liderança")}</p><label class="dp-switch"><span>Exibir no link público do departamento</span><input type="checkbox" id="rotinaPublicada" ${x.publicado === true ? "checked" : ""}></label><p class="dp-erro" id="erroRotinaCentral" hidden></p><button type="button" class="dp-btn" id="salvarRotinaCentral">Salvar visibilidade</button><button type="button" class="dp-btn perigo" id="excluirRotinaCentral" style="margin-top:9px">Excluir registro</button></div>` });
  $("#salvarRotinaCentral", s.el).onclick = async (e) => { const b=e.currentTarget, erro=$("#erroRotinaCentral",s.el); b.disabled=true;b.textContent="Salvando…";try{await updateDoc(doc(db,colecao,id),{publicado:$("#rotinaPublicada",s.el).checked,atualizadoEm:serverTimestamp()});toast("Visibilidade atualizada.");s.fechar();}catch{erro.textContent="Não foi possível atualizar.";erro.hidden=false;b.disabled=false;b.textContent="Salvar visibilidade";} };
  $("#excluirRotinaCentral", s.el).onclick = async (e) => { if(!confirm("Excluir este registro do departamento?"))return; const b=e.currentTarget;b.disabled=true;try{await deleteDoc(doc(db,colecao,id));toast("Registro excluído.");s.fechar();}catch{toast("Não foi possível excluir.");b.disabled=false;} };
}

function listaDeps() {
  return `<label class="dp-campo dp-card" style="margin:0"><span>Prazo mínimo dos pedidos (dias)</span><input id="prazoDias" type="number" inputmode="numeric" min="0" max="90" value="${prazoDias}"><small>O líder é avisado quando pedir com menos antecedência. 0 desliga.</small></label><button class="dp-btn" data-acao="novo-dep">＋ Novo departamento</button>
    ${deps.length ? `<div class="cm-deps">${deps.map((d) => {
      const lids = lideres.filter((l) => l.departamento === d.id), abertos = pedidos.filter((p) => p.dep === d.id && p.status !== "concluido").length;
      return `<article class="cm-dep" style="--cor:${corValida(d.cor)}"><div class="cm-dep-capa">${logoDep(d, "grande")}</div><div class="cm-dep-corpo">
        <div class="cm-dep-nome"><h2>${esc(d.nome)}</h2><span class="cm-status ${d.ativo === false ? "off" : ""}">${d.ativo === false ? "Desativado" : abertos ? `${abertos} em aberto` : "Em dia"}</span></div>
        <p>${lids.length ? `Com acesso: ${lids.map((l) => `${esc(l.nome)} (${l.nivelDepartamento === "vice" ? "vice" : "líder"})`).join(", ")}` : "Ninguém da liderança tem acesso ainda."}</p>
        <div class="dp-acoes"><button class="dp-btn sec peq" data-acao="conta-lider" data-d="${esc(d.id)}">＋ Acesso líder</button><button class="dp-btn sec peq" data-acao="conta-vice" data-d="${esc(d.id)}">＋ Acesso vice</button><button class="dp-btn contorno peq" data-acao="link" data-d="${esc(d.id)}">Copiar link</button><button class="dp-btn contorno peq" data-acao="editar" data-d="${esc(d.id)}">Editar</button></div></div></article>`;
    }).join("")}</div>` : `<div class="dp-vazio dp-card"><b>Nenhum departamento ainda</b><p>Crie o primeiro para gerar o link de pedidos.</p></div>`}`;
}

// ---------- toques da tela principal ----------
$("#corpo").addEventListener("click", (e) => {
  const t = e.target.closest("[data-aba],[data-st],[data-p],[data-acao],[data-evento-request],[data-rotina],[data-mes],[data-mais-pedidos],[data-mais-eventos],[data-evento-filtro]"); if (!t) return;
  if (t.dataset.mes) { mudarMes(+t.dataset.mes); return desenhar(); }
  if (t.dataset.aba) { aba = t.dataset.aba; return desenhar(); }
  if (t.dataset.st) { fSt = t.dataset.st; aba = "pedidos"; limitePedidos = 20; return desenhar(); }
  if (t.hasAttribute("data-mais-pedidos")) { limitePedidos += 20; return desenhar(); }
  if (t.hasAttribute("data-mais-eventos")) { limiteEventos += 12; return desenhar(); }
  if (t.dataset.eventoFiltro) { fEventoSt=t.dataset.eventoFiltro; limiteEventos=12; return desenhar(); }
  if (t.dataset.p) return abrirPedido(t.dataset.p);
  if (t.dataset.eventoRequest) return abrirPedidoEvento(t.dataset.eventoRequest);
  if (t.dataset.rotina) return abrirDetalheRotina(t.dataset.rotina, t.dataset.id);
  const a = t.dataset.acao, d = t.dataset.d;
  if (a === "novo-dep") return abrirDep(null);
  if (a === "editar") return abrirDep(d);
  if (a === "conta-lider") return abrirConta(d, "lider");
  if (a === "conta-vice") return abrirConta(d, "vice");
  if (a === "link") navigator.clipboard.writeText(linkDe(d)).then(() => toast("Link copiado!"), () => toast(linkDe(d)));
});
$("#corpo").addEventListener("change", (e) => { if (e.target.id === "prazoDias") { const n = Math.min(90, Math.max(0, parseInt(e.target.value, 10) || 0)); setDoc(doc(db, "configuracoes", "departamentos"), { prazoDias: n }, { merge: true }).then(() => toast("Prazo salvo."), () => toast("Não foi possível salvar o prazo.")); } if (e.target.id === "selDep") { fDep = e.target.value; desenhar(); } if (e.target.id === "buscaPedidos") { buscaPedidos = e.target.value; const pos=e.target.selectionStart; desenhar(); const campo=$("#buscaPedidos"); campo?.focus(); campo?.setSelectionRange(pos,pos); } });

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
      <button type="button" class="dp-btn verde" id="pdZap" style="margin-top:10px">Avisar pelo WhatsApp</button><button type="button" class="dp-btn contorno" id="pdArquivar" style="margin-top:10px">${p0.arquivado ? "Restaurar pedido" : "Arquivar pedido"}</button></form>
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
  $("#pdZap", s.el).onclick = async () => { const p = atual(), material=f.material.value.trim(), texto=mensagem({ ...p, status, resposta:f.resposta.value.trim(), material }); if (material && navigator.share && navigator.canShare) { try { const r=await fetch(material,{mode:"cors",credentials:"omit"}); if(r.ok){const blob=await r.blob(), ext=blob.type.includes("png")?"png":blob.type.includes("webp")?"webp":"jpg", file=new File([blob],`${String(p.titulo||"material").replace(/[^a-z0-9_-]/gi,"-")}.${ext}`,{type:blob.type||"image/jpeg"}), data={files:[file],title:p.titulo,text:`Olá! A Equipe de Mídia disponibilizou o material do pedido ${p.titulo} para ${depDe(p.dep).nome}.`}; if(navigator.canShare(data)){await navigator.share(data);return;} } }catch(err){if(err?.name==="AbortError")return;} } zap(texto, depDe(p.dep).whatsapp); };
  $("#pdArquivar",s.el).onclick=async(e)=>{const p=atual(),b=e.currentTarget,arquivado=!p.arquivado;b.disabled=true;try{await updateDoc(doc(db,"pedidosDep",id),{arquivado,arquivadoEm:arquivado?serverTimestamp():null,atualizadoEm:serverTimestamp()});toast(arquivado?"Pedido arquivado.":"Pedido restaurado.");s.fechar();}catch{toast("Não foi possível arquivar o pedido.");b.disabled=false;}};
  f.onsubmit = async (e) => {
    e.preventDefault(); const p = atual(), b = $("#pdSalvar", s.el), erro = $("#pdErro", s.el); erro.hidden = true;
    const material = f.material.value.trim(); if (material && !/^https?:\/\//i.test(material)) { erro.textContent = "O link do material precisa começar com http:// ou https://"; erro.hidden = false; return; }
    const dados = { status, resposta: f.resposta.value.trim().slice(0, 1000), material: material.slice(0, 500) };
    const aviso = dados.material && dados.material !== (p.material || "") ? "material" : p.status !== status && ["visualizado", "producao", "concluido", "respondido"].includes(status) ? status : dados.resposta !== (p.resposta || "") ? "respondido" : null;
    if (p.status !== status) dados.historico = arrayUnion({ s: status, em: Date.now() });
    if (status === "concluido" && p.status !== "concluido") dados.concluidoEm = serverTimestamp();
    if (p.feedbackLider === "ajuste" && (aviso === "material" || aviso === "respondido" || status === "concluido" && p.status !== status)) dados.feedbackLider = "";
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
    <div class="dp-campo"><span>Logo</span><div id="logoPrev">${logoDep({ nome: d.nome || "?", cor, logo }, "grande")}</div><label class="dp-btn sec peq" style="cursor:pointer;margin-top:10px">Escolher imagem<input id="arqLogo" type="file" accept="image/*" hidden></label><small>PNG com fundo transparente fica melhor.</small></div>
    <label class="dp-campo"><span>Fundo da logo</span><select name="logoFundo">${[["", "Automático"], ["cor", "Cor do departamento (logo branca)"], ["branco", "Branco (logo escura)"]].map(([v, n]) => `<option value="${v}" ${(d.logoFundo || "") === v ? "selected" : ""}>${n}</option>`).join("")}</select></label>
    <div class="dp-campo"><span>Cor do departamento</span><div class="dp-cores" id="cores">${PRESETS.map((c) => `<button type="button" data-c="${c}" style="background:${c}" class="${c.toLowerCase() === cor.toLowerCase() ? "on" : ""}" aria-label="Cor ${c}"></button>`).join("")}</div></div>
    <label class="dp-switch" style="margin-bottom:14px"><span>Recebendo pedidos</span><input type="checkbox" name="ativo" ${d.ativo === false ? "" : "checked"}></label>
    <p class="dp-erro" id="erroDep" hidden></p><button class="dp-btn" id="salvarDep">Salvar departamento</button></form>` });
  const f = $("#fDep", s.el);
  if (novo) f.nome.oninput = () => { if (!f.slug.dataset.mexeu) f.slug.value = slugar(f.nome.value); }, (f.slug.oninput = () => { f.slug.dataset.mexeu = "1"; });
  $("#cores", s.el).onclick = (e) => { const b = e.target.closest("[data-c]"); if (!b) return; cor = b.dataset.c; $$("#cores button", s.el).forEach((x) => x.classList.toggle("on", x === b)); };
  $("#arqLogo", s.el).onchange = async (e) => {
    const a = e.target.files[0]; e.target.value = ""; if (!a) return; $("#logoPrev", s.el).textContent = "Enviando…";
    try { const prep = await prepararFoto(a); logo = (await uploadImagemSinal(prep.arquivo)).data.url; }
    catch { toast("Não foi possível enviar a logo."); }
    $("#logoPrev", s.el).innerHTML = logoDep({ nome: f.nome.value || "?", cor, logo }, "grande");
  };
  f.onsubmit = async (e) => {
    e.preventDefault(); const erro = $("#erroDep", s.el), b = $("#salvarDep", s.el); erro.hidden = true;
    const slug = f.slug.value.trim().toLowerCase(), nome = f.nome.value.trim();
    if (!/^[a-z0-9-]{2,40}$/.test(slug)) { erro.textContent = "O endereço do link precisa ter de 2 a 40 letras minúsculas, números ou hífen."; erro.hidden = false; return; }
    b.disabled = true; b.textContent = "Salvando…";
    try {
      if (novo && (await getDoc(doc(db, "departamentos", slug))).exists()) throw new Error("Já existe um departamento com esse endereço. Escolha outro.");
      const dadosDep = { nome, lider: f.lider.value.trim(), vice: f.vice.value.trim(), whatsapp: f.whatsapp.value.trim(), logo, logoFundo: f.logoFundo.value, cor, cor2: clarear(cor), ativo: f.ativo.checked, atualizadoEm: serverTimestamp() };
      await setDoc(doc(db, "departamentos", slug), dadosDep, { merge: true });
      const pos = deps.findIndex((x) => x.id === slug);
      const depLocal = { id: slug, ...dadosDep };
      if (pos >= 0) deps[pos] = depLocal; else deps.push(depLocal);
      deps.sort((a, b) => (a.nome || "").localeCompare(b.nome || "", "pt-BR"));
      toast("Departamento salvo!"); s.fechar(); desenhar();
      if (novo) abrirConta(slug);
    } catch (x) { erro.textContent = x.message || "Não foi possível salvar."; erro.hidden = false; b.disabled = false; b.textContent = "Salvar departamento"; }
  };
}

// ---------- conta de líder ----------
const senhaFacil = () => { const a = "abcdefghjkmnpqrstuvwxyz23456789", v = crypto.getRandomValues(new Uint32Array(8)); return [...v].map((n) => a[n % a.length]).join(""); };
function abrirConta(depId, nivel = "lider") {
  const d = depDe(depId);
  const rotulo = nivel === "vice" ? "vice-líder" : "líder";
  const s = abrirSheet({ titulo: `Acesso do ${rotulo} · ${d.nome}`, html: `<form id="fConta" class="dp-card">
    <label class="dp-campo"><span>Nome da pessoa</span><input name="nome" required maxlength="60" placeholder="Ex.: Ana Souza" autocomplete="off"><small id="loginPrev">Ela vai entrar com o nome de acesso aqui.</small></label>
    <label class="dp-campo"><span>Senha</span><div class="dp-senha"><input name="senha" required minlength="6" maxlength="40" value="${senhaFacil()}" autocomplete="off"><button type="button" id="gerar">Gerar</button></div><small>Mínimo 6 letras ou números. Anote para enviar.</small></label>
    <div class="dp-card cm-role-explainer">${nivel === "vice" ? "O vice pode criar programações, comunicados e pedidos, além de editar ou excluir o que ele próprio criou. Ele não altera registros criados pelo líder ou por outro vice." : "O líder principal administra a rotina do departamento e também pode editar ou excluir registros criados pelo vice."}</div>
    <p class="dp-erro" id="erroConta" hidden></p><button class="dp-btn" id="criarConta">Criar conta</button></form><div id="contaOk"></div>` });
  const f = $("#fConta", s.el);
  f.nome.oninput = () => { $("#loginPrev", s.el).innerHTML = f.nome.value.trim() ? `Nome de acesso: <b>${esc(logoLogin(f.nome.value))}</b>` : "Ela vai entrar com o nome de acesso aqui."; };
  $("#gerar", s.el).onclick = () => { f.senha.value = senhaFacil(); };
  f.onsubmit = async (e) => {
    e.preventDefault(); const b = $("#criarConta", s.el), erro = $("#erroConta", s.el); erro.hidden = true; b.disabled = true; b.textContent = "Criando…";
    const nome = f.nome.value.trim(), senha = f.senha.value;
    try {
      const r = await chamarFuncao("criar-usuario", { nome, senha, papel: "lider", departamento: depId, nivelDepartamento: nivel }), dados = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(dados.erro || "Não foi possível criar a conta.");
      try { await updateDoc(doc(db, "departamentos", depId), { [nivel === "vice" ? "vice" : "lider"]: nome, atualizadoEm: serverTimestamp() }); }
      catch (e) { console.warn("Conta criada, mas o nome não foi atualizado no cadastro do departamento:", e); }
      const acesso = logoLogin(nome), texto = `Olá, ${nome.split(" ")[0]}! Seu acesso como *${rotulo}* do departamento ${d.nome} no app *SINAL Líder* está pronto 🎉\n\n1) Abra no Chrome ou Safari: ${location.origin}/lider.html\n2) Entre com:\n   Nome: ${acesso}\n   Senha: ${senha}\n3) Toque em *Baixar o app* para ter o ícone no celular.`;
      f.hidden = true;
      $("#contaOk", s.el).innerHTML = `<div class="dp-card"><div class="dp-ok">Conta criada!</div><dl class="dp-dl"><div><dt>Nome de acesso</dt><dd><b>${esc(acesso)}</b></dd></div><div><dt>Senha</dt><dd><b>${esc(senha)}</b></dd></div></dl><div class="dp-acoes"><button class="dp-btn verde" id="zapConta">Enviar no WhatsApp</button><button class="dp-btn sec" id="copiarConta">Copiar mensagem</button></div></div>`;
      $("#zapConta", s.el).onclick = () => zap(texto, d.whatsapp);
      $("#copiarConta", s.el).onclick = () => navigator.clipboard.writeText(texto).then(() => toast("Mensagem copiada!"), () => toast("Não foi possível copiar."));
    } catch (x) { erro.textContent = x.message; erro.hidden = false; b.disabled = false; b.textContent = "Criar conta"; }
  };
}
