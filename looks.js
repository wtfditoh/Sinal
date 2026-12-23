import { aplicarLook, lerPreset, descreverLook, PRESET_PERFEITO, lookSalvo, salvarLook } from "./look-foto.js";

const $ = (id) => document.getElementById(id);
const canvas = $("lkCanvas"), ctx = canvas.getContext("2d", { willReadFrequently: true });
let look = lookSalvo(), origem = look.nome === PRESET_PERFEITO.nome ? "Seu preset, calibrado com o antes e depois do Lightroom" : "Preset importado. Reprodução aproximada dos ajustes.";
let fonte = null /* ImageBitmap */, nomeFoto = "foto", intensidade = 1, divisao = 0.5, antes = null, depois = null;
const MAX_PREVIA = 1400;

function mostrarPreset() {
  $("lkNome").textContent = look.nome; $("lkOrigem").textContent = origem;
  $("lkChips").innerHTML = descreverLook(look).map((t) => `<i>${t}</i>`).join("");
  const av = $("lkAviso"); av.hidden = !look.ignorados.length;
  av.textContent = look.ignorados.length ? `Esse preset também usa: ${look.ignorados.join(", ")}. O app ainda não reproduz isso, então o resultado pode ficar um pouco diferente do Lightroom.` : "";
}
function desenhar() {
  if (!antes) return;
  const W = canvas.width, H = canvas.height, x = Math.round(W * divisao);
  const aux = desenhar.aux || (desenhar.aux = document.createElement("canvas")); aux.width = W; aux.height = H;
  aux.getContext("2d").putImageData(antes, 0, 0);
  ctx.putImageData(depois, 0, 0);
  if (x > 0) ctx.drawImage(aux, 0, 0, x, H, 0, 0, x, H); // lado esquerdo = original
  $("lkLinha").style.left = $("lkAlca").style.left = `${divisao * 100}%`;
}
function recalcular() {
  if (!antes) return;
  const d = new ImageData(new Uint8ClampedArray(antes.data), antes.width, antes.height);
  aplicarLook(d.data, look, intensidade); depois = d; desenhar();
}
async function carregarFoto(origemFoto, nome) {
  const bmp = await createImageBitmap(origemFoto, { imageOrientation: "from-image" });
  fonte = bmp; nomeFoto = (nome || "foto").replace(/\.[^.]+$/, "");
  const k = Math.min(1, MAX_PREVIA / Math.max(bmp.width, bmp.height));
  canvas.width = Math.round(bmp.width * k); canvas.height = Math.round(bmp.height * k);
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  antes = ctx.getImageData(0, 0, canvas.width, canvas.height); recalcular();
}

// arrastar a divisória
const palco = $("lkPalco"); let arrastando = false;
const mover = (e) => { const r = palco.getBoundingClientRect(); divisao = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); desenhar(); };
palco.addEventListener("pointerdown", (e) => { arrastando = true; palco.setPointerCapture(e.pointerId); mover(e); });
palco.addEventListener("pointermove", (e) => { if (arrastando) mover(e); });
["pointerup", "pointercancel"].forEach((t) => palco.addEventListener(t, () => (arrastando = false)));

$("lkInt").addEventListener("input", (e) => { intensidade = e.target.value / 100; $("lkIntV").textContent = `${e.target.value}%`; recalcular(); });
$("lkArquivoFoto").addEventListener("change", async (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) await carregarFoto(f, f.name).catch(() => erro("Não consegui abrir essa foto.")); });
$("lkArquivoPreset").addEventListener("change", async (e) => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return; erro("");
  try { look = await lerPreset(f); salvarLook(look); origem = "Importado de " + f.name + ". Reprodução aproximada dos ajustes."; mostrarPreset(); recalcular(); }
  catch (err) { erro(err.message); }
});
function erro(t) { const el = $("lkErro"); el.hidden = !t; el.textContent = t || ""; }

// baixa na resolução cheia
$("lkBaixar").addEventListener("click", async (e) => {
  if (!fonte) return; const b = e.currentTarget, antes_ = b.textContent; b.disabled = true; b.textContent = "Gerando a foto…";
  await new Promise((ok) => setTimeout(ok, 60));
  try {
    const c = document.createElement("canvas"); c.width = fonte.width; c.height = fonte.height;
    const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(fonte, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height); aplicarLook(d.data, look, intensidade); x.putImageData(d, 0, 0);
    const blob = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.95));
    const u = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = u; a.download = `${nomeFoto}-${look.nome.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.jpg`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
  } catch (err) { erro("Não consegui gerar a foto. Tente uma foto menor."); }
  finally { b.disabled = false; b.textContent = antes_; }
});

mostrarPreset();
fetch("looks-exemplo.jpg").then((r) => r.blob()).then((b) => carregarFoto(b, "exemplo.jpg"));
