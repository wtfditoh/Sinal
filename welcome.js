// SINAL — Boas-vindas
const SEEN = "sinal_welcome";
const $ = (s, r = document) => r.querySelector(s);
const reduz = matchMedia("(prefers-reduced-motion: reduce)").matches;

// Marca que a pessoa já viu a página (o login deixa de redirecionar pra cá)
function marcarVisto() { try { localStorage.setItem(SEEN, "1"); } catch (e) {} }
document.querySelectorAll("[data-entrar]").forEach(a => a.addEventListener("click", marcarVisto));

// Quem já está logado vai direto pro app (a não ser que tenha pedido pra rever a página)
if (!new URLSearchParams(location.search).get("ver")) {
  import("./firebase-config.js").then(async ({ auth }) => {
    const { onAuthStateChanged } = await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js");
    onAuthStateChanged(auth, u => { if (u) { marcarVisto(); location.replace("inicio.html"); } });
  }).catch(() => {});
}

// Abas do tour
const DESC = {
  cultos: ["Cultos organizados", "Cada culto com tema, pregador, versículo e checklist. A equipe vê o que já foi postado e o que ainda falta."],
  escala: ["Escala sem confusão", "Câmera, fotos e transmissão com rodízio. Cada pessoa confirma a própria presença direto no app."],
  cartazes: ["Banco de cartazes", "Cartazes e logos da igreja num só lugar, com alerta de prazo para nenhuma postagem atrasar."],
  avisos: ["Avisos no celular", "Quando sai um culto, cartaz ou escala novos, a equipe recebe a notificação. Chega de avisar no grupo."],
  legendas: ["Legendas com IA", "Informe tema e pregador e a IA sugere a legenda do Instagram no estilo da sua igreja."]
};
const abas = [...document.querySelectorAll('[role="tab"]')];
let digitando;
function digitar() {
  const el = $("#legenda"), txt = el.dataset.texto;
  clearTimeout(digitando);
  if (reduz) { el.textContent = txt; return; }
  el.textContent = ""; let i = 0;
  (function passo() { el.textContent = txt.slice(0, ++i); if (i < txt.length) digitando = setTimeout(passo, 28); })();
}
function abrir(aba, foco) {
  const id = aba.id.replace("t-", "");
  abas.forEach(t => { const on = t === aba; t.setAttribute("aria-selected", on); t.tabIndex = on ? 0 : -1; });
  document.querySelectorAll(".w-tela").forEach(p => p.hidden = p.id !== "p-" + id);
  $("#d-titulo").textContent = DESC[id][0]; $("#d-texto").textContent = DESC[id][1];
  if (id === "legendas") digitar();
  if (foco) { aba.focus(); aba.scrollIntoView({ inline: "center", block: "nearest", behavior: reduz ? "auto" : "smooth" }); }
}
abas.forEach((t, i) => {
  t.addEventListener("click", () => abrir(t));
  t.addEventListener("keydown", e => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (d) { e.preventDefault(); abrir(abas[(i + d + abas.length) % abas.length], true); }
  });
});
abrir(abas[0]);

// Botão flutuante: aparece quando o topo da página sai de vista
const flutua = $("#flutua");
new IntersectionObserver(([e]) => flutua.classList.toggle("on", !e.isIntersecting), { threshold: 0 }).observe($(".w-hero"));
const fim = $(".w-fim");
new IntersectionObserver(([e]) => { if (e.isIntersecting) flutua.classList.remove("on"); }).observe(fim);

// Instalar o app (quando o navegador permite)
let prompt;
addEventListener("beforeinstallprompt", e => {
  e.preventDefault(); prompt = e;
  $("#btnInstalar").hidden = false;
  $("#install-txt").textContent = "Abra o Sinal direto da tela inicial, como um app, sem digitar o endereço.";
});
$("#btnInstalar").addEventListener("click", async () => { if (prompt) { prompt.prompt(); await prompt.userChoice; $("#btnInstalar").hidden = true; } });
