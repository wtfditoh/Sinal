import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { doc, getDoc, onSnapshot, runTransaction, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $ = (id) => document.getElementById(id);
const ref = doc(db, "telao", "estado");
let atual = { v: 0, slides: [], idx: 0 }, ocupado = false, uid;

const botao = (texto, onclick) => Object.assign(document.createElement("button"), { className: "item", textContent: texto, onclick });
const nome = (s) => s?.texto || (s?.imagem ? "Imagem" : "");

function desenhar() {
  const { slides = [], idx = 0, oculto, titulo } = atual;
  $("agora").textContent = slides.length ? `${titulo || "Sem título"} (${idx + 1} de ${slides.length})${oculto ? ", tela preta" : ""}` : "Nada em exibição";
  $("slides").replaceChildren(...slides.map((s, i) => {
    const b = botao(nome(s), () => mudar({ idx: i, oculto: false }));
    b.setAttribute("aria-current", i === idx);
    return b;
  }));
  $("prox").textContent = slides[idx + 1] ? "A seguir:\n" + nome(slides[idx + 1]) : "";
  $("preto").textContent = oculto ? "Retomar" : "Tela preta";
}

// Só grava se ninguém mudou o telão desde o que este operador está vendo.
export async function mudar(dados) {
  if (ocupado) return false;
  ocupado = true;
  try {
    const novo = await runTransaction(db, async (t) => {
      const d = (await t.get(ref)).data() || { v: 0 };
      if (d.v !== atual.v) throw new Error("conflito");
      const n = { ...d, ...dados, v: d.v + 1, por: uid, em: serverTimestamp() };
      t.set(ref, n);
      return n;
    });
    atual = novo; desenhar();
    return true;
  } catch (e) {
    alert(e.message === "conflito" ? "Outro operador acabou de mudar o telão. Confira e tente de novo." : "Não foi possível enviar. Verifique a conexão e sua permissão.");
    return false;
  } finally { ocupado = false; }
}

const passo = (n) => {
  const i = atual.idx + n;
  if (i >= 0 && i < (atual.slides?.length || 0)) mudar({ idx: i, oculto: false });
};
$("ant").onclick = () => passo(-1);
$("seg").onclick = () => passo(1);
$("preto").onclick = () => mudar({ oculto: !atual.oculto });
addEventListener("keydown", (e) => {
  if (e.target.matches("input,textarea")) return;
  if (e.key === "ArrowRight") passo(1);
  if (e.key === "ArrowLeft") passo(-1);
});

const ler = () => { try { return JSON.parse(localStorage.getItem("telaoHist")) || []; } catch { return []; } };
function historico() {
  $("hist").replaceChildren(...ler().map((h) => botao(h.titulo || nome(h.slides[0]), () => mudar({ ...h, idx: 0, oculto: false }))));
}

export function montar() {
  const titulo = $("titulo").value.trim(), url = $("imagem").value.trim();
  if (url && !url.startsWith("https://")) return alert("O link da imagem precisa começar com https://");
  const slides = $("letra").value.split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean).map((texto) => ({ texto }));
  if (url) slides.unshift({ imagem: url });
  if (!slides.length) return alert("Escreva um texto ou informe uma imagem.");
  return { titulo, slides };
}

$("enviar").onclick = async () => {
  const item = montar();
  if (!item) return;
  const { titulo, slides } = item;
  if (!(await mudar({ titulo, slides, idx: 0, oculto: false }))) return;
  try { localStorage.setItem("telaoHist", JSON.stringify([{ titulo, slides }, ...ler()].slice(0, 10))); } catch {}
  historico();
};

onAuthStateChanged(auth, async (u) => {
  if (!u) return location.replace("index.html");
  uid = u.uid;
  const p = (await getDoc(doc(db, "usuarios", uid))).data();
  if (!p || p.bloqueado || p.papel === "visitante") return location.replace("inicio.html");
  historico();
  onSnapshot(ref, { includeMetadataChanges: true }, (snap) => {
    atual = snap.data() || { v: 0, slides: [], idx: 0 };
    $("status").textContent = snap.metadata.fromCache ? "Sem conexão" : "Conectado";
    desenhar();
  }, () => ($("status").textContent = "Sem permissão. Publique as regras do Firestore."));
});
