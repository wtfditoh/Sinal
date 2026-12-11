import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { collection, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { mudar } from "./controle.js";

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
const mini = (nome, classe, onclick) => Object.assign(document.createElement("button"), { textContent: nome, className: `mini ${classe}`, onclick });

$("prontos").replaceChildren(...Object.entries(NOMES).map(([id, nome]) =>
  mini(nome, `f-${id}`, () => mudar({ fundo: `p:${id}`, desfoque: false, cor: id === "branco" ? "#111111" : "#ffffff" }))));
$("cor").onchange = (e) => mudar({ cor: e.target.value });
$("caixa").onchange = (e) => mudar({ caixa: e.target.value });
$("semRef").onchange = (e) => mudar({ semRef: e.target.checked });
$("usarLink").onclick = () => {
  const url = $("linkFundo").value.trim();
  if (!url.startsWith("https://")) return alert("Cole um link que comece com https://");
  mudar({ fundo: url, desfoque: false, cor: "#ffffff" });
};

onAuthStateChanged(auth, (u) => {
  if (!u) return;
  onSnapshot(collection(db, "eventos"), (s) => {
    const itens = s.docs.map((d) => d.data()).filter((e) => e.banner?.startsWith("https://"));
    $("cartazesEv").replaceChildren(...itens.map((e) => {
      const b = mini(e.nome || "Evento", "", () => mudar({ fundo: e.banner, desfoque: true, cor: "#ffffff" }));
      b.style.background = `linear-gradient(#0008,#0008), url(${JSON.stringify(e.banner)}) center/cover`;
      return b;
    }));
    if (!itens.length) $("cartazesEv").textContent = "Nenhum evento com cartaz.";
  });
});
