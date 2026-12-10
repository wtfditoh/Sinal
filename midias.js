// Biblioteca de mídia: links organizados por pasta (ex: "Culto 14/09", "Batismo"), tipo e tags.
// Logos e Senhas continuam na mesma página (logos.js).
import { db } from "./firebase-config.js";
import { exigirLogin } from "./auth.js";
import { confirmarExclusao } from "./confirm.js";
import {
  collection, query, orderBy, onSnapshot, addDoc, deleteDoc, doc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const TIPOS = { foto: "📷 Foto", video: "🎬 Vídeo", arte: "🎨 Arte", pdf: "📕 PDF", doc: "📄 Doc", outro: "🔗 Outro" };
const ICONES = { foto: "📷", video: "🎬", arte: "🎨", pdf: "📕", doc: "📄", outro: "🔗" };
let usuario = null, cache = [], filtroTipo = "todos", termo = "";

const $ = (id) => document.getElementById(id);
const esc = (t) => { const d = document.createElement("div"); d.textContent = t ?? ""; return d.innerHTML; };
const fab = $("addBtn");

// ---- abas: mostra/esconde o painel de mídias ----
function mostrarMidias(ativo) {
  $("painelMidias").style.display = ativo ? "block" : "none";
  $("tabMidias").classList.toggle("active", ativo);
  if (ativo) {
    $("painelLogos").style.display = "none";
    $("painelSenhas").style.display = "none";
    $("tabLogos").classList.remove("active");
    $("tabSenhas").classList.remove("active");
  }
  if (fab) fab.style.display = ativo ? "none" : "";
}
$("tabMidias").addEventListener("click", () => mostrarMidias(true));
$("tabLogos").addEventListener("click", () => mostrarMidias(false));
$("tabSenhas").addEventListener("click", () => mostrarMidias(false));

// ---- modal ----
const overlay = document.createElement("div");
overlay.className = "modal-overlay";
overlay.innerHTML = `
  <div class="modal-sheet">
    <div class="modal-title">Nova mídia</div>
    <form id="midiaForm">
      <div class="field"><label>Título</label><input id="mTitulo" required maxlength="80" placeholder="ex: Fotos do culto de jovens"></div>
      <div class="field"><label>Link (Drive, YouTube, Canva…)</label><input data-aceita-imagem id="mLink" type="url" required placeholder="Link do Drive ou envie uma imagem"><div class="field-hint">PDF: cole o link de compartilhamento do Drive (“qualquer pessoa com o link”) e escolha o tipo 📕 PDF.</div></div>
      <div class="field"><label>Pasta (culto, evento ou projeto)</label><input id="mPasta" maxlength="60" placeholder="ex: Culto 14/09 ou Batismo 2026"></div>
      <div class="field"><label>Tipo</label>
        <select id="mTipo">
          ${Object.entries(TIPOS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}
        </select></div>
      <div class="field"><label>Tags (separe por vírgula)</label><input id="mTags" maxlength="80" placeholder="ex: jovens, louvor"></div>
      <div class="modal-actions">
        <button type="button" class="btn" id="mCancelar">Cancelar</button>
        <button type="submit" class="btn btn-primary">Salvar</button>
      </div>
    </form>
  </div>`;
document.body.appendChild(overlay);
overlay.addEventListener("click", (e) => { if (e.target === overlay) overlay.classList.remove("active"); });
$("mCancelar").addEventListener("click", () => overlay.classList.remove("active"));
$("midiaNovaBtn").addEventListener("click", () => { $("midiaForm").reset(); overlay.classList.add("active"); });

$("midiaForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const link = $("mLink").value.trim();
  if (!/^https?:\/\//i.test(link)) { alert("O link precisa começar com http:// ou https://"); return; }
  await addDoc(collection(db, "midias"), {
    titulo: $("mTitulo").value.trim(),
    link,
    pasta: $("mPasta").value.trim(),
    tipo: $("mTipo").value,
    tags: $("mTags").value.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean),
    criadoPor: usuario?.nome || "",
    criadoEm: serverTimestamp()
  });
  overlay.classList.remove("active");
});

// ---- lista ----
function render() {
  const filtros = $("midiaFiltros");
  filtros.innerHTML = ["todos", ...Object.keys(TIPOS)].map((k) =>
    `<button class="chip ${filtroTipo === k ? "active" : ""}" data-tipo="${k}" type="button">${k === "todos" ? "Todos" : TIPOS[k]}</button>`).join("");
  filtros.querySelectorAll("[data-tipo]").forEach((b) => b.addEventListener("click", () => { filtroTipo = b.dataset.tipo; render(); }));

  const t = termo.toLowerCase();
  const itens = cache.filter((m) =>
    (filtroTipo === "todos" || m.tipo === filtroTipo) &&
    (!t || [m.titulo, m.pasta, ...(m.tags || [])].join(" ").toLowerCase().includes(t)));

  $("emptyStateMidias").style.display = cache.length === 0 ? "block" : "none";
  const lista = $("listaMidias");
  if (cache.length && !itens.length) { lista.innerHTML = '<div class="x-vazio">Nada encontrado.</div>'; return; }

  // agrupa por pasta
  const grupos = new Map();
  itens.forEach((m) => { const p = m.pasta || "Sem pasta"; if (!grupos.has(p)) grupos.set(p, []); grupos.get(p).push(m); });
  lista.innerHTML = [...grupos.entries()].map(([pasta, ms]) => `
    <div class="x-titulo">📁 ${esc(pasta)}</div>
    <div class="x-card">${ms.map((m) => `
      <div class="x-linha midia-linha">
        <span class="midia-ico ${esc(m.tipo || "outro")}">${ICONES[m.tipo] || "🔗"}</span>
        <div class="grow">
          <div class="midia-titulo">${esc(m.titulo)}</div>
          <div class="midia-meta">${TIPOS[m.tipo] || ""}${(m.tags || []).length ? " · " + m.tags.map((x) => "#" + esc(x)).join(" ") : ""}</div>
        </div>
        <a class="btn midia-abrir" href="${esc(m.link)}" target="_blank" rel="noopener noreferrer">${m.tipo === "pdf" ? "Ler" : "Abrir"}</a>
        <button class="btn btn-excluir" data-del="${m.id}" title="Excluir" aria-label="Excluir">✕</button>
      </div>`).join("")}</div>`).join("");

  lista.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", async () => {
    if (usuario?.papel === "visitante") return;
    if (await confirmarExclusao("Remover essa mídia da biblioteca?")) await deleteDoc(doc(db, "midias", b.dataset.del));
  }));
}
$("midiaBusca").addEventListener("input", (e) => { termo = e.target.value.trim(); render(); });

exigirLogin((u) => {
  usuario = u;
  onSnapshot(query(collection(db, "midias"), orderBy("criadoEm", "desc")), (snap) => {
    cache = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    render();
  }, (e) => console.error("Erro ao carregar mídias:", e));
});
