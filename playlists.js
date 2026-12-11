import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { collection, doc, addDoc, updateDoc, deleteDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { mudar, montar } from "./controle.js";

const $ = (id) => document.getElementById(id);
const col = collection(db, "playlists");
const el = (tag, props) => Object.assign(document.createElement(tag), props);
let salvas = [], itens = [], aberta = null;

function desenhar() {
  $("itens").replaceChildren(...itens.map((item, i) => {
    const linha = el("div", { className: "linha" });
    linha.append(
      el("button", { className: "item", textContent: `${i + 1}. ${item.titulo || item.slides[0].texto || "Imagem"}`, onclick: () => mudar({ ...item, idx: 0, oculto: false }) }),
      el("button", { textContent: "↑", ariaLabel: "Subir", disabled: !i, onclick: () => { [itens[i - 1], itens[i]] = [itens[i], itens[i - 1]]; desenhar(); } }),
      el("button", { textContent: "↓", ariaLabel: "Descer", disabled: i === itens.length - 1, onclick: () => { [itens[i + 1], itens[i]] = [itens[i], itens[i + 1]]; desenhar(); } }),
      el("button", { textContent: "✕", ariaLabel: "Remover", onclick: () => { itens.splice(i, 1); desenhar(); } }),
    );
    return linha;
  }));
  $("excluirSeq").hidden = $("duplicar").hidden = !aberta;
}

export function somar(item) {
  if (!item) return;
  itens.push(item); desenhar();
  alert("Adicionado ao roteiro. Salve na aba Roteiro.");
}
$("adicionar").onclick = () => somar(montar());

async function salvar(comoNova) {
  const nome = $("nomeSeq").value.trim();
  if (!nome || !itens.length) return alert("Dê um nome e adicione pelo menos um item.");
  try {
    if (aberta && !comoNova) await updateDoc(doc(col, aberta), { nome, itens });
    else aberta = (await addDoc(col, { nome, itens })).id;
    desenhar();
    alert("Sequência salva.");
  } catch { alert("Não foi possível salvar. Verifique a conexão e sua permissão."); }
}
$("salvarSeq").onclick = () => salvar(false);
$("duplicar").onclick = () => { $("nomeSeq").value += " (cópia)"; salvar(true); };

function abrir(id) {
  const s = salvas.find((x) => x.id === id);
  aberta = s?.id || null;
  itens = s ? [...s.itens] : [];
  $("nomeSeq").value = s?.nome || "";
  $("abrirSeq").value = aberta || "";
  desenhar();
}
$("abrirSeq").onchange = (e) => abrir(e.target.value);
$("excluirSeq").onclick = async () => {
  if (!confirm("Excluir esta sequência?")) return;
  try { await deleteDoc(doc(col, aberta)); abrir(""); } catch { alert("Não foi possível excluir."); }
};

onAuthStateChanged(auth, (u) => {
  if (!u) return;
  onSnapshot(col, (snap) => {
    salvas = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
    $("abrirSeq").replaceChildren(new Option("Nova sequência", ""), ...salvas.map((s) => new Option(s.nome, s.id)));
    $("abrirSeq").value = aberta || "";
  });
  desenhar();
});
