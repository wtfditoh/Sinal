import { db } from "./firebase-config.js";
import { doc, onSnapshot, collection } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { aplicarFundoPronto, pararAnimacaoFundo } from "./fundos-animados.js";

const $ = (id) => document.getElementById(id);
let atual = {}, timer;

// ----- painéis prontos (convite, cultos, eventos) lidos da página pública -----
const pub = { p: {}, ev: [], nome: "" };
const LINK = location.origin + "/agenda.html";
const partes = (l) => l.split("|").map((x) => x.trim());
const linhas = (t) => (t || "").split("\n").map((l) => l.trim()).filter(Boolean);
const mk = (tag, cls, txt) => Object.assign(document.createElement(tag), { className: cls || "", textContent: txt || "" });
function qr(canvas, px) {
  const t = () => (typeof QRCode === "undefined" ? setTimeout(t, 300) : QRCode.toCanvas(canvas, LINK, { width: px, margin: 1, color: { dark: "#08090D", light: "#ffffff" } }));
  t();
}
function itemPainel(d, n, s) {
  const dia = mk("div", "d"); dia.append(...d);
  const txt = mk("div"); txt.append(mk("div", "n", n), ...(s ? [mk("div", "s", s)] : []));
  const it = mk("div", "pn-it"); it.append(dia, txt); return it;
}
function montarPainel(tipo) {
  const box = mk("div", "pn");
  if (tipo === "convite") {
    box.className = "pn pn-convite";
    const txt = mk("div", "pn-txt"), q = mk("div", "pn-qr"), cv = document.createElement("canvas");
    txt.append(mk("small", "", pub.nome), mk("h1", "", "Visitante? Seja muito bem-vindo!"), mk("p", "", "Aponte a câmera do celular e veja os cultos, os eventos e como chegar."), mk("div", "pn-url", LINK.replace(/^https?:\/\//, "")));
    q.append(cv); box.append(txt, q); qr(cv, 440);
  } else if (tipo === "semana") {
    const lista = mk("div", "pn-lista");
    for (const l of linhas(pub.p.semana).slice(0, 6)) {
      const [dia, hora, nome, ...r] = partes(l);
      const d = mk("span", "", (dia || "").slice(0, 3).toUpperCase()); const h = mk("b", "", hora || ""); 
      lista.append(itemPainel([d, h], nome || dia, r.join(" · ")));
    }
    box.append(mk("small", "", pub.nome), mk("h1", "", "Cultos da semana"), lista);
  } else if (tipo === "eventos") {
    const lista = mk("div", "pn-lista"), hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    const prox = pub.ev.map((e) => ({ ...e, q: e.data?.toDate?.() })).filter((e) => e.q >= hoje).sort((a, b) => a.q - b.q).slice(0, 4);
    for (const e of prox) lista.append(itemPainel([mk("b", "", String(e.q.getDate())), mk("span", "", ["JAN","FEV","MAR","ABR","MAI","JUN","JUL","AGO","SET","OUT","NOV","DEZ"][e.q.getMonth()])], e.nome || "Evento", [e.horario, e.local].filter(Boolean).join(" · ")));
    if (!prox.length) lista.append(mk("p", "", "Nenhum evento marcado por enquanto."));
    box.append(mk("small", "", pub.nome), mk("h1", "", "Próximos eventos"), lista);
  }
  return box;
}
let painelKey = "";
function mostrarPainel(tipo) {
  const key = tipo ? tipo + JSON.stringify(pub.p.semana) + pub.ev.length + pub.nome : "";
  $("painel").hidden = !tipo || !!atual.oculto;
  if (key === painelKey) return;
  painelKey = key;
  $("painel").replaceChildren(...(tipo ? [montarPainel(tipo)] : []));
}
let qrFeito = false;
function qrCanto() {
  const ligar = !!atual.qrCanto && !atual.oculto && atual.slides?.[atual.idx]?.painel !== "convite" && !atual.slides?.[atual.idx]?.video;
  $("qrcanto").hidden = !ligar;
  if (ligar && !qrFeito) { qrFeito = true; qr($("qrcanto").querySelector("canvas"), 130); }
}
onSnapshot(doc(db, "configuracoes", "publica"), (s) => { pub.p = s.data() || {}; desenhar(); }, () => {});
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

// ----- vídeo (YouTube ou arquivo) controlado pelo painel -----
let ytApi, player = null, vKey = "", revVisto = 0;
const carregarYT = () => (ytApi ||= new Promise((ok) => {
  window.onYouTubeIframeAPIReady = ok;
  document.head.append(Object.assign(document.createElement("script"), { src: "https://www.youtube.com/iframe_api" }));
}));

function aplicarVideo() {
  const v = atual.video || {}, tocar = !!v.play && !atual.oculto, vol = v.vol ?? 100;
  $("video").classList.toggle("on", !!player && !atual.oculto);
  if (!player) return;
  const reinicia = v.rev && v.rev !== revVisto;
  if (reinicia) revVisto = v.rev;
  if (player.y) {
    const y = player.y;
    y.setVolume(vol); v.mudo ? y.mute() : y.unMute();
    if (reinicia) y.seekTo(0);
    tocar ? y.playVideo() : y.pauseVideo();
  } else {
    const e = player.e;
    e.volume = vol / 100; e.muted = !!v.mudo;
    if (reinicia) e.currentTime = 0;
    tocar ? e.play().catch(() => {}) : e.pause();
  }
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
  $("img").hidden = !url;
  if (url) $("img").src = url; else $("img").removeAttribute("src");
  const span = Object.assign(document.createElement("span"), { textContent: s?.texto || "" });
  span.style.background = (s?.texto && atual.caixa) || "transparent";
  $("texto").replaceChildren(span);
  $("texto").style.textAlign = atual.alinhar || "center";
  document.body.style.color = atual.oculto ? "#fff" : atual.cor || "#fff";
  const [ref, direitos] = (s && !s.painel && !atual.semRef ? atual.titulo || "" : "").split(" | ");
  $("rodape").textContent = ref || "";
  if (direitos) $("rodape").append(Object.assign(document.createElement("small"), { textContent: direitos.match(/[^.]*©.*$/)?.[0].trim() || direitos }));
  pintar();
  ajustar();
  mostrarVideo(atual.slides?.[atual.idx]?.video || null);
  mostrarPainel(atual.slides?.[atual.idx]?.painel || null);
  qrCanto();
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
