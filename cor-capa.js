// Descobre a cor dominante de uma imagem (para colorir o card do evento).
// Funciona direto do arquivo escolhido no celular, sem depender de o servidor
// de imagens liberar leitura (CORS).
function rgbParaHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0; const l = (max + min) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (d) {
    if (max === r) h = ((g - b) / d) % 6; else if (max === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
    h *= 60; if (h < 0) h += 360;
  }
  return { h, s, l };
}

// Lança erro se a imagem não permitir leitura dos pixels.
export function corDeImg(img) {
  const c = document.createElement("canvas"); c.width = c.height = 32;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, 32, 32);
  const px = ctx.getImageData(0, 0, 32, 32).data;
  const pesos = new Array(24).fill(0), soma = new Array(24).fill(0).map(() => ({ s: 0, n: 0 }));
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 200) continue;
    const { h, s, l } = rgbParaHsl(px[i], px[i + 1], px[i + 2]);
    if (s < 0.22 || l < 0.12 || l > 0.9) continue; // ignora branco, preto e cinza
    const k = Math.floor(h / 15) % 24;
    pesos[k] += s * (1 - Math.abs(l - 0.5)); soma[k].s += s; soma[k].n++;
  }
  const melhor = pesos.indexOf(Math.max(...pesos));
  if (!pesos[melhor]) return null;
  return { h: Math.round(melhor * 15 + 7), s: Math.round(Math.min(0.85, Math.max(0.45, soma[melhor].s / soma[melhor].n)) * 100) };
}

export function corDeArquivo(arquivo) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(arquivo), img = new Image();
    img.onload = () => { try { resolve(corDeImg(img)); } catch { resolve(null); } URL.revokeObjectURL(url); };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(null); };
    img.src = url;
  });
}

// Guarda a cor junto do campo do link, para salvar com o evento.
export function guardarCor(input, url, cor) { input.dataset.corUrl = url; input.dataset.cor = cor ? JSON.stringify(cor) : ""; }
export function lerCorCapa(input, atual = null, bannerAtual = null) {
  if (!input) return null;
  const v = input.value.trim();
  if (!v) return null;
  if (input.dataset.cor && input.dataset.corUrl === v) { try { return JSON.parse(input.dataset.cor); } catch { return null; } }
  if (atual && bannerAtual === v) return atual; // não trocou a capa: mantém a cor que já estava salva
  return null;
}
