import { db } from "./firebase-config.js";
import { montarPainel, LINK } from "./telao-paineis.js";
import { desenharQR } from "./qr.js";
import { normalizar } from "./publica.js";
import { doc, onSnapshot, collection } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { aplicarFundoPronto, pararAnimacaoFundo } from "./fundos-animados.js";
import { aplicarFundoTema, pararFundoTema, corComTema } from "./temas.js";

const $ = (id) => document.getElementById(id);
let atual = {}, timer;

// ----- painéis prontos (boas-vindas, convite, cultos, eventos) -----
const pub = { p: normalizar({}), ev: [], nome: "" };
let painelKey = "";
function mostrarPainel(tipo, slide) {
  const key = tipo ? tipo + JSON.stringify(slide?.itens || "") + JSON.stringify(pub.p) + pub.ev.length + pub.nome : "";
  $("painel").hidden = !tipo;
  if (key === painelKey) return;
  painelKey = key;
  $("painel").firstChild?._stop?.();
  $("painel").replaceChildren(...(tipo ? [montarPainel(tipo, pub, slide)] : []));
}
let qrFeito = false;
function qrCanto() {
  const ligar = !!atual.qrCanto && !atual.oculto && atual.slides?.[atual.idx]?.painel !== "convite" && !atual.slides?.[atual.idx]?.video;
  $("qrcanto").hidden = !ligar;
  if (ligar && !qrFeito) { qrFeito = true; desenharQR($("qrcanto").querySelector("canvas"), LINK, 260); }
}
onSnapshot(doc(db, "configuracoes", "publica"), (s) => { pub.p = normalizar(s.data() || {}); desenhar(); }, () => {});
onSnapshot(doc(db, "configuracoes", "app"), (s) => { pub.nome = s.data()?.nomeIgreja || ""; desenhar(); }, () => {});
onSnapshot(collection(db, "eventos"), (s) => { pub.ev = s.docs.map((d) => d.data()); desenhar(); }, () => {});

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
  pararFundoTema(el);
  pararAnimacaoFundo(el);
  el.className = ""; el.style.backgroundImage = ""; el.replaceChildren();
  if (f.startsWith("t:")) {
    aplicarFundoTema(el, f.slice(2));
  } else if (f.startsWith("p:")) {
    aplicarFundoPronto(el, f.slice(2));
  } else if (/^https:\/\/.+\.(mp4|webm)(\?|$)/i.test(f)) {
    el.append(Object.assign(document.createElement("video"), { src: f, autoplay: true, muted: true, loop: true, playsInline: true }));
  } else if (f.startsWith("https://")) {
    el.className = atual.desfoque ? "foto desfoque" : "foto";
    el.style.backgroundImage = `linear-gradient(#0008,#0008), url(${JSON.stringify(f)})`;
  }
}

// ----- vídeo (YouTube ou arquivo) controlado pelo painel -----
let ytApi, player = null, vKey = "", revVisto = 0, seekVisto = 0;
const carregarYT = () => (ytApi ||= new Promise((ok) => {
  window.onYouTubeIframeAPIReady = ok;
  document.head.append(Object.assign(document.createElement("script"), { src: "https://www.youtube.com/iframe_api" }));
}));

function aplicarVideo() {
  const v = atual.video || {}, tocar = !!v.play && !atual.oculto, vol = v.vol ?? 100, mudo = !!v.mudo;
  $("video").classList.toggle("on", !!player && !atual.oculto);
  if (!player) return;
  // Só mexe no que mudou: assim ajustar o volume nunca reinicia o vídeo.
  const u = (player.ult ||= {}), y = player.y, e = player.e;
  const tempo = () => (y ? y.getCurrentTime() : e.currentTime);
  const ir = (s) => (y ? y.seekTo(Math.max(0, s), true) : (e.currentTime = Math.max(0, s)));
  const reinicia = v.rev && v.rev !== revVisto;
  if (reinicia) { revVisto = v.rev; ir(0); u.tocar = null; }
  if (v.seek && v.seek.n !== seekVisto) { seekVisto = v.seek.n; ir(tempo() + v.seek.d); }
  if (u.vol !== vol) { u.vol = vol; y ? y.setVolume(vol) : (e.volume = vol / 100); }
  if (u.mudo !== mudo) { u.mudo = mudo; y ? (mudo ? y.mute() : y.unMute()) : (e.muted = mudo); }
  if (u.tocar !== tocar) { u.tocar = tocar; y ? (tocar ? y.playVideo() : y.pauseVideo()) : (tocar ? e.play().catch(() => {}) : e.pause()); }
}

async function mostrarVideo(vd) {
  const key = vd ? JSON.stringify(vd) + "|" + atual.idx + "|" + atual.titulo : "";
  if (key === vKey) return aplicarVideo();
  vKey = key;
  try { player?.y?.destroy(); } catch {}
  player = null;
  $("video").replaceChildren();
  $("video").classList.remove("on");
  if (!vd) return;
  revVisto = atual.video?.rev || 0; // não reinicia só por abrir o slide
  seekVisto = atual.video?.seek?.n || 0;
  if (vd.tipo === "mp4") {
    const e = Object.assign(document.createElement("video"), { src: vd.url, playsInline: true });
    $("video").append(e);
    player = { e };
    return aplicarVideo();
  }
  const alvo = document.createElement("div");
  $("video").append(alvo);
  await carregarYT();
  if (vKey !== key) return;
  const y = new YT.Player(alvo, {
    videoId: vd.id,
    playerVars: { controls: 0, rel: 0, modestbranding: 1, playsinline: 1, disablekb: 1, fs: 0, iv_load_policy: 3 },
    events: { onReady: () => { if (vKey === key) { player = { y }; aplicarVideo(); } } },
  });
}

function desenhar() {
  const s = atual.oculto ? null : atual.slides?.[atual.idx];
  const url = s?.imagem || "";
  document.body.classList.toggle("so-img", !!url && !s?.texto);
  $("img").hidden = !url;
  if (url) $("img").src = url; else $("img").removeAttribute("src");
  const span = Object.assign(document.createElement("span"), { textContent: s?.texto || "" });
  span.style.background = (s?.texto && atual.caixa) || "transparent";
  $("texto").replaceChildren(span);
  $("texto").style.textAlign = atual.alinhar || "center";
  document.body.style.color = atual.oculto ? "#fff" : corComTema(atual.fundo, atual.cor);
  const [ref, direitos] = (s && !s.painel && !atual.semRef ? atual.titulo || "" : "").split(" | ");
  $("rodape").textContent = ref || "";
  if (direitos) $("rodape").append(Object.assign(document.createElement("small"), { textContent: direitos.match(/[^.]*©.*$/)?.[0].trim() || direitos }));
  pintar();
  ajustar();
  mostrarVideo(atual.slides?.[atual.idx]?.video || null);
  const modo = atual.espera || "aurora", sl = atual.slides?.[atual.idx];
  mostrarPainel(atual.oculto ? (modo === "preto" ? null : modo) : sl?.painel || null, atual.oculto ? null : sl);
  qrCanto();
}

const EM_ENSAIO = new URLSearchParams(location.search).has("ensaio");
if (EM_ENSAIO) { document.title = "ENSAIO — Telão"; $("selo-ensaio").hidden = false; }
onSnapshot(doc(db, "telao", EM_ENSAIO ? "ensaio" : "estado"), (snap) => {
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
