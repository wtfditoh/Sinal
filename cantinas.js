// Cantinas dentro da aba Eventos: criar, compartilhar e gerenciar as reservas (com aviso no WhatsApp).
import { db } from "./firebase-config.js";
import { exigirLogin } from "./auth.js";
import { collection, doc, addDoc, updateDoc, deleteDoc, onSnapshot, query, orderBy, serverTimestamp, increment } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { uploadImagemSinal } from "./imgbb-upload.js";
import { confirmarExclusao } from "./confirm.js";
import { oferecerWhatsApp } from "./zap-confirmacao.js";
import { lim, restamProduto, restamSabor } from "./cantina-estoque.js";
import { TEMAS, fundoTema } from "./temas.js";

const $ = (id) => document.getElementById(id);
const el = (tag, props, ...filhos) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos); return e; };
const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const seguro = (u) => typeof u === "string" && u.startsWith("https://");
const num = (t) => { const v = parseFloat(String(t).replace(/\./g, "").replace(",", ".")); return Number.isFinite(v) ? v : NaN; };
const idNovo = () => Math.random().toString(36).slice(2, 9);
const temLimite = (p) => lim(p.estoque) !== null || (p.sabores || []).some((x) => lim(x.estoque) !== null);
const chipEst = (nome, r, total) => el("span", { className: r === 0 ? "zero" : r <= 3 ? "pouco" : "", textContent: `${nome}: ${r === 0 ? "esgotado" : `${r} de ${total}`}` });
const linkDe = (id) => `${location.origin}/cantina/${encodeURIComponent(id)}`;
let admin = false, cantinas = [], contagens = new Map(), cancelaRes = null, tToast;
const aviso = (m) => { let t = $("cToast"); if (!t) t = document.body.appendChild(el("div", { id: "cToast" })); t.textContent = m; t.hidden = false; clearTimeout(tToast); tToast = setTimeout(() => (t.hidden = true), 2800); };

// ---------- troca Eventos / Cantinas ----------
const principal = document.getElementById("conteudoPrincipal");
principal.insertAdjacentHTML("afterbegin", '<nav class="seg" id="abasEv" aria-label="Eventos ou cantinas"><button class="seg-btn ativo" data-aba="eventos">Eventos</button><button class="seg-btn" data-aba="cantinas">Cantinas</button></nav>');
principal.insertAdjacentHTML("beforeend", '<section id="secCantinas"><div class="cant-barra"><button class="btn btn-primary" id="novaCantina" hidden>+ Nova cantina</button></div><div id="listaCantinas"><div class="skeleton skeleton-culto"></div></div></section>');
document.querySelectorAll("#abasEv button").forEach((b) => (b.onclick = () => { document.querySelectorAll("#abasEv button").forEach((x) => x.classList.toggle("ativo", x === b)); principal.classList.toggle("ver-cantinas", b.dataset.aba === "cantinas"); }));

// ---------- lista ----------
function desenharLista() {
  $("novaCantina").hidden = !admin;
  $("listaCantinas").replaceChildren(...(cantinas.length ? cantinas.map((c, i) => {
    const n = contagens.get(c.id) || { total: 0, aguardando: 0 };
    const capa = el("div", { className: "cc-capa" + (seguro(c.banner) ? " foto" : "") }, el("span", { className: "cc-st" + (c.aberta ? " on" : ""), textContent: c.aberta ? "Reservas abertas" : "Encerrada" }));
    if (seguro(c.banner)) capa.style.backgroundImage = `url(${JSON.stringify(c.banner)})`;
    const botoes = [
      ...(admin ? [el("button", { className: "btn btn-primary", textContent: n.aguardando ? `Reservas · ${n.aguardando} aguardando` : "Reservas", onclick: () => abrirReservas(c) })] : []),
      el("button", { className: "btn", textContent: "Copiar link", onclick: async (e) => { try { await navigator.clipboard.writeText(linkDe(c.id)); e.target.textContent = "Link copiado ✓"; } catch { window.prompt("Copie o link:", linkDe(c.id)); } setTimeout(() => (e.target.textContent = "Copiar link"), 2000); } }),
      el("button", { className: "btn", textContent: "WhatsApp", onclick: () => window.open(`https://wa.me/?text=${encodeURIComponent(`🍰 *${c.nome}*\nReserve pelo celular e pague com Pix:\n${linkDe(c.id)}`)}`, "_blank", "noopener") }),
      ...(admin ? [el("button", { className: "btn", textContent: "Editar", onclick: () => abrirForm(c) }), el("button", { className: "btn", textContent: c.aberta ? "Encerrar reservas" : "Reabrir reservas", onclick: () => updateDoc(doc(db, "cantinas", c.id), { aberta: !c.aberta }).catch(() => aviso("Não foi possível alterar.")) })] : []),
    ];
    const card = el("article", { className: "cant-card", style: `animation-delay:${i * 60}ms` }, capa, el("div", { className: "cc-corpo" }, el("h2", { textContent: c.nome }), ...(c.descricao ? [el("p", { textContent: c.descricao })] : []),
      el("p", { className: "cc-meta", textContent: `${(c.produtos || []).length} ${(c.produtos || []).length === 1 ? "item" : "itens"} no cardápio${admin ? ` · ${n.total} reserva${n.total === 1 ? "" : "s"}` : ""}` }),
      ...(((c.produtos || []).some(temLimite)) ? [el("div", { className: "cc-estoque" }, ...(c.produtos || []).filter(temLimite).flatMap((p) => p.sabores?.some((x) => lim(x.estoque) !== null) ? p.sabores.filter((x) => lim(x.estoque) !== null).map((x) => chipEst(`${p.nome} ${x.nome}`, restamSabor(c, p, x), lim(x.estoque))) : [chipEst(p.nome, restamProduto(c, p), lim(p.estoque))]))] : []),
      el("div", { className: "cc-acoes" }, ...botoes)));
    return card;
  }) : [el("div", { className: "empty-state", style: "display:block" }, el("p", { innerHTML: admin ? "Nenhuma cantina ainda.<br>Toque em <b>+ Nova cantina</b> para criar a primeira." : "Nenhuma cantina aberta no momento." }))]));
}

// ---------- folhas (bottom sheets) ----------
const fundo = el("div", { className: "fundo-sh", hidden: true }), folha = el("section", { className: "sh csh", hidden: true });
document.body.append(fundo, folha);
const fechar = () => { fundo.hidden = true; folha.hidden = true; cancelaRes?.(); cancelaRes = null; };
fundo.onclick = fechar;
const abrirFolha = (...nos) => { folha.replaceChildren(el("div", { className: "puxa" }), ...nos); fundo.hidden = false; folha.hidden = false; folha.scrollTop = 0; };
const campo = (rot, input) => el("label", { className: "c-campo" }, el("span", { textContent: rot }), input);

function fotoBtn(get, set, rot = "Enviar foto") {
  const mini = el("div", { className: "c-mini" }), arq = el("input", { type: "file", accept: "image/*", hidden: true }), rem = el("button", { type: "button", className: "btn", textContent: "Remover" });
  const pintar = () => { const u = get(); mini.style.backgroundImage = u ? `url(${JSON.stringify(u)})` : ""; mini.textContent = u ? "" : "Sem foto"; rem.hidden = !u; };
  arq.onchange = async () => { if (!arq.files[0]) return; mini.textContent = "Enviando…"; try { set((await uploadImagemSinal(arq.files[0])).data.url); } catch (e) { aviso(e.message || "Não foi possível enviar."); } arq.value = ""; pintar(); };
  rem.onclick = () => { set(""); pintar(); }; pintar();
  return el("div", { className: "c-foto" }, mini, el("label", { className: "btn" }, rot, arq), rem);
}

// ---------- criar / editar ----------
function abrirForm(c) {
  const memo = (() => { try { return JSON.parse(localStorage.getItem("cantinaPix") || "{}"); } catch { return {}; } })();
  const f = c ? JSON.parse(JSON.stringify(c)) : { nome: "", descricao: "", retirada: "", banner: "", whatsapp: "", aberta: true, pix: { chave: memo.chave || "", nome: memo.nome || "", cidade: memo.cidade || "" }, produtos: [{ id: idNovo(), nome: "", preco: "", descricao: "", foto: "", disponivel: true }] };
  f.pix ||= { chave: "", nome: "", cidade: "" }; f.produtos ||= [];
  const vinc = (obj, k, ph, tipo = "text") => { const i = el("input", { type: tipo, placeholder: ph, value: obj[k] ?? "" }); i.oninput = () => (obj[k] = i.value); return i; };
  const lista = el("div", { className: "c-prods" });
  const temaBox = el("div", { className: "temas-sel" });
  const pintaTema = () => temaBox.replaceChildren(el("small", { textContent: `Capa animada: ${TEMAS[f.tema || "padrao"]} (a foto de capa, se enviada, aparece no lugar)` }), el("div", { className: "temas-fila" }, ...Object.entries(TEMAS).map(([k, n]) => el("button", { type: "button", className: "tema-op" + ((f.tema || "padrao") === k ? " on" : ""), onclick: () => { f.tema = k; pintaTema(); } }, fundoTema(k), el("b", { textContent: n })))));
  pintaTema();
  const desenhaProds = () => lista.replaceChildren(...f.produtos.map((p, i) => {
    p.sabores ||= [];
    const sabs = el("div", { className: "c-sabs" });
    const pintaSabs = () => sabs.replaceChildren(...p.sabores.map((x, k) => el("div", { className: "c-sab" }, vinc(x, "nome", "Sabor (ex.: Frango)"), (() => { const e = vinc(x, "estoque", "Qtd"); e.inputMode = "numeric"; return e; })(), el("button", { type: "button", className: "c-x", textContent: "✕", ariaLabel: "Remover sabor", onclick: () => { p.sabores.splice(k, 1); pintaSabs(); } }))),
      el("button", { type: "button", className: "c-addsab", textContent: "+ Adicionar sabor", onclick: () => { p.sabores.push({ id: idNovo(), nome: "", estoque: "" }); pintaSabs(); sabs.querySelectorAll(".c-sab input")[sabs.querySelectorAll(".c-sab input").length - 2]?.focus(); } }));
    pintaSabs();
    const cat = vinc(p, "categoria", "Categoria (ex.: Salgados, Doces, Bebidas)"); cat.setAttribute("list", "listaCats");
    const est = vinc(p, "estoque", "Estoque total (vazio = sem limite)"); est.inputMode = "numeric";
    const dest = el("label", { className: "c-chk" }, el("input", { type: "checkbox", checked: !!p.destaque }), "⭐ Destaque"); dest.firstChild.onchange = (e) => (p.destaque = e.target.checked);
    return el("div", { className: "c-prod" }, fotoBtn(() => p.foto, (v) => (p.foto = v), "Foto do item"), campo("Nome do item", vinc(p, "nome", "Ex.: Coxinha")), campo("Categoria", cat),
      el("div", { className: "c-par" }, campo("Preço (R$)", (() => { const x = vinc(p, "preco", "Ex.: 6,50"); x.inputMode = "decimal"; return x; })()), (() => { const l = el("label", { className: "c-chk" }, el("input", { type: "checkbox", checked: p.disponivel !== false }), "Tem hoje"); l.firstChild.onchange = (e) => (p.disponivel = e.target.checked); return l; })()),
      el("div", {}, campo("Estoque total (vazio = sem limite)", est), ...(c ? [el("small", { className: "c-res", textContent: `Já reservados nesta rodada: ${Number(c.reservado?.[p.id] || 0)}` })] : [])),
      el("h5", { textContent: "Sabores (opcional): nome e quantidade de cada um" }), sabs, campo("Descrição", vinc(p, "descricao", "Descrição curta (opcional)")), dest,
      el("button", { type: "button", className: "c-x", textContent: "Remover item", onclick: () => { f.produtos.splice(i, 1); desenhaProds(); } }));
  }));
  desenhaProds();
  const salvar = el("button", { className: "btn btn-primary", textContent: c ? "Salvar mudanças" : "Criar cantina" });
  salvar.onclick = async () => {
    const produtos = f.produtos.filter((p) => (p.nome || "").trim()).map((p) => ({ id: p.id || idNovo(), nome: p.nome.trim().slice(0, 60), preco: Math.round((num(p.preco) || 0) * 100) / 100, descricao: (p.descricao || "").trim().slice(0, 120), categoria: (p.categoria || "").trim().slice(0, 30), destaque: !!p.destaque, foto: p.foto || "", disponivel: p.disponivel !== false, sabores: (p.sabores || []).filter((x) => (x.nome || "").trim()).map((x) => ({ id: x.id || idNovo(), nome: x.nome.trim().slice(0, 30), estoque: x.estoque === "" || x.estoque == null || !Number.isFinite(num(x.estoque)) ? null : Math.max(0, Math.floor(num(x.estoque))) })), estoque: p.estoque === "" || p.estoque === null || p.estoque === undefined || !Number.isFinite(num(p.estoque)) ? null : Math.max(0, Math.floor(num(p.estoque))) }));
    if (!f.nome.trim()) return aviso("Dê um nome para a cantina."); if (!produtos.length) return aviso("Cadastre pelo menos um item."); if (produtos.some((p) => !(p.preco > 0))) return aviso("Confira o preço dos itens.");
    const dados = { nome: f.nome.trim(), descricao: (f.descricao || "").trim(), retirada: (f.retirada || "").trim(), prazo: (f.prazo || "").trim(), causa: (f.causa || "").trim(), tema: f.tema || "padrao", banner: f.banner || "", whatsapp: (f.whatsapp || "").replace(/\D/g, ""), aberta: f.aberta !== false, pix: { chave: (f.pix.chave || "").trim(), nome: (f.pix.nome || "").trim(), cidade: (f.pix.cidade || "").trim() }, produtos };
    salvar.disabled = true;
    try {
      if (c) await updateDoc(doc(db, "cantinas", c.id), dados); else await addDoc(collection(db, "cantinas"), { ...dados, criadoEm: serverTimestamp() });
      try { localStorage.setItem("cantinaPix", JSON.stringify(dados.pix)); } catch {}
      fechar(); aviso(c ? "Cantina atualizada ✓" : "Cantina criada! Agora é só copiar o link e mandar no grupo.");
    } catch { aviso("Não foi possível salvar. Confira sua permissão."); salvar.disabled = false; }
  };
  const aberta = el("label", { className: "c-chk grande" }, el("input", { type: "checkbox", checked: f.aberta !== false }), "Reservas abertas"); aberta.firstChild.onchange = (e) => (f.aberta = e.target.checked);
  abrirFolha(el("h3", { textContent: c ? "Editar cantina" : "Nova cantina" }),
    campo("Capa (aparece no link do WhatsApp)", fotoBtn(() => f.banner, (v) => (f.banner = v), "Enviar capa")), campo("Nome", vinc(f, "nome", "Ex.: Cantina do Culto de Jovens")),
    campo("Descrição", vinc(f, "descricao", "Ex.: Salgados, bolos e sucos feitos com carinho")), campo("Retirada", vinc(f, "retirada", "Ex.: Retire no balcão, domingo após o culto")), campo("Reservas até (opcional)", vinc(f, "prazo", "Ex.: sábado às 20h")), campo("Para onde vai a renda (opcional)", vinc(f, "causa", "Ex.: Toda a renda vai para o acampamento dos jovens")),
    el("h4", { textContent: "Visual da capa" }), temaBox, el("datalist", { id: "listaCats" }, ...["Salgados", "Doces", "Bebidas", "Lanches", "Combos"].map((n) => el("option", { value: n }))),
    el("h4", { textContent: "Cardápio" }), lista, el("button", { type: "button", className: "btn add", textContent: "+ Adicionar item", onclick: () => { f.produtos.push({ id: idNovo(), nome: "", preco: "", descricao: "", foto: "", disponivel: true }); desenhaProds(); lista.lastElementChild.querySelector("input[placeholder^=Nome]")?.focus(); } }),
    el("h4", { textContent: "Pagamento por Pix" }), campo("Chave Pix", vinc(f.pix, "chave", "CPF, CNPJ, e-mail ou +5511999999999")), campo("Nome de quem recebe", vinc(f.pix, "nome", "Como aparece no banco")), campo("Cidade", vinc(f.pix, "cidade", "Ex.: São Paulo")),
    campo("WhatsApp para receber comprovantes", vinc(f, "whatsapp", "(11) 91234-5678", "tel")), aberta, salvar,
    ...(c ? [el("button", { className: "btn", textContent: "Nova rodada: zerar a contagem de estoque", onclick: async () => { if (!window.confirm("Zerar a contagem? Todo o estoque volta a ficar disponível (as reservas já feitas continuam na lista).")) return; await updateDoc(doc(db, "cantinas", c.id), { reservado: {} }).then(() => aviso("Estoque zerado ✓")).catch(() => aviso("Não foi possível zerar.")); } })] : []),
    ...(c ? [el("button", { className: "btn btn-excluir", textContent: "Excluir cantina", onclick: async () => { if (await confirmarExclusao(`Excluir a cantina "${c.nome}"? As reservas também somem.`)) { await deleteDoc(doc(db, "cantinas", c.id)).catch(() => aviso("Não foi possível excluir.")); fechar(); } } })] : []));
}

// ---------- reservas ----------
const ha = (ts) => { const s = (Date.now() - (ts?.toMillis?.() || Date.now())) / 1000; return s < 90 ? "agora" : s < 3600 ? `há ${Math.round(s / 60)} min` : s < 86400 ? `há ${Math.round(s / 3600)} h` : `há ${Math.round(s / 86400)} d`; };
const ROT = { aguardando: "Aguardando pagamento", confirmado: "Confirmado", retirado: "Entregue", cancelado: "Cancelado" };
function abrirReservas(c) {
  let lista = [], filtro = "aguardando";
  const corpo = el("div", { className: "r-lista" }), abas = el("nav", { className: "seg r-seg" }), resumo = el("div", { className: "r-resumo" }), topo = el("div", { className: "r-topo" });
  const rot = (i) => `${i.qtd}× ${i.nome}${i.sabor ? ` (${i.sabor})` : ""}`;
  const linhasDe = (r) => (r.itens || []).map(rot);
  const ajustarEstoque = (r, sinal) => {
    const inc = {};
    for (const i of r.itens || []) { inc[`reservado.${i.id}`] = (inc[`reservado.${i.id}`] || 0) + sinal * i.qtd; if (i.sid) inc[`reservado.${i.id}_${i.sid}`] = sinal * i.qtd; }
    return updateDoc(doc(db, "cantinas", c.id), Object.fromEntries(Object.entries(inc).map(([k, v]) => [k, increment(v)]))).catch(() => {});
  };
  const mudarStatus = (r, status, extra = {}) => updateDoc(doc(db, "cantinas", c.id, "reservas", r.id), { status, ...extra }).catch(() => aviso("Não foi possível atualizar."));
  const confirmar = async (r) => { await mudarStatus(r, "confirmado", { confirmadoEm: serverTimestamp() }); oferecerWhatsApp({ tipo: "cantina", titulo: c.nome, nome: r.nome, telefone: r.telefone, linhas: linhasDe(r), total: r.total, codigo: r.codigo }); };
  function desenhar() {
    const cont = (s) => lista.filter((r) => r.status === s).length;
    const recebido = lista.filter((r) => r.status === "confirmado" || r.status === "retirado").reduce((t, r) => t + (r.total || 0), 0);
    topo.replaceChildren(el("h3", { textContent: c.nome }), el("p", { className: "sub", textContent: `${brl.format(recebido)} confirmados · ${cont("aguardando")} aguardando pagamento` }));
    abas.replaceChildren(...[["aguardando", "Aguardando"], ["confirmado", "Confirmadas"], ["retirado", "Entregues"], ["todas", "Todas"]].map(([k, n]) => el("button", { className: "seg-btn" + (k === filtro ? " ativo" : ""), onclick: () => { filtro = k; desenhar(); } }, n, ...(k !== "todas" && cont(k) ? [el("em", { textContent: cont(k) })] : []))));
    // o que preparar: itens das reservas já confirmadas e ainda não entregues
    const soma = new Map(); for (const r of lista.filter((x) => x.status === "confirmado")) for (const i of r.itens || []) { const n = `${i.nome}${i.sabor ? ` (${i.sabor})` : ""}`; soma.set(n, (soma.get(n) || 0) + i.qtd); }
    resumo.replaceChildren(...(soma.size ? [el("b", { textContent: "Para preparar" }), el("div", { className: "r-chips" }, ...[...soma].map(([n, q]) => el("span", { textContent: `${q}× ${n}` })))] : []));
    const vis = lista.filter((r) => filtro === "todas" || r.status === filtro);
    corpo.replaceChildren(...(vis.length ? vis.map((r, i) => {
      const acoes = [];
      if (r.status === "aguardando") acoes.push(el("button", { className: "btn btn-primary", textContent: "Confirmar pagamento ✅", onclick: () => confirmar(r) }), el("button", { className: "btn", textContent: "Cancelar", onclick: async () => { await mudarStatus(r, "cancelado"); ajustarEstoque(r, -1); aviso("Reserva cancelada. O estoque foi devolvido."); } }));
      if (r.status === "confirmado") acoes.push(el("button", { className: "btn btn-primary", textContent: "Marcar como entregue", onclick: () => mudarStatus(r, "retirado", { retiradoEm: serverTimestamp() }) }), el("button", { className: "btn", textContent: "Avisar no WhatsApp", onclick: () => oferecerWhatsApp({ tipo: "cantina", titulo: c.nome, nome: r.nome, telefone: r.telefone, linhas: linhasDe(r), total: r.total, codigo: r.codigo }) }), el("button", { className: "btn", textContent: "Voltar p/ aguardando", onclick: () => mudarStatus(r, "aguardando") }));
      if (r.status === "retirado") acoes.push(el("button", { className: "btn", textContent: "Reabrir", onclick: () => mudarStatus(r, "confirmado") }));
      if (r.status === "cancelado") acoes.push(el("button", { className: "btn", textContent: "Reativar", onclick: async () => { await mudarStatus(r, "aguardando"); ajustarEstoque(r, 1); } }), el("button", { className: "btn btn-excluir", textContent: "Excluir", onclick: async () => { if (await confirmarExclusao(`Excluir a reserva de ${r.nome}?`)) deleteDoc(doc(db, "cantinas", c.id, "reservas", r.id)).catch(() => aviso("Não foi possível excluir.")); } }));
      const d = String(r.telefone || "").replace(/\D/g, "");
      const card = el("article", { className: "r-card " + r.status },
        el("div", { className: "r-cab" }, el("div", { className: "r-av", textContent: (r.nome || "?")[0].toUpperCase() }), el("div", { className: "r-quem" }, el("b", { textContent: r.nome }), el("small", {}, `${r.telefone || ""} · ${ha(r.criadoEm)}`)), el("span", { className: "r-st", textContent: ROT[r.status] || r.status })),
        el("ul", { className: "r-itens" }, ...(r.itens || []).map((it) => el("li", {}, el("span", { textContent: rot(it) }), el("em", { textContent: brl.format(it.qtd * it.preco) })))),
        ...(r.obs ? [el("p", { className: "r-obs", textContent: "“" + r.obs + "”" })] : []),
        el("div", { className: "r-rodape" }, el("span", { className: "r-cod", textContent: r.codigo }), el("b", { textContent: brl.format(r.total || 0) }), ...(d ? [el("a", { className: "r-zap", textContent: "Conversar", target: "_blank", rel: "noopener", href: `https://wa.me/${d.length <= 11 ? "55" + d : d}` })] : [])),
        el("div", { className: "r-acoes" }, ...acoes));
      card.style.animationDelay = Math.min(i, 8) * 45 + "ms"; return card;
    }) : [el("div", { className: "vazio-r", textContent: filtro === "aguardando" ? "Nenhuma reserva esperando pagamento. 🎉" : "Nada por aqui ainda." })]));
  }
  abrirFolha(topo, abas, resumo, corpo, el("button", { className: "btn", textContent: "Fechar", onclick: fechar }));
  cancelaRes = onSnapshot(query(collection(db, "cantinas", c.id, "reservas"), orderBy("criadoEm", "desc")), (s) => { lista = s.docs.map((d) => ({ ...d.data(), id: d.id })); desenhar(); }, () => aviso("Sem permissão para ver as reservas."));
}

$("novaCantina").onclick = () => abrirForm(null);
exigirLogin((u) => {
  admin = u.papel === "admin"; desenharLista();
  onSnapshot(query(collection(db, "cantinas"), orderBy("criadoEm", "desc")), (s) => {
    cantinas = s.docs.map((d) => ({ ...d.data(), id: d.id })); desenharLista();
    if (admin) for (const c of cantinas) if (!contagens.has("ouv:" + c.id)) { contagens.set("ouv:" + c.id, 1); onSnapshot(collection(db, "cantinas", c.id, "reservas"), (r) => { contagens.set(c.id, { total: r.size, aguardando: r.docs.filter((x) => x.data().status === "aguardando").length }); desenharLista(); }, () => {}); }
  }, () => { $("listaCantinas").textContent = "Não foi possível carregar as cantinas."; });
});
addEventListener("keydown", (e) => e.key === "Escape" && fechar());
