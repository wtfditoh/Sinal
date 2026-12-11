import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { collection, doc, addDoc, updateDoc, deleteDoc, onSnapshot, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $ = (id) => document.getElementById(id);
const col = collection(db, "louvores");
const limpar = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
const chave = (l) => limpar(l.titulo) + "|" + limpar(l.artista || "");
let lista = [], editando = null;

function desenhar() {
  const q = limpar($("busca").value);
  const achados = lista.filter((l) => limpar(`${l.titulo} ${l.artista || ""} ${l.categoria || ""}`).includes(q))
    .sort((a, b) => a.titulo.localeCompare(b.titulo, "pt-BR"));
  $("louvores").replaceChildren(...achados.map((l) => Object.assign(document.createElement("button"), {
    className: "item",
    textContent: l.titulo + (l.artista ? `\n${l.artista}` : ""),
    onclick: () => abrir(l),
  })));
  if (!achados.length) $("louvores").textContent = lista.length ? "Nenhum louvor encontrado." : "Cadastre o primeiro louvor no formulário acima.";
}

function abrir(l) {
  editando = l?.id || null;
  for (const [campo, valor] of [["titulo", l?.titulo], ["artista", l?.artista], ["categoria", l?.categoria], ["letra", l?.letra], ["imagem", ""]]) $(campo).value = valor || "";
  $("salvar").textContent = editando ? "Salvar alterações" : "Salvar louvor";
  $("excluir").hidden = !editando;
  $("titulo").scrollIntoView({ behavior: "smooth", block: "center" });
}

const falhou = () => alert("Não foi possível salvar. Verifique a conexão e sua permissão.");

$("salvar").onclick = async () => {
  const l = Object.fromEntries(["titulo", "artista", "categoria", "letra"].map((c) => [c, $(c).value.trim()]));
  if (!l.titulo || !l.letra) return alert("Preencha o título e a letra.");
  if (lista.some((x) => x.id !== editando && chave(x) === chave(l))) return alert("Esse louvor já está cadastrado.");
  try {
    if (editando) await updateDoc(doc(col, editando), l);
    else editando = (await addDoc(col, { ...l, criadoEm: serverTimestamp() })).id;
    $("salvar").textContent = "Salvar alterações";
    $("excluir").hidden = false;
    alert("Louvor salvo.");
  } catch { falhou(); }
};
$("novo").onclick = () => abrir(null);
$("excluir").onclick = async () => {
  if (!confirm("Excluir este louvor da biblioteca?")) return;
  try { await deleteDoc(doc(col, editando)); abrir(null); } catch { falhou(); }
};

// TXT: primeira linha é o título; uma linha com --- separa os louvores.
$("arquivo").onchange = async (e) => {
  const arquivo = e.target.files[0];
  if (!arquivo) return;
  const vistos = new Set(lista.map(chave));
  const novos = (await arquivo.text()).replace(/\r/g, "").split(/^\s*---\s*$/m).map((bloco) => {
    const [titulo, ...resto] = bloco.trim().split("\n");
    return { titulo: titulo.trim(), artista: "", categoria: "", letra: resto.join("\n").trim() };
  }).filter((l) => l.titulo && l.letra && !vistos.has(chave(l)) && vistos.add(chave(l)));
  e.target.value = "";
  if (!novos.length) return alert("Nenhum louvor novo no arquivo.");
  if (!confirm(`Importar ${novos.length} louvor(es)?\n\n${novos.map((l) => l.titulo).join("\n")}`)) return;
  try { await Promise.all(novos.map((l) => addDoc(col, { ...l, criadoEm: serverTimestamp() }))); } catch { falhou(); }
};

$("busca").oninput = desenhar;
onAuthStateChanged(auth, (u) => {
  if (!u) return;
  onSnapshot(col, (snap) => {
    lista = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
    desenhar();
  }, () => ($("louvores").textContent = "Sem permissão. Publique as regras do Firestore."));
});
