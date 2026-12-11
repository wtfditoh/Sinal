import { db } from "./firebase-config.js";
import { doc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $ = (id) => document.getElementById(id);
let atual = {}, timer;

function ajustar() {
  const t = $("texto"), p = $("palco");
  let px = innerHeight * 0.11 * (atual.escala || 1);
  t.style.fontSize = px + "px";
  while (p.scrollHeight > p.clientHeight && px > 18) t.style.fontSize = (px -= 2) + "px";
}

function desenhar() {
  const s = atual.oculto ? null : atual.slides?.[atual.idx];
  const url = s?.imagem || "";
  $("img").hidden = !url;
  if (url) $("img").src = url; else $("img").removeAttribute("src");
  $("texto").textContent = s?.texto || "";
  $("rodape").textContent = s ? atual.titulo || "" : "";
  $("texto").style.textAlign = atual.alinhar || "center";
  // véu escuro sobre o fundo para manter o texto legível; a tela preta esconde o fundo
  const fundo = !atual.oculto && atual.fundo?.startsWith("https://") ? atual.fundo : "";
  document.body.style.background = fundo ? `linear-gradient(#0009,#0009), url(${JSON.stringify(fundo)}) center/cover #000` : "#000";
  ajustar();
}

onSnapshot(doc(db, "telao", "estado"), (snap) => {
  atual = snap.data() || {};
  $("palco").classList.add("some");
  clearTimeout(timer);
  timer = setTimeout(() => { desenhar(); $("palco").classList.remove("some"); }, 200);
}, (e) => console.error("Telão sem acesso:", e));

addEventListener("resize", ajustar);
$("cheia").onclick = () => document.documentElement.requestFullscreen();
// impede a tela de apagar durante o culto
const acordar = () => navigator.wakeLock?.request("screen").catch(() => {});
acordar();
document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && acordar());
