// SINAL — peças compartilhadas da Central de Mídia, do app do Líder e da página pública do departamento.
import { db, auth } from "./firebase-config.js";
import { uploadImagemSinal } from "./imgbb-upload.js";
import { chamarFuncao } from "./api.js";
export * from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { doc as ref_, getDoc, collection, addDoc, serverTimestamp, onSnapshot, query, orderBy } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
export { db, auth };

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const STATUS = { aguardando: "Aguardando", visualizado: "Visto", respondido: "Respondido", producao: "Em produção", concluido: "Concluído" };
export const ETAPA = { aguardando: 1, visualizado: 2, respondido: 2, producao: 3, concluido: 4 };
export const TIPOS = [
  { id: "Arte para divulgação", ico: "🎨", dica: "Banner, convite ou post" },
  { id: "Cartaz de programação", ico: "📅", dica: "Programação do mês ou de um evento" },
  { id: "Divulgação de culto", ico: "⛪", dica: "Aviso de culto ou reunião" },
  { id: "Cobertura fotográfica", ico: "📷", dica: "Fotos de um culto ou evento" },
  { id: "Registro de evento", ico: "🎥", dica: "Filmagem de um evento" },
  { id: "Edição de vídeo", ico: "✂️", dica: "Cortar, legendar ou montar um vídeo" },
  { id: "Outros", ico: "✨", dica: "Qualquer outra necessidade" }
];
export const icone = (tipo) => (TIPOS.find((t) => t.id === tipo) || { ico: "📌" }).ico;
export const corValida = (v, padrao = "#5B3DF5") => (/^#[0-9a-fA-F]{6}$/.test(v || "") ? v : padrao);
export function aplicarCores(dep) {
  const raiz = document.documentElement.style, c1 = corValida(dep?.cor);
  raiz.setProperty("--cor", c1); raiz.setProperty("--cor2", corValida(dep?.cor2, c1));
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", c1);
}
// Logo do departamento sempre inteira (nunca cortada). Sem logo, mostra a inicial.
export const temLogo = (d) => /^https:\/\//.test(d?.logo || "");
export const logoDep = (d, classe = "") => `<span class="dp-logo ${classe} ${d?.logoFundo === "cor" ? "clara" : d?.logoFundo === "branco" ? "" : "auto"}" style="--logo-cor:${corValida(d?.cor)}">${temLogo(d) ? `<img src="${esc(d.logo)}" alt="Logo ${esc(d.nome)}">` : `<b>${esc((d?.nome || "?").trim().charAt(0).toUpperCase())}</b>`}</span>`;
// Logo clara com fundo transparente (ex.: toda branca) some no branco: detecta e usa a cor do departamento.
const tons = new Map();
function logoClara(url) {
  if (!tons.has(url)) tons.set(url, new Promise((ok) => {
    const img = new Image(); img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const c = document.createElement("canvas"); c.width = c.height = 64;
        const x = c.getContext("2d"); x.drawImage(img, 0, 0, 64, 64);
        const p = x.getImageData(0, 0, 64, 64).data; let cheios = 0, claros = 0;
        for (let i = 0; i < p.length; i += 4) if (p[i + 3] > 128) { cheios++; if (0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2] > 215) claros++; }
        ok(cheios > 0 && cheios < 64 * 64 * 0.95 && claros / cheios > 0.8);
      } catch { ok(false); }
    };
    img.onerror = () => ok(false); img.src = url;
  }));
  return tons.get(url);
}
document.addEventListener("load", (e) => {
  const caixa = e.target.closest?.(".dp-logo.auto");
  if (caixa) logoClara(e.target.src).then((clara) => caixa.classList.toggle("clara", clara));
}, true);
export const primeiroNome = (n) => String(n || "").trim().split(/\s+/)[0] || "";
export const mascaraData = (iso) => (iso ? String(iso).split("-").reverse().join("/") : "");

export function quando(ts) {
  if (!ts?.toDate) return "agora";
  const d = ts.toDate(), seg = (Date.now() - d.getTime()) / 1000;
  if (seg < 60) return "agora";
  if (seg < 3600) return `há ${Math.floor(seg / 60)} min`;
  if (seg < 86400) return `há ${Math.floor(seg / 3600)} h`;
  if (seg < 172800) return "ontem";
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}
export function toast(texto, ms = 2600) {
  const t = document.createElement("div"); t.className = "dp-toast"; t.setAttribute("role", "status"); t.textContent = texto;
  document.body.appendChild(t); setTimeout(() => t.remove(), ms);
}

// ---------- janela que sobe ----------
export function abrirSheet({ titulo, html, aoFechar }) {
  const el = document.createElement("div"); el.className = "dp-fundo";
  el.innerHTML = `<div class="dp-sheet" role="dialog" aria-modal="true" aria-label="${esc(titulo)}"><div class="dp-sheet-cab"><h2>${esc(titulo)}</h2><button class="dp-sheet-x" type="button" aria-label="Fechar">✕</button></div><div class="dp-sheet-corpo">${html}</div></div>`;
  document.body.appendChild(el); document.body.classList.add("dp-travado");
  const fechar = () => { el.remove(); document.body.classList.remove("dp-travado"); document.removeEventListener("keydown", tecla); aoFechar?.(); };
  const tecla = (e) => { if (e.key === "Escape") fechar(); };
  document.addEventListener("keydown", tecla);
  el.addEventListener("pointerdown", (e) => { el.dataset.fora = e.target === el ? "1" : ""; });
  el.addEventListener("click", (e) => { if (e.target === el && el.dataset.fora) fechar(); });
  $(".dp-sheet-x", el).onclick = fechar;
  return { el, corpo: $(".dp-sheet-corpo", el), fechar };
}

// ---------- instalar o app ----------
export const app = {
  get instalado() { return matchMedia("(display-mode: standalone)").matches || navigator.standalone === true; },
  get podeInstalar() { return !!window.__convite; },
  async instalar() {
    const c = window.__convite; if (!c) return false;
    c.prompt(); const r = await c.userChoice.catch(() => ({})); window.__convite = null; return r.outcome === "accepted";
  },
  ajudaHtml() {
    const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua), dentro = /FBAN|FBAV|Instagram|; wv\)/.test(ua);
    const dica = `<div class="dp-aviso">Abriu este link pelo WhatsApp? Ele abre num navegador "por dentro" que não instala apps. Toque nos <b>três pontinhos</b> (ou no ícone de bússola) e escolha <b>${ios ? "Abrir no Safari" : "Abrir no Chrome"}</b>.${dentro ? " <b>Você está nesse tipo de navegador agora.</b>" : ""}</div>`;
    const passos = ios
      ? ["Abra esta página no <b>Safari</b>.", "Toque no botão <b>Compartilhar</b> (o quadrado com a seta para cima).", "Role e toque em <b>Adicionar à Tela de Início</b>.", "Toque em <b>Adicionar</b>. O ícone do SINAL Líder aparece no celular."]
      : ["Abra esta página no <b>Chrome</b>.", "Toque nos <b>três pontinhos</b> no canto de cima.", "Toque em <b>Instalar app</b> (ou <b>Adicionar à tela inicial</b>).", "Confirme. O ícone do SINAL Líder aparece no celular."];
    return `${dica}<ol style="margin:0;padding-left:22px;display:grid;gap:10px;line-height:1.5">${passos.map((p) => `<li>${p}</li>`).join("")}</ol>`;
  }
};

// ---------- resumo do pedido ----------
export function resumo(p) {
  const det = String(p.detalhes || "").split("\n"), legendas = [], extras = [], soltas = [];
  for (const l of det) { const m = l.match(/^([^:]{2,60}): (.+)$/); if (!m) soltas.push(l); else if (/^Foto \d$/.test(m[1])) legendas.push(m[2]); else extras.push([m[1], m[2]]); }
  const linhas = [["Tipo", p.tipo], ["Quando", [mascaraData(p.data), p.hora && `às ${p.hora}`].filter(Boolean).join(" ")], ["Onde", p.local], ["Texto na arte", p.texto], ...extras, ["Detalhes", soltas.join("\n").trim()]].filter(([, v]) => v);
  const link = /^https?:\/\//.test(p.link || "") ? `<div><dt>Link</dt><dd><a href="${esc(p.link)}" target="_blank" rel="noopener">${esc(p.link)}</a></dd></div>` : "";
  const fotos = (p.imagens || []).filter((u) => /^https:\/\//.test(u)).map((u, n) => `<a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="${esc(legendas[n] || "Foto enviada")}" loading="lazy">${legendas[n] ? `<small>${esc(legendas[n])}</small>` : ""}</a>`).join("");
  return `<dl class="dp-dl">${linhas.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}${link}</dl>${fotos ? `<div class="dp-fotos">${fotos}</div>` : ""}`;
}
export const recentes = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.criadoEm?.seconds || 9e9) - (a.criadoEm?.seconds || 9e9));
export function zap(texto, fone = "") {
  let n = String(fone).replace(/\D/g, "");
  if (n.length === 10 || n.length === 11) n = "55" + n;
  const url = `https://wa.me/${n}?text=${encodeURIComponent(texto)}`;
  if (!window.open(url, "_blank", "noopener")) location.href = url;
}
// avisa a equipe de Mídia (push). Falhar aqui nunca atrapalha o pedido.
export const avisarMidia = (pedidoId, tipo) => chamarFuncao("notificar-midia", { pedidoId, tipo }).catch(() => {});
export const avisarMidiaEvento = (pedidoId) => chamarFuncao("notificar-midia-evento", { pedidoId }).catch(() => {});
export const avisarMidiaRotina = (tipo, itemId) => chamarFuncao("notificar-midia-rotina", { tipo, itemId }).catch(() => {});

// ---------- conversa do pedido ----------
export function conversa(el, id, eu, aoEnviar) {
  el.innerHTML = `<h2>💬 Conversa</h2><div class="dp-msgs" aria-live="polite"></div><form class="dp-compor"><textarea name="t" maxlength="1000" rows="1" required placeholder="Escreva uma mensagem" aria-label="Mensagem"></textarea><button aria-label="Enviar mensagem">➤</button></form>`;
  const c = collection(db, "pedidosDep", id, "msgs"), f = $("form", el), lista = $(".dp-msgs", el), campo = f.elements.t, botao = $("button", f);
  campo.addEventListener("input", () => { campo.style.height = "auto"; campo.style.height = Math.min(120, campo.scrollHeight) + "px"; });
  f.onsubmit = async (e) => {
    e.preventDefault();
    const texto = campo.value.trim(); if (!texto) return;
    botao.disabled = true; campo.value = ""; campo.style.height = "auto";
    try { await addDoc(c, { texto, de: eu, em: serverTimestamp() }); aoEnviar?.(); }
    catch { campo.value = texto; toast("Mensagem não enviada. Confira a internet."); }
    botao.disabled = false; campo.focus();
  };
  return onSnapshot(query(c, orderBy("em")), (s) => {
    lista.innerHTML = s.docs.map((d) => { const m = d.data(), meu = m.de === eu; return `<div class="dp-msg ${meu ? "eu" : ""}"><small>${meu ? "Você" : m.de === "midia" ? "Equipe de Mídia" : "Liderança"} · ${quando(m.em)}</small>${esc(m.texto)}</div>`; }).join("")
      || `<div class="dp-vazio" style="padding:18px"><b>Nenhuma mensagem ainda</b><p style="margin:0">Escreva abaixo para tirar uma dúvida.</p></div>`;
    lista.scrollTop = lista.scrollHeight;
  });
}

// ---------- assistente de novo pedido ----------
// Um formulário por tipo de pedido. Passo: [id, pergunta, campos]. Campo: [chave, rótulo, tipo, opções]. tipo "foto" pede a imagem no próprio passo.
const QUANDO = ["quando", "Quando vai ser?", [["data", "Data", "date"], ["hora", "Horário", "time"], ["local", "Local"]]];
const NOME = (p) => ["titulo", p, [["titulo", "Nome"]]];
const REF = ["referencia", "Tem alguma referência?", [["estilo", "Cores ou estilo que você quer", "area"], ["link", "Link de referência", "url"], ["f_ref", "Imagem de referência", "foto"]]];
const FLUXOS = {
  "Arte para divulgação": [NOME("O que vamos divulgar?"), ["formato", "Que arte você precisa?", [["formato", "Formato", "op", ["Post do feed", "Story", "Telão", "Impresso"]], ["prazo_arte", "Precisa receber até", "date"]]], QUANDO, ["texto", "O que escrever na arte?", [["texto", "Texto na arte", "area"]]], ["pessoa", "Alguém vai aparecer na arte?", [["pessoa", "Nome e função"], ["f_pessoa", "Foto da pessoa", "foto"]]], REF],
  "Cartaz de programação": [NOME("Qual é a programação?"), ["periodo", "Que datas entram no cartaz?", [["agenda", "Uma linha por dia: data, horário e atividade", "area"], ["local", "Local"]]], ["formato", "Onde vai ser usado?", [["formato", "Formato", "op", ["WhatsApp e redes", "Telão", "Impresso"]]]], REF],
  "Divulgação de culto": [NOME("Qual é o culto?"), QUANDO, ["pregador", "Quem vai pregar?", [["pregador", "Nome de quem prega"], ["f_pregador", "Foto de quem prega", "foto"]]], ["tema", "Qual é o tema?", [["tema", "Tema"], ["versiculo", "Versículo"]]], ["louvor", "Quem vai ministrar o louvor?", [["louvor", "Cantor ou grupo"], ["f_louvor", "Foto do louvor", "foto"]]], ["especial", "Vai ter algo especial?", [["especial", "Santa Ceia, batismo, convidado…", "area"]]]],
  "Cobertura fotográfica": [NOME("O que vamos fotografar?"), QUANDO, ["momentos", "O que não pode faltar nas fotos?", [["momentos", "Momentos e pessoas importantes", "area"], ["contato", "Quem procurar no dia"]]]],
  "Registro de evento": [NOME("O que vamos filmar?"), QUANDO, ["video", "Como vai ser a filmagem?", [["entrega", "O que entregar", "op", ["Evento completo", "Resumo curto", "Reels"]], ["momentos", "Momentos que não podem faltar", "area"], ["contato", "Quem procurar no dia"]]]],
  "Edição de vídeo": [NOME("Que vídeo é esse?"), ["material", "Onde está o material?", [["link", "Link dos vídeos (Drive, YouTube…)", "url"]]], ["edicao", "O que fazer no vídeo?", [["formato", "Formato", "op", ["Reels em pé", "YouTube deitado", "Telão"]], ["edicao", "Cortes, legendas, música", "area"], ["duracao", "Duração desejada"], ["prazo_arte", "Precisa receber até", "date"]]]],
  "Outros": [NOME("Dê um nome ao pedido"), ["explique", "O que você precisa?", [["explique", "Explique", "area"]]], QUANDO, REF]
};
const DIRETOS = ["titulo", "data", "hora", "local", "texto", "link"];
const MAXIMO = { titulo: 120, data: 10, hora: 5, local: 120, texto: 1000, link: 500 };
const CAMPOS_DE = (tipo) => (FLUXOS[tipo] || []).flatMap(([id, , cs]) => cs.map((c) => [...c, id]));
const hoje = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

// abre/gira a foto do jeito certo e reduz para 1600 px (bem mais leve para enviar)
async function reduzir(arquivo) {
  const img = await createImageBitmap(arquivo, { imageOrientation: "from-image" }), r = Math.min(1, 1600 / Math.max(img.width, img.height));
  const c = document.createElement("canvas"); c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); img.close?.();
  return new File([await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.86))], "foto.jpg", { type: "image/jpeg" });
}

// aoFechar(enviado, protocolo). Guarda rascunho no aparelho, então fechar sem querer não perde nada.
export function formulario(slug, comFotos, aoFechar) {
  const chave = `sinal_rascunho_pedido_${slug}`;
  const d = { dep: slug, tipo: "", v: {}, fotos: [] };
  let i = 0, restaurado = false, ocupado = false, fechado = false, aviso = "", salvar;
  try { const r = JSON.parse(localStorage.getItem(chave) || "null"); if (r?.d?.tipo && r.d.v) { Object.assign(d, r.d, { fotos: [] }); i = r.i || 0; restaurado = true; } } catch {}
  let prazo = 7;
  getDoc(ref_(db, "configuracoes", "departamentos")).then((s) => { prazo = s.data()?.prazoDias ?? 7; }).catch(() => {});
  const emCima = () => prazo > 0 && d.v.data && (new Date(`${d.v.data}T00:00`) - new Date(`${hoje()}T00:00`)) / 86400000 < prazo;
  const alerta = () => `<p class="dp-aviso" data-prazo ${emCima() ? "" : "hidden"}>Está em cima da hora: a Mídia pede pelo menos ${prazo} ${prazo === 1 ? "dia" : "dias"} de antecedência. Você pode enviar, mas talvez não dê tempo.</p>`;
  const guardar = () => { clearTimeout(salvar); salvar = setTimeout(() => { try { const { fotos, ...resto } = d; localStorage.setItem(chave, JSON.stringify({ d: resto, i })); } catch {} }, 250); };
  const limpar = () => { try { localStorage.removeItem(chave); } catch {} };
  const passos = () => [["tipo", "O que você precisa?"], ...(FLUXOS[d.tipo] || []).map(([id, p, cs]) => [id, p, cs.filter((c) => comFotos || c[2] !== "foto")]), ["revisar", "Confira se está certo"]];
  const subindo = () => d.fotos.some((f) => f.pct < 100 && !f.erro);

  const el = document.createElement("div"); el.className = "wz"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "Novo pedido");
  document.body.appendChild(el); document.body.classList.add("dp-travado");
  i = Math.min(i, passos().length - 1);
  const estado = { wz: Date.now() }; history.pushState(estado, "");
  const aoVoltar = () => encerrar(false, true); addEventListener("popstate", aoVoltar);
  function encerrar(enviado, viaVoltar, protocolo) {
    if (fechado) return; fechado = true; clearTimeout(salvar);
    removeEventListener("popstate", aoVoltar); el.remove(); document.body.classList.remove("dp-travado");
    d.fotos.forEach((f) => f.local && URL.revokeObjectURL(f.local));
    if (!viaVoltar && history.state?.wz === estado.wz) history.back();
    aoFechar?.(enviado, protocolo);
  }

  const miniatura = (f) => `<div class="wz-foto"><img src="${esc(f.local)}" alt="${esc(f.de)}">${f.erro ? `<span class="pct">Falhou</span>` : f.pct < 100 ? `<span class="pct">${f.pct}%</span>` : ""}<button type="button" data-tirar="${f.k}" aria-label="Tirar foto">✕</button></div>`;
  function campo([k, rotulo, tipo = "text", ops]) {
    const v = esc(d.v[k] || ""), max = MAXIMO[k] || 300;
    if (tipo === "op") return `<div class="dp-campo"><span>${rotulo}</span><div class="dp-chips">${ops.map((o) => `<button type="button" data-k="${k}" data-op="${esc(o)}" class="${d.v[k] === o ? "on" : ""}">${o}</button>`).join("")}</div></div>`;
    if (tipo === "foto") { const f = d.fotos.find((x) => x.k === k); return `<div class="dp-campo"><span>${rotulo}</span><div class="wz-fotos">${f ? miniatura(f) : d.fotos.length < 3 ? `<label class="wz-add"><span>＋</span>Adicionar<input type="file" accept="image/*" data-foto="${k}" data-de="${esc(rotulo)}" hidden></label>` : "<small>Limite de 3 fotos atingido.</small>"}</div></div>`; }
    return `<label class="dp-campo"><span>${rotulo}</span>${tipo === "area" ? `<textarea name="${k}" maxlength="${max}">${v}</textarea>` : `<input type="${tipo}" name="${k}" maxlength="${max}" value="${v}"${k === "data" ? ` min="${hoje()}"` : ""}>`}</label>`;
  }
  const preenchidos = () => CAMPOS_DE(d.tipo).filter(([k, , t]) => t !== "foto" && String(d.v[k] || "").trim());
  const mostrar = (k, t) => (t === "date" ? mascaraData(d.v[k]) : d.v[k].trim());
  function corpo([k, pergunta, campos]) {
    let h;
    if (k === "tipo") h = `<div class="wz-opcoes">${TIPOS.map((t) => `<button type="button" class="wz-op ${d.tipo === t.id ? "on" : ""}" data-tipo="${esc(t.id)}"><i>${t.ico}</i><span><b>${t.id}</b><small>${t.dica}</small></span></button>`).join("")}</div>`;
    else if (k === "revisar") h = `${alerta()}<div class="wz-resumo"><button type="button" data-ir="tipo"><small>Tipo</small><span>${esc(d.tipo)}</span><em>Mudar</em></button>${preenchidos().map(([c, r, t, , p]) => `<button type="button" data-ir="${p}"><small>${r}</small><span>${esc(mostrar(c, t))}</span><em>Mudar</em></button>`).join("")}<div class="wz-fotos">${d.fotos.map(miniatura).join("")}</div></div>`;
    else h = `<p class="wz-ajuda">Se não souber algum, pode deixar em branco.</p>${campos.map(campo).join("")}${k === "quando" ? alerta() : ""}`;
    return `<h2>${pergunta}</h2>${h}${aviso ? `<p class="dp-erro" role="alert">${esc(aviso)}</p>` : ""}`;
  }
  function tela() {
    const lista = passos(), [k] = lista[i];
    el.innerHTML = `<div class="wz-topo"><div class="wz-nav"><button class="wz-x" type="button" data-sair aria-label="Fechar">✕</button><span class="wz-passo">Passo ${i + 1} de ${lista.length}</span>${restaurado ? `<button class="wz-rascunho" type="button" data-novo>Começar de novo</button>` : ""}</div><div class="wz-prog">${lista.map((_, n) => `<i class="${n <= i ? "on" : ""}"></i>`).join("")}</div></div><div class="wz-corpo"><div>${corpo(lista[i])}</div></div>${k === "tipo" ? "" : `<div class="wz-rodape"><button class="dp-btn contorno" type="button" data-voltar>Voltar</button><button class="dp-btn" type="button" data-continuar ${ocupado || subindo() ? "disabled" : ""}>${k === "revisar" ? (ocupado ? "Enviando…" : "✅ Enviar pedido") : subindo() ? "Enviando fotos…" : "Continuar"}</button></div>`}`;
    aviso = ""; $(".wz-corpo", el).scrollTop = 0;
  }
  function avancar(para) { i = para ?? i + 1; restaurado = false; guardar(); tela(); }
  async function enviar() {
    if (ocupado || subindo()) return; ocupado = true; tela();
    try {
      const tem = new Set(CAMPOS_DE(d.tipo).map(([k]) => k));
      const txt = (k) => (tem.has(k) ? String(d.v[k] || "").trim().slice(0, MAXIMO[k]) : "");
      let link = txt("link"); if (link && !/^https?:\/\//i.test(link)) link = "https://" + link;
      const fotos = d.fotos.filter((f) => f.url).slice(0, 3);
      const detalhes = [...preenchidos().filter(([k]) => !DIRETOS.includes(k)).map(([k, r, t]) => `${r}: ${mostrar(k, t).replace(/\n+/g, t === "area" ? " / " : " ")}`), ...fotos.map((f, n) => `Foto ${n + 1}: ${f.de}`)].join("\n").slice(0, 2000);
      const doc = { dep: slug, tipo: d.tipo.slice(0, 40), titulo: txt("titulo"), data: txt("data"), hora: txt("hora"), local: txt("local"), texto: txt("texto"), detalhes, link: link.slice(0, 500), imagens: fotos.map((f) => f.url), status: "aguardando", criadoEm: serverTimestamp() };
      const ref = await addDoc(collection(db, "pedidosDep"), doc);
      avisarMidia(ref.id, "pedido"); limpar(); ocupado = false; concluido(ref.id);
    } catch (e) { ocupado = false; aviso = e?.code === "permission-denied" ? "Esse departamento não está recebendo pedidos agora. Fale com a Mídia." : "Não foi possível enviar. Confira a internet e tente de novo."; tela(); }
  }
  function concluido(id) {
    const prot = id.slice(0, 6).toUpperCase();
    el.innerHTML = `<div class="wz-corpo"><div class="wz-feito"><span class="big">🎉</span><h2>Pedido enviado!</h2><p>A equipe de Mídia já recebeu e vai responder por aqui.</p><span class="prot">${prot}</span><div style="width:100%;display:grid;gap:10px;margin-top:8px"><button class="dp-btn" data-fim type="button">Concluir</button><button class="dp-btn sec" data-outro type="button">Fazer outro pedido</button></div></div></div>`;
    $("[data-fim]", el).onclick = () => encerrar(true, false, prot);
    $("[data-outro]", el).onclick = () => { d.v = {}; d.tipo = ""; d.fotos = []; i = 0; tela(); };
  }
  el.addEventListener("input", (e) => { if (e.target.name) { d.v[e.target.name] = e.target.value; guardar(); const a = $("[data-prazo]", el); if (a && e.target.name === "data") a.hidden = !emCima(); } });
  el.addEventListener("change", async (e) => {
    const { foto, de } = e.target.dataset, a = e.target.files?.[0];
    if (!foto || !a) return;
    const f = { k: foto, de, local: URL.createObjectURL(a), pct: 0 }; d.fotos.push(f); tela();
    try { const u = await uploadImagemSinal(await reduzir(a), (p) => { f.pct = Math.min(99, Math.round(p * 100)); }); f.url = u.data.url; f.pct = 100; }
    catch { f.erro = true; f.pct = 100; aviso = "Uma foto não foi enviada. Toque no ✕ e tente de novo."; }
    if (!fechado) tela();
  });
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return; const ds = b.dataset;
    if ("sair" in ds) return encerrar(false, false);
    if ("novo" in ds) { if (!confirm("Apagar o que você já escreveu e começar de novo?")) return; d.v = {}; d.tipo = ""; d.fotos = []; limpar(); restaurado = false; return avancar(0); }
    if (ds.tipo) { if (d.tipo !== ds.tipo) d.fotos = []; d.tipo = ds.tipo; return avancar(); }
    if (ds.op) { d.v[ds.k] = d.v[ds.k] === ds.op ? "" : ds.op; guardar(); return tela(); }
    if (ds.tirar) { const [f] = d.fotos.splice(d.fotos.findIndex((x) => x.k === ds.tirar), 1); if (f?.local) URL.revokeObjectURL(f.local); return tela(); }
    if (ds.ir) { const n = passos().findIndex(([k]) => k === ds.ir); return avancar(n < 0 ? 0 : n); }
    if ("voltar" in ds) return i ? avancar(i - 1) : encerrar(false, false);
    if ("continuar" in ds) {
      const k = passos()[i][0];
      if (k === "titulo" && (d.v.titulo || "").trim().length < 2) { aviso = "Escreva o nome para continuar."; return tela(); }
      return k === "revisar" ? enviar() : avancar();
    }
  });
  tela();
  return { fechar: () => encerrar(false, false) };
}
