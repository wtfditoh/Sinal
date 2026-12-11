import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { doc, getDoc, onSnapshot, runTransaction, serverTimestamp, collection, addDoc, query, orderBy, limit } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $ = (id) => document.getElementById(id);
const ref = doc(db, "telao", "estado");
const hist = collection(db, "telaoHistorico");
let atual = { v: 0, slides: [], idx: 0 }, uid, fila = Promise.resolve();

const botao = (texto, onclick) => Object.assign(document.createElement("button"), { className: "item", textContent: texto, onclick });
const nome = (s) => s?.texto || (s?.imagem ? "Imagem" : "");

function desenharPrevia(slide, oculto) {
  const box = $("previa"), fundo = $("previa-fundo"), palco = $("previa-palco");
  const texto = $("previa-texto"), img = $("previa-img"), rodape = $("previa-rodape");
  box.classList.toggle("oculto", !!oculto);
  box.style.color = atual.cor || "#ffffff";
  palco.style.textAlign = atual.alinhar || "center";
  palco.style.justifyContent = "center";
  texto.style.fontSize = `${Math.max(8, box.clientWidth * 0.062 * (atual.escala || 1))}px`;
  texto.replaceChildren();
  const span = document.createElement("span");
  span.textContent = slide?.texto || "";
  span.style.background = (slide?.texto && atual.caixa) || "transparent";
  texto.append(span);
  img.hidden = !slide?.imagem;
  if (slide?.imagem) img.src = slide.imagem; else img.removeAttribute("src");
  const [ref, direitos] = (slide && !atual.semRef ? atual.titulo || "" : "").split(" | ");
  rodape.textContent = [ref, direitos].filter(Boolean).join(" · ");
  const f = oculto ? "" : atual.fundo || "";
  const chave = f + !!atual.desfoque;
  if (box.dataset.fundo !== chave) {
    box.dataset.fundo = chave;
    fundo.className = ""; fundo.style.backgroundImage = ""; fundo.replaceChildren();
    if (f.startsWith("p:")) fundo.className = "f-" + f.slice(2);
    else if (/^https:\\/\\/.+\\.(mp4|webm)(\\?|$)/i.test(f)) {
      const video = Object.assign(document.createElement("video"), { src:f, autoplay:true, muted:true, loop:true, playsInline:true });
      fundo.append(video);
    } else if (f.startsWith("https://")) {
      fundo.className = atual.desfoque ? "foto desfoque" : "foto";
      fundo.style.backgroundImage = `linear-gradient(#0008,#0008), url(${JSON.stringify(f)})`;
    }
  }
}

function desenhar() {
  const { slides = [], idx = 0, oculto, titulo } = atual;
  $("agora").textContent = slides.length ? `${titulo || "Sem título"} (${idx + 1} de ${slides.length})${oculto ? ", tela preta" : ""}` : "Nada em exibição";
  $("slides").replaceChildren(...slides.map((s, i) => {
    const b = botao(nome(s), () => mudar({ idx: i, oculto: false }));
    b.setAttribute("aria-current", i === idx);
    return b;
  }));
  const s = oculto ? null : slides[idx];
  desenharPrevia(s, oculto);
  $("prox").textContent = slides[idx + 1] ? "A seguir:\n" + nome(slides[idx + 1]) : "";
  $("preto").textContent = oculto ? "Retomar" : "Tela preta";
}

// Só grava se ninguém mudou o telão desde o que este operador está vendo.
// Toques rápidos entram numa fila em vez de serem ignorados.
export function mudar(dados) {
  return (fila = fila.then(() => gravar(typeof dados === "function" ? dados() : dados)));
}

async function gravar(dados) {
  if (!dados) return false;
  try {
    const novo = await runTransaction(db, async (t) => {
      const d = (await t.get(ref)).data() || { v: 0 };
      if (d.v !== atual.v) throw new Error("conflito");
      const n = { ...d, ...dados, v: d.v + 1, por: uid, em: serverTimestamp() };
      t.set(ref, n);
      return n;
    });
    atual = novo; desenhar();
    if (dados.slides) addDoc(hist, { titulo: dados.titulo || "", slides: dados.slides, em: serverTimestamp() }).catch(() => {});
    return true;
  } catch (e) {
    alert(e.message === "conflito" ? "Outro operador acabou de mudar o telão. Confira e tente de novo." : "Não foi possível enviar. Verifique a conexão e sua permissão.");
    return false;
  }
}

const passo = (n) => mudar(() => {
  const i = atual.idx + n;
  return i >= 0 && i < (atual.slides?.length || 0) ? { idx: i, oculto: false } : null;
});
$("ant").onclick = () => passo(-1);
$("seg").onclick = () => passo(1);
$("preto").onclick = () => mudar({ oculto: !atual.oculto });
addEventListener("keydown", (e) => {
  if (e.target.matches("input,textarea")) return;
  if (e.key === "ArrowRight") passo(1);
  if (e.key === "ArrowLeft") passo(-1);
});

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
  await mudar({ titulo, slides, idx: 0, oculto: false });
};

onAuthStateChanged(auth, async (u) => {
  if (!u) return location.replace("index.html");
  uid = u.uid;
  const p = (await getDoc(doc(db, "usuarios", uid))).data();
  if (!p || p.bloqueado || p.papel === "visitante") return location.replace("inicio.html");
  onSnapshot(query(hist, orderBy("em", "desc"), limit(20)), (snap) => {
    $("hist").replaceChildren(...snap.docs.map((d) => {
      const { titulo, slides } = d.data();
      return botao(titulo || nome(slides[0]), () => mudar({ titulo, slides, idx: 0, oculto: false }));
    }));
  });
  onSnapshot(ref, { includeMetadataChanges: true }, (snap) => {
    atual = snap.data() || { v: 0, slides: [], idx: 0 };
    $("status").textContent = snap.metadata.fromCache ? "Sem conexão" : "Conectado";
    desenhar();
  }, () => ($("status").textContent = "Sem permissão. Publique as regras do Firestore."));
});
