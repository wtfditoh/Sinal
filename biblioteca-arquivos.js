import { db } from "./firebase-config.js";
import { exigirLogin } from "./auth.js";
import { confirmarExclusao } from "./confirm.js";
import {
  collection, query, orderBy, onSnapshot, addDoc, updateDoc, deleteDoc, doc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $ = (id) => document.getElementById(id);
const esc = (value) => {
  const node = document.createElement("span");
  node.textContent = value == null ? "" : String(value);
  return node.innerHTML;
};
const CATEGORIAS = ["Todos", "Geral", "Cultos", "Eventos", "Departamentos", "Estudos", "Identidade visual"];
const ICONES = { PDF: "▤", Documento: "▧", Planilha: "▦", Apresentação: "▣", Link: "↗", Outro: "◈" };
let usuario = null;
let itens = [];
let categoriaAtiva = "Todos";
let termo = "";
let editandoId = null;

const painelIds = ["painelLogos", "painelMidias", "painelArquivos", "painelSenhas"];
const tabIds = ["tabLogos", "tabMidias", "tabArquivos", "tabSenhas"];

function selecionarAba(id) {
  painelIds.forEach((pid) => { const el = $(pid); if (el) el.style.display = pid === id ? "block" : "none"; });
  tabIds.forEach((tid) => {
    const el = $(tid);
    if (!el) return;
    const ativo = (id === "painelLogos" && tid === "tabLogos") ||
      (id === "painelMidias" && tid === "tabMidias") ||
      (id === "painelArquivos" && tid === "tabArquivos") ||
      (id === "painelSenhas" && tid === "tabSenhas");
    el.classList.toggle("active", ativo);
    el.setAttribute("aria-selected", String(ativo));
  });
  const add = $("addBtn");
  if (add) add.style.display = id === "painelLogos" || id === "painelSenhas" ? "" : "none";
}
$("tabLogos").addEventListener("click", () => selecionarAba("painelLogos"));
$("tabMidias").addEventListener("click", () => selecionarAba("painelMidias"));
$("tabArquivos").addEventListener("click", () => selecionarAba("painelArquivos"));
$("tabSenhas").addEventListener("click", () => selecionarAba("painelSenhas"));

const overlay = $("arquivoModalOverlay");
const form = $("arquivoForm");
const saveButton = $("arquivoSalvar");

function abrirModal(item = null) {
  editandoId = item?.id || null;
  form.reset();
  $("arquivoModalTitle").textContent = item ? "Editar material" : "Adicionar material";
  saveButton.textContent = item ? "Salvar alterações" : "Salvar material";
  $("aTitulo").value = item?.titulo || "";
  $("aLink").value = item?.link || "";
  $("aCategoria").value = item?.categoria || "Geral";
  $("aTipo").value = item?.tipo || "PDF";
  $("aDescricao").value = item?.descricao || "";
  $("aTags").value = (item?.tags || []).join(", ");
  overlay.classList.add("active");
  $("aTitulo").focus();
}
function fecharModal() {
  overlay.classList.remove("active");
  editandoId = null;
}
$("arquivoNovoBtn").addEventListener("click", () => {
  if (usuario?.papel === "visitante") return;
  abrirModal();
});
$("arquivoCancelar").addEventListener("click", fecharModal);
overlay.addEventListener("click", (event) => { if (event.target === overlay) fecharModal(); });

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (usuario?.papel === "visitante") return;
  const link = $("aLink").value.trim();
  if (!/^https?:\/\//i.test(link)) {
    alert("Informe um link válido começando com http:// ou https://.");
    return;
  }
  const payload = {
    titulo: $("aTitulo").value.trim(),
    link,
    categoria: $("aCategoria").value,
    tipo: $("aTipo").value,
    descricao: $("aDescricao").value.trim(),
    tags: $("aTags").value.split(",").map((tag) => tag.trim().toLowerCase()).filter(Boolean).slice(0, 12),
    atualizadoEm: serverTimestamp()
  };
  saveButton.disabled = true;
  saveButton.textContent = "Salvando…";
  try {
    if (editandoId) {
      await updateDoc(doc(db, "biblioteca", editandoId), payload);
    } else {
      await addDoc(collection(db, "biblioteca"), {
        ...payload,
        criadoPor: usuario?.nome || usuario?.uid || "",
        criadoEm: serverTimestamp()
      });
    }
    fecharModal();
  } catch (error) {
    console.error("Erro ao salvar material da biblioteca:", error);
    alert("Não foi possível salvar. Confira sua conexão e as regras do Firestore.");
  } finally {
    saveButton.disabled = false;
    saveButton.textContent = editandoId ? "Salvar alterações" : "Salvar material";
  }
});

function renderCategorias() {
  $("arquivoCategorias").innerHTML = CATEGORIAS.map((categoria) =>
    `<button type="button" class="biblioteca-filter ${categoriaAtiva === categoria ? "active" : ""}" data-categoria="${esc(categoria)}">${esc(categoria)}</button>`
  ).join("");
  $("arquivoCategorias").querySelectorAll("[data-categoria]").forEach((button) => {
    button.addEventListener("click", () => {
      categoriaAtiva = button.dataset.categoria;
      render();
    });
  });
}
function render() {
  renderCategorias();
  const busca = termo.toLocaleLowerCase("pt-BR");
  const filtrados = itens.filter((item) => {
    const texto = [item.titulo, item.categoria, item.tipo, item.descricao, ...(item.tags || [])].join(" ").toLocaleLowerCase("pt-BR");
    return (categoriaAtiva === "Todos" || item.categoria === categoriaAtiva) && (!busca || texto.includes(busca));
  });
  $("bibliotecaTotal").textContent = String(itens.length);
  $("emptyStateArquivos").style.display = itens.length ? "none" : "block";
  if (!itens.length) { $("listaArquivos").innerHTML = ""; return; }
  if (!filtrados.length) {
    $("listaArquivos").innerHTML = '<div class="biblioteca-vazio-filtro">Nenhum material encontrado com esse filtro.</div>';
    return;
  }
  $("listaArquivos").innerHTML = filtrados.map((item) => `
    <article class="arquivo-card">
      <div class="arquivo-icone" aria-hidden="true">${ICONES[item.tipo] || "◈"}</div>
      <div class="arquivo-conteudo">
        <div class="arquivo-meta"><span>${esc(item.categoria || "Geral")}</span><span>${esc(item.tipo || "Arquivo")}</span></div>
        <h3>${esc(item.titulo)}</h3>
        ${item.descricao ? `<p>${esc(item.descricao)}</p>` : ""}
        ${(item.tags || []).length ? `<div class="arquivo-tags">${item.tags.map((tag) => `<span>#${esc(tag)}</span>`).join("")}</div>` : ""}
        <div class="arquivo-acoes">
          <a class="btn btn-primary" href="${esc(item.link)}" target="_blank" rel="noopener noreferrer">Abrir material ↗</a>
          ${usuario?.papel !== "visitante" ? `<button class="btn" type="button" data-editar="${esc(item.id)}">Editar</button><button class="btn btn-excluir" type="button" data-excluir="${esc(item.id)}" aria-label="Excluir ${esc(item.titulo)}">Excluir</button>` : ""}
        </div>
      </div>
    </article>
  `).join("");
  $("listaArquivos").querySelectorAll("[data-editar]").forEach((button) => {
    button.addEventListener("click", () => {
      const item = itens.find((entry) => entry.id === button.dataset.editar);
      if (item) abrirModal(item);
    });
  });
  $("listaArquivos").querySelectorAll("[data-excluir]").forEach((button) => {
    button.addEventListener("click", async () => {
      const id = button.dataset.excluir;
      if (usuario?.papel === "visitante") return;
      if (await confirmarExclusao("Excluir este material da biblioteca?")) {
        try { await deleteDoc(doc(db, "biblioteca", id)); }
        catch (error) { console.error(error); alert("Não foi possível excluir o material."); }
      }
    });
  });
}
$("arquivoBusca").addEventListener("input", (event) => {
  termo = event.target.value.trim();
  render();
});

exigirLogin((u) => {
  usuario = u;
  if (usuario?.papel === "visitante") $("arquivoNovoBtn").hidden = true;
  onSnapshot(query(collection(db, "biblioteca"), orderBy("criadoEm", "desc")), (snapshot) => {
    itens = snapshot.docs.map((snap) => ({ id: snap.id, ...snap.data() }));
    render();
  }, (error) => {
    console.error("Erro ao carregar biblioteca:", error);
    $("listaArquivos").innerHTML = '<div class="biblioteca-vazio-filtro">Não foi possível carregar os materiais. Verifique a conexão e as regras do Firestore.</div>';
  });
});
