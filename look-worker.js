// Trabalhador em segundo plano: corta, aplica o filtro e salva o JPG sem travar a tela do celular.
import { aplicarLook } from "./look-foto.js";

const MAX_PIXELS = 16e6; // fotos de 50 a 200 MP são reduzidas para isso

async function paraBlob(canvas, q) { return canvas.convertToBlob({ type: "image/jpeg", quality: q }); }

self.onmessage = async ({ data }) => {
  const { id, arquivo, look, intensidade, comLook, razao, zoom, cx, cy, limite, dims } = data;
  try {
    // abre já reduzida quando for gigante (dims = largura/altura já com a rotação aplicada)
    let bmp, reduzida = false;
    if (dims && dims.largura * dims.altura > MAX_PIXELS) {
      const f = Math.sqrt(MAX_PIXELS / (dims.largura * dims.altura));
      try { bmp = await createImageBitmap(arquivo, { imageOrientation: "from-image", resizeWidth: Math.round(dims.largura * f), resizeHeight: Math.round(dims.altura * f), resizeQuality: "high" }); reduzida = true; } catch (e) { bmp = null; }
    }
    if (!bmp) bmp = await createImageBitmap(arquivo, { imageOrientation: "from-image" });
    const W = bmp.width, H = bmp.height;
    let x = 0, y = 0, w = W, h = H;
    if (razao) { w = Math.min(W, H * razao) / zoom; h = w / razao; x = Math.min(W - w, Math.max(0, cx * W - w / 2)); y = Math.min(H - h, Math.max(0, cy * H - h / 2)); }

    // só reduz se o aparelho não conseguir abrir a foto inteira
    let k = Math.min(1, Math.sqrt(MAX_PIXELS / (w * h))), canvas = null, ctx = null;
    if (k < 1) reduzida = true;
    for (let t = 0; t < 3 && !ctx; t++) {
      canvas = new OffscreenCanvas(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)));
      ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (ctx) { ctx.imageSmoothingQuality = "high"; ctx.drawImage(bmp, x, y, w, h, 0, 0, canvas.width, canvas.height); if (!ctx.getImageData(canvas.width - 1, canvas.height - 1, 1, 1).data[3]) ctx = null; }
      if (!ctx) k = Math.min(k * 0.8, Math.sqrt(16e6 / (w * h)));
    }
    bmp.close();
    if (!ctx) throw new Error("não consegui preparar a foto");

    // filtro por faixas: não carrega a foto inteira na memória de uma vez
    if (comLook) {
      const faixa = 256;
      for (let y0 = 0; y0 < canvas.height; y0 += faixa) {
        const hh = Math.min(faixa, canvas.height - y0), d = ctx.getImageData(0, y0, canvas.width, hh);
        aplicarLook(d.data, look, intensidade); ctx.putImageData(d, 0, y0);
      }
    }

    // salva na maior qualidade que cabe no limite, ajustando pelo tamanho (normalmente 1 ou 2 tentativas)
    let q = 0.92, blob = null, tentativas = 0;
    for (;;) {
      blob = await paraBlob(canvas, q);
      if (blob.size <= limite) break;
      if (tentativas++ >= 4 || q <= 0.6) {
        // ainda grande: reduz a resolução aos poucos
        const f = Math.max(0.6, Math.sqrt(limite / blob.size) * 1.05), menor = new OffscreenCanvas(Math.round(canvas.width * f), Math.round(canvas.height * f));
        const c2 = menor.getContext("2d"); c2.imageSmoothingQuality = "high"; c2.drawImage(canvas, 0, 0, menor.width, menor.height);
        canvas = menor; q = 0.88; tentativas = 0; reduzida = true; continue;
      }
      const r = blob.size / limite; q = Math.max(0.6, q - (r > 1.6 ? 0.2 : r > 1.3 ? 0.12 : 0.06));
    }
    self.postMessage({ id, ok: true, blob, largura: canvas.width, altura: canvas.height, qualidade: q, reduzida });
  } catch (e) { self.postMessage({ id, ok: false, erro: e.message || String(e) }); }
};
