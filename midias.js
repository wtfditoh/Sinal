// Biblioteca de mídias: filtros, artes e links, com miniatura, envio de imagem, download e "Montar story".
// Logos e Senhas continuam na mesma página (logos.js).
import { auth, db } from "./firebase-config.js";
import { exigirLogin } from "./auth.js";
import { confirmarExclusao } from "./confirm.js";
import { uploadImagemSinal } from "./imgbb-upload.js";
import {
  collection, query, orderBy, onSnapshot, addDoc, deleteDoc, doc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const TIPOS = { filtro: "🎞️ Filtro", arte: "🎨 Arte", foto: "📷 Foto", video: "🎬 Vídeo", pdf: "📕 PDF", doc: "📄 Doc", outro: "🔗 Outro" };
const ICONES = { filtro: "🎞️", arte: "🎨", foto: "📷", video: "🎬", pdf: "📕", doc: "📄", outro: "🔗" };
const TIPOS_IMAGEM = new Set(["filtro", "arte", "foto"]);
const MAX_MB = 4;
let usuario = null, cache = [], filtroTipo = "todos", termo = "";

const $ = (id) => document.getElementById(id);
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fab = $("addBtn");
const somenteLeitura = () => usuario?.papel === "visitante";
const ehImagem = (m) => m.imagem || (TIPOS_IMAGEM.has(m.tipo) && /^https?:\/\/.+(\.(png|jpe?g|webp|gif|avif)(\?|$)|i\.ibb\.co)/i.test(m.link || ""));
const nomeArquivo = (t, ext = "png") => `${(t || "midia").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "midia"}.${ext}`;
const kb = (n) => (n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`);

// ---------- abas: mostra/esconde o painel ----------
function mostrarMidias(ativo) {
  $("painelMidias").style.display = ativo ? "block" : "none";
  $("tabMidias").classList.toggle("active", ativo);
  if (ativo) {
    $("painelLogos").style.display = "none"; $("painelSenhas").style.display = "none";
    $("tabLogos").classList.remove("active"); $("tabSenhas").classList.remove("active");
  }
  if (fab) fab.style.display = ativo ? "none" : "";
}
$("tabMidias").addEventListener("click", () => mostrarMidias(true));
$("tabLogos").addEventListener("click", () => mostrarMidias(false));
$("tabSenhas").addEventListener("click", () => mostrarMidias(false));

// ---------- baixar ----------
// Tenta direto; se o ImgBB não permitir, busca pelo próprio site (função baixar-imagem).
async function buscarBlob(url) {
  try {
    const r = await fetch(url, { mode: "cors" });
    if (!r.ok) throw new Error();
    return await r.blob();
  } catch {
    const token = await auth.currentUser?.getIdToken();
    const r = await fetch(`/.netlify/functions/baixar-imagem?url=${encodeURIComponent(url)}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!r.ok) throw new Error("Não foi possível baixar a imagem.");
    return await r.blob();
  }
}
function salvarBlob(blob, nome) {
  const u = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = u; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 4000);
}
async function baixarItem(m, botao) {
  const antes = botao?.innerHTML;
  if (botao) { botao.disabled = true; botao.textContent = "…"; }
  try {
    const blob = await buscarBlob(m.link);
    salvarBlob(blob, nomeArquivo(m.titulo, (blob.type.split("/")[1] || "png").replace("jpeg", "jpg")));
  } catch (e) {
    window.open(m.link, "_blank", "noopener"); // último recurso: abre a imagem para salvar
  } finally { if (botao) { botao.disabled = false; botao.innerHTML = antes; } }
}

// ---------- nova mídia (enviar imagem ou colar link) ----------
const overlay = document.createElement("div");
overlay.className = "modal-overlay";
overlay.innerHTML = `
  <div class="modal-sheet">
    <div class="modal-title">Nova mídia</div>
    <div class="seg seg-mini" role="tablist">
      <button class="seg-btn active" type="button" data-modo="imagem">🖼️ Enviar imagem</button>
      <button class="seg-btn" type="button" data-modo="link">🔗 Colar link</button>
    </div>
    <form id="midiaForm">
      <div id="mModoImagem">
        <label class="dz" id="mDrop">
          <input id="mArquivo" type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden>
          <div class="dz-vazio"><span class="dz-ico">⬆️</span><b>Toque para escolher a imagem</b><small>PNG, JPG ou WEBP, até ${MAX_MB} MB. Para filtro, use PNG com fundo transparente.</small></div>
          <div class="dz-prev" hidden><div class="dz-img"><img alt=""></div><div class="dz-info"><b id="dzNome"></b><small id="dzTam"></small><span>Trocar imagem</span></div></div>
        </label>
      </div>
      <div class="field" id="mModoLink" hidden><label for="mLink">Link (Drive, YouTube, Canva…)</label><input id="mLink" type="url" placeholder="https://…"><div class="field-hint">PDF: cole o link de compartilhamento do Drive e escolha o tipo 📕 PDF.</div></div>
      <div class="field"><label for="mTitulo">Título</label><input id="mTitulo" required maxlength="80" placeholder="ex: Filtro culto de senhoras"></div>
      <div class="field"><label for="mPasta">Pasta (culto, evento ou projeto)</label><input id="mPasta" maxlength="60" placeholder="ex: Filtros ou Batismo 2026"></div>
      <div class="field"><label for="mTipo">Tipo</label><select id="mTipo">${Object.entries(TIPOS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></div>
      <div class="field"><label for="mTags">Tags (separe por vírgula)</label><input id="mTags" maxlength="80" placeholder="ex: senhoras, story"></div>
      <div class="form-erro" id="mErro" role="alert" hidden></div>
      <div class="modal-actions">
        <button type="button" class="btn" id="mCancelar">Cancelar</button>
        <button type="submit" class="btn btn-primary" id="mSalvar">Salvar</button>
      </div>
    </form>
  </div>`;
document.body.appendChild(overlay);

let modo = "imagem", arquivo = null, tipoMexido = false;
const erro = (t) => { const e = $("mErro"); e.hidden = !t; e.textContent = t || ""; };
function setModo(m) {
  modo = m; erro("");
  overlay.querySelectorAll("[data-modo]").forEach((b) => b.classList.toggle("active", b.dataset.modo === m));
  $("mModoImagem").hidden = m !== "imagem"; $("mModoLink").hidden = m !== "link";
  $("mLink").required = m === "link";
  if (!tipoMexido) $("mTipo").value = m === "imagem" ? "filtro" : "outro";
}
function escolher(f) {
  erro("");
  if (!f) return;
  if (!f.type.startsWith("image/")) return erro("Escolha um arquivo de imagem.");
  if (f.size > MAX_MB * 1048576) return erro(`A imagem tem ${kb(f.size)}. O máximo é ${MAX_MB} MB.`);
  arquivo = f;
  const img = overlay.querySelector(".dz-img img");
  if (img.src.startsWith("blob:")) URL.revokeObjectURL(img.src);
  img.src = URL.createObjectURL(f);
  $("dzNome").textContent = f.name; $("dzTam").textContent = kb(f.size);
  overlay.querySelector(".dz-vazio").hidden = true; overlay.querySelector(".dz-prev").hidden = false;
  if (!$("mTitulo").value.trim()) $("mTitulo").value = f.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").replace(/^./, (c) => c.toUpperCase()).slice(0, 80);
}
function abrirNova() {
  $("midiaForm").reset(); arquivo = null; tipoMexido = false; erro("");
  overlay.querySelector(".dz-vazio").hidden = false; overlay.querySelector(".dz-prev").hidden = true;
  setModo("imagem"); overlay.classList.add("active");
}
const fechar = () => overlay.classList.remove("active");
overlay.addEventListener("click", (e) => { if (e.target === overlay) fechar(); });
$("mCancelar").addEventListener("click", fechar);
$("midiaNovaBtn").addEventListener("click", abrirNova);
overlay.querySelectorAll("[data-modo]").forEach((b) => b.addEventListener("click", () => setModo(b.dataset.modo)));
$("mTipo").addEventListener("change", () => { tipoMexido = true; });
$("mArquivo").addEventListener("change", (e) => escolher(e.target.files[0]));
const drop = $("mDrop");
["dragenter", "dragover"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("sobre"); }));
["dragleave", "drop"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove("sobre"); }));
drop.addEventListener("drop", (e) => escolher(e.dataTransfer.files[0]));

$("midiaForm").addEventListener("submit", async (e) => {
  e.preventDefault(); erro("");
  const botao = $("mSalvar");
  try {
    let link, imagem = false;
    if (modo === "imagem") {
      if (!arquivo) return erro("Escolha a imagem primeiro.");
      botao.disabled = true; botao.textContent = "Enviando imagem…";
      link = (await uploadImagemSinal(arquivo)).data.url; imagem = true;
    } else {
      link = $("mLink").value.trim();
      if (!/^https?:\/\//i.test(link)) return erro("O link precisa começar com http:// ou https://");
      botao.disabled = true; botao.textContent = "Salvando…";
    }
    await addDoc(collection(db, "midias"), {
      titulo: $("mTitulo").value.trim(), link, imagem,
      pasta: $("mPasta").value.trim(), tipo: $("mTipo").value,
      tags: $("mTags").value.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean),
      criadoPor: usuario?.nome || "", criadoEm: serverTimestamp()
    });
    fechar();
  } catch (err) { erro(err?.message || "Não foi possível salvar. Tente de novo."); }
  finally { botao.disabled = false; botao.textContent = "Salvar"; }
});

// ---------- montar story: foto + filtro, direto no celular ----------
function abrirMontar(m) {
  const el = document.createElement("div");
  el.className = "mont"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "Montar story");
  el.innerHTML = `
    <div class="mont-top"><button class="mont-x" type="button" aria-label="Fechar">✕</button><div><b>Montar story</b><small>${esc(m.titulo)}</small></div></div>
    <div class="mont-corpo">
      <div class="mont-palco"><canvas></canvas><div class="mont-vazio"><span>📷</span><b>Escolha uma foto</b><small>Ela aparece aqui com o filtro por cima. Arraste para ajustar e use dois dedos para dar zoom.</small></div></div>
      <div class="mont-zoom" hidden><span>Zoom</span><input type="range" min="100" max="300" value="100" aria-label="Zoom da foto"><button class="btn" type="button" data-a="centro">Centralizar</button></div>
    </div>
    <div class="mont-rodape">
      <label class="btn btn-primary mont-foto">📷 <span>Escolher foto</span><input type="file" accept="image/*" hidden></label>
      <div class="mont-duo"><button class="btn" type="button" data-a="baixar" disabled>⬇ Baixar story</button><button class="btn" type="button" data-a="compartilhar" disabled hidden>Compartilhar</button></div>
      <button class="mont-link" type="button" data-a="filtro">Baixar só o filtro (PNG)</button>
    </div>`;
  document.body.appendChild(el); document.body.classList.add("mont-aberto");
  const q = (s) => el.querySelector(s), canvas = q("canvas"), ctx = canvas.getContext("2d");
  let filtro = null, foto = null, z = 1, ox = 0, oy = 0, W = 1080, H = 1920;
  const fechar = () => { el.remove(); document.body.classList.remove("mont-aberto"); if (filtro?.src) URL.revokeObjectURL(filtro.src); if (foto?.src) URL.revokeObjectURL(foto.src); };
  q(".mont-x").addEventListener("click", fechar);

  function limitar() {
    if (!foto) return;
    const c = Math.max(W / foto.naturalWidth, H / foto.naturalHeight) * z, w = foto.naturalWidth * c, h = foto.naturalHeight * c;
    ox = Math.max(-(w - W) / 2, Math.min((w - W) / 2, ox)); oy = Math.max(-(h - H) / 2, Math.min((h - H) / 2, oy));
  }
  function desenhar() {
    ctx.clearRect(0, 0, W, H);
    if (foto) {
      limitar();
      const c = Math.max(W / foto.naturalWidth, H / foto.naturalHeight) * z, w = foto.naturalWidth * c, h = foto.naturalHeight * c;
      ctx.drawImage(foto, (W - w) / 2 + ox, (H - h) / 2 + oy, w, h);
    } else { ctx.fillStyle = "#ddd6ff"; ctx.fillRect(0, 0, W, H); }
    if (filtro) ctx.drawImage(filtro, 0, 0, W, H);
  }
  const carregar = (blob) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("Não foi possível abrir a imagem.")); i.src = URL.createObjectURL(blob); });

  buscarBlob(m.link).then(carregar).then((img) => {
    filtro = img; const k = Math.min(1, 1920 / img.naturalHeight, 1080 / img.naturalWidth);
    W = Math.round(img.naturalWidth * k); H = Math.round(img.naturalHeight * k);
    canvas.width = W; canvas.height = H; canvas.style.aspectRatio = `${W} / ${H}`; desenhar();
  }).catch((e) => { q(".mont-vazio").innerHTML = `<b>Não consegui abrir o filtro</b><small>${esc(e.message)}</small>`; });

  q(".mont-foto input").addEventListener("change", async (e) => {
    const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    try {
      if (foto?.src) URL.revokeObjectURL(foto.src);
      foto = await carregar(f); z = 1; ox = oy = 0; q("input[type=range]").value = 100;
      q(".mont-vazio").hidden = true; q(".mont-zoom").hidden = false; q(".mont-foto span").textContent = "Trocar foto";
      q('[data-a="baixar"]').disabled = false;
      const cs = q('[data-a="compartilhar"]');
      if (navigator.canShare?.({ files: [new File([""], "a.jpg", { type: "image/jpeg" })] })) { cs.hidden = false; cs.disabled = false; }
      desenhar();
    } catch (err) { alert(err.message); }
  });

  // arrastar (1 dedo) e pinça (2 dedos)
  const dedos = new Map(); let dist0 = 0, z0 = 1;
  canvas.addEventListener("pointerdown", (e) => { if (!foto) return; canvas.setPointerCapture(e.pointerId); dedos.set(e.pointerId, e); if (dedos.size === 2) { const [a, b] = [...dedos.values()]; dist0 = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); z0 = z; } });
  canvas.addEventListener("pointermove", (e) => {
    if (!dedos.has(e.pointerId)) return;
    const ant = dedos.get(e.pointerId), f = W / canvas.getBoundingClientRect().width; dedos.set(e.pointerId, e);
    if (dedos.size === 2) { const [a, b] = [...dedos.values()]; z = Math.max(1, Math.min(3, z0 * Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / dist0)); q("input[type=range]").value = Math.round(z * 100); }
    else { ox += (e.clientX - ant.clientX) * f; oy += (e.clientY - ant.clientY) * f; }
    desenhar();
  });
  ["pointerup", "pointercancel"].forEach((ev) => canvas.addEventListener(ev, (e) => dedos.delete(e.pointerId)));
  canvas.addEventListener("wheel", (e) => { if (!foto) return; e.preventDefault(); z = Math.max(1, Math.min(3, z * Math.exp(-e.deltaY * 0.001))); q("input[type=range]").value = Math.round(z * 100); desenhar(); }, { passive: false });
  q("input[type=range]").addEventListener("input", (e) => { z = e.target.value / 100; desenhar(); });
  q('[data-a="centro"]').addEventListener("click", () => { z = 1; ox = oy = 0; q("input[type=range]").value = 100; desenhar(); });

  const gerar = () => new Promise((ok) => canvas.toBlob(ok, "image/jpeg", 0.95));
  q('[data-a="baixar"]').addEventListener("click", async () => salvarBlob(await gerar(), nomeArquivo(`story ${m.titulo}`, "jpg")));
  q('[data-a="compartilhar"]').addEventListener("click", async () => {
    try { await navigator.share({ files: [new File([await gerar()], nomeArquivo(`story ${m.titulo}`, "jpg"), { type: "image/jpeg" })] }); } catch (e) { /* cancelado */ }
  });
  q('[data-a="filtro"]').addEventListener("click", (e) => baixarItem(m, e.currentTarget));
}

// ---------- detalhes de uma mídia (painel que sobe) ----------
function abrirDetalhe(m) {
  const filtro = m.tipo === "filtro", img = ehImagem(m);
  const el = document.createElement("div");
  el.className = "det-fundo";
  el.innerHTML = `
    <div class="det" role="dialog" aria-modal="true" aria-label="${esc(m.titulo)}">
      <button class="det-x" type="button" aria-label="Fechar">✕</button>
      ${img ? `<div class="det-prev ${filtro ? "retrato" : ""}"><img src="${esc(m.link)}" alt="${esc(m.titulo)}"></div>` : ""}
      <div class="det-info"><span class="det-tipo">${TIPOS[m.tipo] || ""}</span><b>${esc(m.titulo)}</b>
        <small>${m.pasta ? "📁 " + esc(m.pasta) : "Sem pasta"}${(m.tags || []).length ? " · " + m.tags.map((x) => "#" + esc(x)).join(" ") : ""}</small></div>
      <div class="det-acoes">
        ${filtro ? `<button class="btn btn-primary det-grande" type="button" data-a="montar">🎬 Montar story</button>` : ""}
        ${img ? `<button class="btn ${filtro ? "" : "btn-primary det-grande"}" type="button" data-a="baixar">⬇ Baixar${filtro ? " filtro" : ""}</button>` : `<a class="btn btn-primary det-grande" href="${esc(m.link)}" target="_blank" rel="noopener noreferrer">${m.tipo === "pdf" ? "📕 Ler PDF" : "↗ Abrir link"}</a>`}
        ${somenteLeitura() ? "" : `<button class="btn det-del" type="button" data-a="excluir">🗑 Excluir</button>`}
      </div>
    </div>`;
  document.body.appendChild(el); document.body.classList.add("mont-aberto");
  const fechar = () => { el.remove(); document.body.classList.remove("mont-aberto"); document.removeEventListener("keydown", tecla); };
  const tecla = (e) => { if (e.key === "Escape") fechar(); };
  document.addEventListener("keydown", tecla);
  el.addEventListener("click", (e) => { if (e.target === el) fechar(); });
  el.querySelector(".det-x").addEventListener("click", fechar);
  el.querySelector('[data-a="montar"]')?.addEventListener("click", () => { fechar(); abrirMontar(m); });
  el.querySelector('[data-a="baixar"]')?.addEventListener("click", (e) => baixarItem(m, e.currentTarget));
  el.querySelector('[data-a="excluir"]')?.addEventListener("click", async () => {
    if (await confirmarExclusao("Remover essa mídia da biblioteca?")) { await deleteDoc(doc(db, "midias", m.id)); fechar(); }
  });
}

// ---------- lista, em pastas que abrem e fecham ----------
let fechadas = new Set();
try { fechadas = new Set(JSON.parse(localStorage.getItem("sinal_midias_fechadas") || "[]")); } catch (e) {}
const salvarFechadas = () => { try { localStorage.setItem("sinal_midias_fechadas", JSON.stringify([...fechadas])); } catch (e) {} };

const miniatura = (m) => `
  <button class="mcard" type="button" data-abrir="${m.id}" aria-label="Abrir ${esc(m.titulo)}">
    <span class="mthumb ${m.tipo === "filtro" ? "retrato" : ""}">
      <img src="${esc(m.link)}" alt="" loading="lazy" decoding="async">
      <span class="mtag" aria-hidden="true">${ICONES[m.tipo] || ""}</span>
    </span>
    <span class="mtit">${esc(m.titulo)}</span>
  </button>`;
const linha = (m) => `
  <button class="mlinha" type="button" data-abrir="${m.id}">
    <span class="midia-ico ${esc(m.tipo || "outro")}">${ICONES[m.tipo] || "🔗"}</span>
    <span class="mlinha-txt"><b>${esc(m.titulo)}</b><small>${TIPOS[m.tipo] || ""}${(m.tags || []).length ? " · " + m.tags.map((x) => "#" + esc(x)).join(" ") : ""}</small></span>
    <svg class="mseta" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>
  </button>`;
const CHEVRON = '<svg class="mpasta-seta" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';

function render() {
  const filtros = $("midiaFiltros");
  filtros.innerHTML = ["todos", ...Object.keys(TIPOS)].map((k) =>
    `<button class="chip ${filtroTipo === k ? "active" : ""}" data-tipo="${k}" type="button">${k === "todos" ? "Todos" : TIPOS[k]}</button>`).join("");
  filtros.querySelectorAll("[data-tipo]").forEach((b) => b.addEventListener("click", () => { filtroTipo = b.dataset.tipo; render(); }));
  $("midiaNovaBtn").hidden = somenteLeitura();

  const t = termo.toLowerCase();
  const itens = cache.filter((m) => (filtroTipo === "todos" || m.tipo === filtroTipo) && (!t || [m.titulo, m.pasta, ...(m.tags || [])].join(" ").toLowerCase().includes(t)));
  $("emptyStateMidias").style.display = cache.length === 0 ? "block" : "none";
  const lista = $("listaMidias"), recolher = $("midiaRecolher");
  if (!itens.length) {
    $("midiaResumo").textContent = ""; recolher.hidden = true;
    lista.innerHTML = cache.length ? '<div class="x-vazio">Nada encontrado.</div>' : "";
    return;
  }

  const grupos = new Map();
  itens.forEach((m) => { const p = m.pasta || "Sem pasta"; if (!grupos.has(p)) grupos.set(p, []); grupos.get(p).push(m); });
  $("midiaResumo").textContent = `${itens.length} ${itens.length === 1 ? "item" : "itens"} em ${grupos.size} ${grupos.size === 1 ? "pasta" : "pastas"}`;
  recolher.hidden = false;

  lista.innerHTML = [...grupos.entries()].map(([pasta, ms], i) => {
    const imgs = ms.filter(ehImagem), outros = ms.filter((m) => !ehImagem(m));
    const aberta = !!t || !fechadas.has(pasta);
    return `<section class="mpasta ${aberta ? "" : "fechada"}" data-pasta="${esc(pasta)}">
      <button class="mpasta-cab" type="button" aria-expanded="${aberta}" aria-controls="mp${i}">
        <span class="mpasta-ico">${aberta ? "📂" : "📁"}</span>
        <span class="mpasta-nome">${esc(pasta)}</span>
        <span class="mpasta-qtd">${ms.length}</span>${CHEVRON}
      </button>
      <div class="mpasta-corpo" id="mp${i}" ${aberta ? "" : "inert"}><div class="mpasta-in">
        ${imgs.length ? `<div class="mgrid">${imgs.map(miniatura).join("")}</div>` : ""}
        ${outros.length ? `<div class="mlista">${outros.map(linha).join("")}</div>` : ""}
      </div></div>
    </section>`;
  }).join("");

  const achar = (id) => cache.find((m) => m.id === id);
  lista.querySelectorAll("[data-abrir]").forEach((b) => b.addEventListener("click", () => abrirDetalhe(achar(b.dataset.abrir))));
  lista.querySelectorAll(".mpasta-cab").forEach((b) => b.addEventListener("click", () => {
    const sec = b.closest(".mpasta"), fechar = !sec.classList.contains("fechada");
    sec.classList.toggle("fechada", fechar); b.setAttribute("aria-expanded", String(!fechar));
    sec.querySelector(".mpasta-ico").textContent = fechar ? "📁" : "📂";
    sec.querySelector(".mpasta-corpo").toggleAttribute("inert", fechar);
    fechar ? fechadas.add(sec.dataset.pasta) : fechadas.delete(sec.dataset.pasta);
    salvarFechadas(); atualizarRecolher();
  }));
  atualizarRecolher();
}
function atualizarRecolher() {
  const secs = [...document.querySelectorAll("#listaMidias .mpasta")];
  $("midiaRecolher").textContent = secs.length && secs.every((s) => s.classList.contains("fechada")) ? "Abrir tudo" : "Recolher tudo";
}
$("midiaRecolher").addEventListener("click", () => {
  const secs = [...document.querySelectorAll("#listaMidias .mpasta")];
  const fechar = !secs.every((s) => s.classList.contains("fechada"));
  secs.forEach((s) => {
    s.classList.toggle("fechada", fechar); s.querySelector(".mpasta-cab").setAttribute("aria-expanded", String(!fechar));
    s.querySelector(".mpasta-ico").textContent = fechar ? "📁" : "📂"; s.querySelector(".mpasta-corpo").toggleAttribute("inert", fechar);
    fechar ? fechadas.add(s.dataset.pasta) : fechadas.delete(s.dataset.pasta);
  });
  salvarFechadas(); atualizarRecolher();
});
$("midiaBusca").addEventListener("input", (e) => { termo = e.target.value.trim(); render(); });

exigirLogin((u) => {
  usuario = u;
  onSnapshot(query(collection(db, "midias"), orderBy("criadoEm", "desc")), (snap) => {
    cache = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    render();
  }, (e) => console.error("Erro ao carregar mídias:", e));
});
