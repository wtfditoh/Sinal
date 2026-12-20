import { PADRAO, desenhar, baixarPng, baixarSvg } from "./sinal-logo.js";
const $ = s => document.querySelector(s), canvas = $("#canvas"), ctx = canvas.getContext("2d");
let o = { ...PADRAO }, res = 512;
function ver() {
  canvas.width = canvas.height = 512; desenhar(ctx, 512, o);
  $("#tileV").textContent = Math.round(o.tile * 100) + "%"; $("#raioV").textContent = Math.round(o.raio * 100) + "%";
}
$("#tile").addEventListener("input", e => { o.tile = e.target.value / 100; ver(); });
$("#raio").addEventListener("input", e => { o.raio = e.target.value / 100; ver(); });
document.querySelectorAll(".op").forEach(g => g.addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  g.querySelectorAll("button").forEach(x => x.classList.toggle("ativo", x === b));
  if (g.dataset.grupo === "res") res = +b.dataset.v;
  else { o[g.dataset.grupo] = b.dataset.v; if (g.dataset.grupo === "fundo" && b.dataset.v === "transparente" && o.tile < .9) { o.tile = .92; $("#tile").value = 92; } }
  ver();
}));
const nome = () => `sinal-${o.fundo}-${o.estilo}`;
$("#baixar").addEventListener("click", () => baixarPng(res, o, `${nome()}-${res}.png`));
$("#svg").addEventListener("click", () => baixarSvg(1024, o, `${nome()}.svg`));
$("#padrao").addEventListener("click", () => {
  o = { ...PADRAO }; res = 512; $("#tile").value = PADRAO.tile * 100; $("#raio").value = PADRAO.raio * 100;
  document.querySelectorAll(".op").forEach(g => g.querySelectorAll("button").forEach(b => b.classList.toggle("ativo", b.dataset.v === ({ estilo: "claro", fundo: "violeta", res: "512" })[g.dataset.grupo])));
  ver();
});
$("#app").addEventListener("click", () => { baixarPng(192, PADRAO, "icon-192.png"); setTimeout(() => baixarPng(512, PADRAO, "icon-512.png"), 600); });
ver();
