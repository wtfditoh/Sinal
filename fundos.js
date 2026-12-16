import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { collection, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { mudar } from "./controle.js";
import { TEMAS, aplicarFundoTema, corDoTema, COR_TEXTO } from "./temas.js";

const $ = (id) => document.getElementById(id);
const NOMES = {
  preto: "Preto",
  branco: "Branco",
  noite: "Noite",
  vinho: "Vinho",
  mar: "Mar",
  dourado: "Dourado",
  esmeralda: "Esmeralda",
  crepusculo: "Crepúsculo",
  deserto: "Deserto",
  aurora: "Aurora (animado)",
  fogo: "Fogo (animado)",
  ceu: "Céu (animado)",
  oceano: "Oceano (animado)",
  gloria: "Glória (animado)",
  nebulosa: "Nebulosa (animado)",
};

const ESTILOS_MINI = {
  preto: "background:#050508;color:#ffffff",
  branco: "background:#f8fafc;color:#111111;text-shadow:none;border-color:rgba(0,0,0,.16)",
  noite: "background:radial-gradient(circle at 75% 18%,#3b2687 0%,#13183b 54%,#060814 100%);color:#ffffff",
  vinho: "background:linear-gradient(145deg,#240612 0%,#7a1433 55%,#17030b 100%);color:#ffffff",
  mar: "background:linear-gradient(130deg,#021d2b 0%,#065c73 50%,#0c9488 100%);color:#ffffff",
  dourado: "background:radial-gradient(circle at 50% 25%,#a16c14 0%,#472b07 54%,#0d0702 100%);color:#ffffff",
  esmeralda: "background:linear-gradient(155deg,#031913 0%,#094f3c 54%,#12785b 100%);color:#ffffff",
  crepusculo: "background:linear-gradient(170deg,#1a0b3a 0%,#6a1e5a 46%,#c74a38 84%,#ee9648 100%);color:#ffffff",
  deserto: "background:linear-gradient(150deg,#2c1609 0%,#7a3e18 55%,#b56927 100%);color:#ffffff",
  aurora: "background:radial-gradient(ellipse at 25% 40%,rgba(22,245,185,.45),transparent 62%),radial-gradient(ellipse at 75% 55%,rgba(90,130,255,.45),transparent 62%),linear-gradient(160deg,#030816,#091e3a 60%,#040914);color:#ffffff",
  fogo: "background:radial-gradient(ellipse at 30% 100%,rgba(255,180,40,.55),transparent 60%),radial-gradient(ellipse at 72% 100%,rgba(255,75,15,.5),transparent 64%),linear-gradient(0deg,#4d0c02,#190403 55%,#060102);color:#ffffff",
  ceu: "background:linear-gradient(180deg,#030a1c 0%,#123161 60%,#3b5c8a 100%);color:#ffffff",
  oceano: "background:radial-gradient(ellipse at 40% 35%,rgba(85,230,255,.32),transparent 65%),linear-gradient(180deg,#021224,#07415c 55%,#0c6c82);color:#ffffff",
  gloria: "background:radial-gradient(ellipse 85% 65% at 50% 12%,rgba(255,222,125,.42),rgba(255,175,55,.14) 52%,transparent 78%),linear-gradient(180deg,#241706 0%,#110b04 58%,#060402 100%);color:#ffffff",
  nebulosa: "background:radial-gradient(circle at 30% 35%,rgba(155,80,255,.4),transparent 60%),radial-gradient(circle at 75% 65%,rgba(255,80,165,.32),transparent 62%),linear-gradient(160deg,#0c0720,#05030e);color:#ffffff",
};

function criarMini(id, nome, onclick) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = `mini f-${id}`;
  b.style.cssText = [
    "display:flex",
    "align-items:center",
    "justify-content:center",
    "width:100%",
    "min-height:68px",
    "height:68px",
    "padding:8px 10px",
    "border-radius:12px",
    "border:1.5px solid rgba(255,255,255,.18)",
    "font-weight:700",
    "font-size:13px",
    "line-height:1.2",
    "text-align:center",
    "text-shadow:0 1px 4px rgba(0,0,0,.88)",
    ESTILOS_MINI[id] || "background:#15122f;color:#ffffff",
  ].join(";");
  b.textContent = nome;
  b.onclick = onclick;
  return b;
}

if ($("prontos")) {
  $("prontos").style.display = "grid";
  $("prontos").style.gridTemplateColumns = "repeat(3, minmax(0, 1fr))";
  $("prontos").style.gap = "10px";
  $("prontos").replaceChildren(
    ...Object.entries(NOMES).map(([id, nome]) =>
      criarMini(id, nome, () =>
        mudar({ fundo: `p:${id}`, desfoque: false, cor: id === "branco" ? "#111111" : "#ffffff" })
      )
    )
  );
}

if ($("temasDep")) {
  $("temasDep").replaceChildren(...Object.entries(TEMAS).map(([id, nome]) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "mini-tema" + (COR_TEXTO[id] ? " claro" : ""); b.dataset.tema = id; b.setAttribute("aria-pressed", "false");
    const fundo = Object.assign(document.createElement("div"), { className: "mini-fundo" });
    b.append(fundo, Object.assign(document.createElement("b"), { textContent: nome }));
    aplicarFundoTema(fundo, id);
    b.onclick = () => mudar({ fundo: `t:${id}`, desfoque: false, cor: corDoTema(id) });
    return b;
  }));
  document.addEventListener("telao", (e) => {
    const f = e.detail?.fundo || "";
    document.querySelectorAll("[data-tema]").forEach((b) => b.setAttribute("aria-pressed", String(f === "t:" + b.dataset.tema)));
  });
}

if ($("cor")) $("cor").onchange = (e) => mudar({ cor: e.target.value });
if ($("caixa")) $("caixa").onchange = (e) => mudar({ caixa: e.target.value });
if ($("semRef")) $("semRef").onchange = (e) => mudar({ semRef: e.target.checked });
if ($("usarLink")) {
  $("usarLink").onclick = () => {
    const url = $("linkFundo").value.trim();
    if (!url.startsWith("https://")) return alert("Cole um link que comece com https://");
    mudar({ fundo: url, desfoque: false, cor: "#ffffff" });
  };
}

onAuthStateChanged(auth, (u) => {
  if (!u) return;
  onSnapshot(collection(db, "eventos"), (s) => {
    const itens = s.docs.map((d) => d.data()).filter((e) => e.banner?.startsWith("https://"));
    if (!$("cartazesEv")) return;
    $("cartazesEv").replaceChildren(...itens.map((e) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "mini";
      b.textContent = e.nome || "Evento";
      b.onclick = () => mudar({ fundo: e.banner, desfoque: true, cor: "#ffffff" });
      b.style.background = `linear-gradient(#0008,#0008), url(${JSON.stringify(e.banner)}) center/cover`;
      b.style.minHeight = "68px";
      b.style.height = "68px";
      return b;
    }));
    if (!itens.length) $("cartazesEv").textContent = "Nenhum evento com cartaz.";
  });
});
