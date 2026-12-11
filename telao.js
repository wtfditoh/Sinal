import { db } from "./firebase-config.js";
import { doc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { aplicarFundoPronto, pararAnimacaoFundo } from "./fundos-animados.js";

const $ = (id) => document.getElementById(id);
let atual = {}, timer;

function ajustar() {
  const t = $("texto"), p = $("palco");
  let px = innerHeight * 0.11 * (atual.escala || 1);
  t.style.fontSize = px + "px";
  while (p.scrollHeight > p.clientHeight && px > 18) t.style.fontSize = (px -= 2) + "px";
}

let fundoAtual;
function pintar() {
  const f = atual.oculto ? "" : atual.fundo || "";
  const chave = f + !!atual.desfoque;
  if (chave === fundoAtual) return; // não reinicia o vídeo ou animação a cada slide
  fundoAtual = chave;
  const el = $("fundo");
  pararAnimacaoFundo(el);
  el.className = ""; el.style.backgroundImage = ""; el.replaceChildren();
  if (f.startsWith("p:")) {
    aplicarFundoPronto(el, f.slice(2));
  } else if (/^https:\/\/.+\.(mp4|webm)(\?|$)/i.test(f)) {
    el.append(Object.assign(document.createElement("video"), { src: f, autoplay: true, muted: true, loop: true, playsInline: true }));
  } else if (f.startsWith("https://")) {
    el.className = atual.desfoque ? "foto desfoque" : "foto";
    el.style.backgroundImage = `linear-gradient(#0008,#0008), url(${JSON.stringify(f)})`;
  }
}

function desenhar() {
  const s = atual.oculto ? null : atual.slides?.[atual.idx];
  const url = s?.imagem || "";
  $("img").hidden = !url;
  if (url) $("img").src = url; else $("img").removeAttribute("src");
  const span = Object.assign(document.createElement("span"), { textContent: s?.texto || "" });
  span.style.background = (s?.texto && atual.caixa) || "transparent";
  $("texto").replaceChildren(span);
  $("texto").style.textAlign = atual.alinhar || "center";
  document.body.style.color = atual.oculto ? "#fff" : atual.cor || "#fff";
  const [ref, direitos] = (s && !atual.semRef ? atual.titulo || "" : "").split(" | ");
  $("rodape").textContent = ref || "";
  if (direitos) $("rodape").append(Object.assign(document.createElement("small"), { textContent: direitos.match(/[^.]*©.*$/)?.[0].trim() || direitos }));
  pintar();
  ajustar();
}

onSnapshot(doc(db, "telao", "estado"), (snap) => {
  atual = snap.data() || {};
  const corte = atual.transicao === "corte";
  if (!corte) $("palco").classList.add("some");
  clearTimeout(timer);
  timer = setTimeout(() => { desenhar(); $("palco").classList.remove("some"); }, corte ? 0 : 200);
}, (e) => console.error("Telão sem acesso:", e));

addEventListener("resize", ajustar);
$("cheia").onclick = () => document.documentElement.requestFullscreen();
const acordar = () => navigator.wakeLock?.request("screen").catch(() => {});
acordar();
document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && acordar());
