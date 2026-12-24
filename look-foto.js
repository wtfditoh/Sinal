// SINAL — Looks: lê um preset do Lightroom (.dng exportado pelo celular, ou .xmp) e aplica na foto,
// direto no navegador. A foto original nunca é alterada.
//
// As constantes K foram calibradas com um par antes/depois real: o preset "perfeito" (.dng), cuja foto
// original e a imagem gerada pelo próprio Lightroom vêm dentro do arquivo. Erro médio ~4 em 255.
export const K = { tempR: 0.0101, tempB: 0.0121, contraste: 0.5, realces: 0.15, sombras: 0.25, brancos: 0.2952, pretos: 0.05, vibracao: 1.234 };

const NEUTRA = [[0, 0], [255, 255]];
export const PRESET_PERFEITO = {
  nome: "perfeito", temperatura: 6, matiz: 0, exposicao: -0.15, contraste: -4, realces: -20, sombras: 12, brancos: 20, pretos: -16,
  clareza: -4, vibracao: 17, saturacao: 0, curva: [[0, 0], [18, 19], [122, 128], [255, 237]], curvaR: NEUTRA, curvaG: NEUTRA, curvaB: NEUTRA, ignorados: []
};

// ---------- ler o arquivo do preset ----------
const num = (v) => { const n = parseFloat(String(v ?? "0").replace("+", "")); return Number.isFinite(n) ? n : 0; };
const curva = (xml, tag) => {
  const m = xml.match(new RegExp(`<crs:${tag}>([\\s\\S]*?)</crs:${tag}>`));
  const pts = m ? [...m[1].matchAll(/<rdf:li>\s*([-\d.]+)\s*,\s*([-\d.]+)\s*<\/rdf:li>/g)].map((p) => [+p[1], +p[2]]) : [];
  return pts.length >= 2 ? pts : NEUTRA;
};
// ajustes que o app ainda não reproduz (só avisamos se estiverem ligados no preset)
const NAO_SUPORTADOS = { Texture: "Textura", Dehaze: "Remoção de névoa", Sharpness: "Nitidez", LuminanceSmoothing: "Redução de ruído", GrainAmount: "Granulado", PostCropVignetteAmount: "Vinheta", ParametricShadows: "Curva paramétrica", ParametricDarks: "Curva paramétrica", ParametricLights: "Curva paramétrica", ParametricHighlights: "Curva paramétrica", SplitToningShadowSaturation: "Divisão de tons", SplitToningHighlightSaturation: "Divisão de tons", ColorGradeGlobalSat: "Gradação de cor", ColorGradeShadowSat: "Gradação de cor", ColorGradeMidtoneSat: "Gradação de cor", ColorGradeHighlightSat: "Gradação de cor", LensProfileEnable: "Correção de lente" };
const HSL = ["Hue", "Saturation", "Luminance"].flatMap((t) => ["Red", "Orange", "Yellow", "Green", "Aqua", "Blue", "Purple", "Magenta"].map((c) => `${t}Adjustment${c}`));

export function lerXmp(texto) {
  const i = texto.indexOf("<x:xmpmeta"), j = texto.indexOf("</x:xmpmeta>");
  if (i < 0 || j < 0) throw new Error("Não encontrei os ajustes nesse arquivo. Use o .dng de preset exportado do Lightroom.");
  const xml = texto.slice(i, j + 12);
  const tag = (xml.match(/<rdf:Description[^>]*>/) || [""])[0];
  const a = {}; for (const m of tag.matchAll(/crs:([A-Za-z0-9]+)="([^"]*)"/g)) a[m[1]] = m[2];
  if (!Object.keys(a).length) throw new Error("Esse arquivo não tem ajustes do Lightroom.");
  const ignorados = [...new Set([
    ...Object.keys(NAO_SUPORTADOS).filter((k) => num(a[k]) !== 0 && !/^Parametric(Shadow|Midtone|Highlight)Split$/.test(k)).map((k) => NAO_SUPORTADOS[k]),
    ...(HSL.some((k) => num(a[k]) !== 0) ? ["Cores (HSL)"] : [])
  ])];
  if (Math.abs(num(a.Clarity2012)) >= 10) ignorados.push("Clareza");
  return {
    nome: a.Name || (xml.match(/crs:Name="([^"]*)"/) || [])[1] || "Preset",
    temperatura: num(a.IncrementalTemperature), matiz: num(a.IncrementalTint), exposicao: num(a.Exposure2012), contraste: num(a.Contrast2012),
    realces: num(a.Highlights2012), sombras: num(a.Shadows2012), brancos: num(a.Whites2012), pretos: num(a.Blacks2012),
    clareza: num(a.Clarity2012), vibracao: num(a.Vibrance), saturacao: num(a.Saturation),
    curva: curva(xml, "ToneCurvePV2012"), curvaR: curva(xml, "ToneCurvePV2012Red"), curvaG: curva(xml, "ToneCurvePV2012Green"), curvaB: curva(xml, "ToneCurvePV2012Blue"), ignorados
  };
}
export async function lerPreset(arquivo) {
  const buf = new Uint8Array(await arquivo.arrayBuffer());
  let s = ""; for (let i = 0; i < buf.length; i += 32768) s += String.fromCharCode.apply(null, buf.subarray(i, i + 32768));
  try { return lerXmp(decodeURIComponent(escape(s))); } catch (e) { return lerXmp(s); }
}

// descrição em português para mostrar na tela
export function descreverLook(p) {
  const f = (v, d = 0) => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(d).replace(".", ",");
  const linhas = [["Temperatura", p.temperatura, 0], ["Exposição", p.exposicao, 2], ["Contraste", p.contraste, 0], ["Realces", p.realces, 0], ["Sombras", p.sombras, 0], ["Brancos", p.brancos, 0], ["Pretos", p.pretos, 0], ["Vibração", p.vibracao, 0], ["Saturação", p.saturacao, 0], ["Matiz", p.matiz, 0]]
    .filter(([, v]) => v !== 0).map(([n, v, d]) => `${n} ${f(v, d)}`);
  const custom = (c) => c.length !== 2 || c[0][1] !== 0 || c[1][1] !== 255;
  if (custom(p.curva)) linhas.push("Curva de tons personalizada");
  if (custom(p.curvaR) || custom(p.curvaG) || custom(p.curvaB)) linhas.push("Curvas por cor");
  return linhas;
}

// preset escolhido na aba Looks, guardado neste aparelho
const CHAVE = "sinal-look";
export function salvarLook(p) { try { localStorage.setItem(CHAVE, JSON.stringify(p)); } catch (e) {} }
export function lookSalvo() {
  try { const p = JSON.parse(localStorage.getItem(CHAVE)); if (p?.nome && Array.isArray(p.curva)) return p; } catch (e) {}
  return PRESET_PERFEITO;
}

// ---------- aplicar na foto ----------
const S2L = new Float32Array(256); for (let i = 0; i < 256; i++) { const v = i / 255; S2L[i] = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
const N_L2S = 8192, L2S = new Float32Array(N_L2S + 1); for (let i = 0; i <= N_L2S; i++) { const l = i / N_L2S; L2S[i] = l <= 0.0031308 ? 12.92 * l : 1.055 * Math.pow(l, 1 / 2.4) - 0.055; }
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// curva suave que não "ondula" (interpolação monótona, igual ao Lightroom na prática)
function lutCurva(pts) {
  const n = pts.length, xs = pts.map((p) => p[0] / 255), ys = pts.map((p) => p[1] / 255), lut = new Float32Array(1024);
  if (n === 2 && pts[0][1] === 0 && pts[1][1] === 255) { for (let i = 0; i < 1024; i++) lut[i] = i / 1023; return lut; }
  const h = [], d = []; for (let i = 0; i < n - 1; i++) { h[i] = xs[i + 1] - xs[i]; d[i] = (ys[i + 1] - ys[i]) / h[i]; }
  const ponta = (h0, h1, d0, d1) => { // inclinação nas pontas (fórmula de 3 pontos, a mesma do SciPy/Lightroom)
    let v = ((2 * h0 + h1) * d0 - h0 * d1) / (h0 + h1);
    if (Math.sign(v) !== Math.sign(d0)) v = 0; else if (Math.sign(d0) !== Math.sign(d1) && Math.abs(v) > 3 * Math.abs(d0)) v = 3 * d0;
    return v;
  };
  const m = new Array(n);
  if (n > 2) { m[0] = ponta(h[0], h[1], d[0], d[1]); m[n - 1] = ponta(h[n - 2], h[n - 3], d[n - 2], d[n - 3]); } else { m[0] = d[0]; m[n - 1] = d[0]; }
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) m[i] = 0;
    else { const w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1]; m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]); }
  }
  for (let k = 0; k < 1024; k++) {
    const x = k / 1023; let i = 0; while (i < n - 2 && x > xs[i + 1]) i++;
    if (x <= xs[0]) { lut[k] = ys[0]; continue; } if (x >= xs[n - 1]) { lut[k] = ys[n - 1]; continue; }
    const t = (x - xs[i]) / h[i], t2 = t * t, t3 = t2 * t;
    lut[k] = Math.min(1, Math.max(0, (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1]));
  }
  return lut;
}

// Aplica o look nos pixels (Uint8ClampedArray RGBA) e devolve o mesmo array. intensidade: 0 a 1.
// Versão rápida: o que depende de um canal só vira tabela pronta (256 valores); no pixel sobram poucas contas.
export function aplicarLook(pixels, p, intensidade = 1) {
  const gR = 1 + K.tempR * p.temperatura, gB = 1 - K.tempB * p.temperatura, gG = 1 - 0.0007 * p.matiz, ex = Math.pow(2, p.exposicao);
  const kc = 1 + (K.contraste * p.contraste) / 100, kh = (K.realces * p.realces) / 100, ks = (K.sombras * p.sombras) / 100;
  const branco = 1 - (K.brancos * p.brancos) / 100, preto = (-K.pretos * p.pretos) / 100, inv = 1 / Math.max(0.2, branco - preto);
  const vib = (K.vibracao * p.vibracao) / 100, sat = 1 + p.saturacao / 100, mix = Math.min(1, Math.max(0, intensidade));
  const l2s = (l) => L2S[Math.min(N_L2S, Math.max(0, (l * N_L2S + 0.5) | 0))];
  // 1) balanço de branco + exposição + contraste, por canal
  const etapa1 = (g) => { const t = new Float32Array(256); for (let v = 0; v < 256; v++) t[v] = 0.5 + (l2s(S2L[v] * g * ex) - 0.5) * kc; return t; };
  const tR = etapa1(gR), tG = etapa1(gG), tB = etapa1(gB);
  // 2) realces e sombras dependem da luminosidade do pixel
  const NF = 4096, dTab = new Float32Array(NF + 1);
  for (let i = 0; i <= NF; i++) { const L = i / NF; dTab[i] = kh * smooth(0.35, 1, L) + ks * (1 - smooth(0, 0.6, L)); }
  // 3) curva de tons (geral + por cor) numa tabela só por canal
  const cM = lutCurva(p.curva), cR = lutCurva(p.curvaR), cG = lutCurva(p.curvaG), cB = lutCurva(p.curvaB);
  const juntar = (c) => { const t = new Float32Array(1024); for (let i = 0; i < 1024; i++) t[i] = c[(cM[i] * 1023 + 0.5) | 0]; return t; };
  const uR = juntar(cR), uG = juntar(cG), uB = juntar(cB);
  const n = pixels.length;
  for (let i = 0; i < n; i += 4) {
    const r0 = pixels[i], g0 = pixels[i + 1], b0 = pixels[i + 2];
    let r = tR[r0], g = tG[g0], b = tB[b0];
    let L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const f = 1 + dTab[L <= 0 ? 0 : L >= 1 ? NF : (L * NF + 0.5) | 0] / (L > 1e-4 ? L : 1e-4);
    r *= f; g *= f; b *= f;
    r = r < 0 ? 0 : r > 1 ? 1 : r; g = g < 0 ? 0 : g > 1 ? 1 : g; b = b < 0 ? 0 : b > 1 ? 1 : b;
    r = (r - preto) * inv; g = (g - preto) * inv; b = (b - preto) * inv;
    r = r < 0 ? 0 : r > 1 ? 1 : r; g = g < 0 ? 0 : g > 1 ? 1 : g; b = b < 0 ? 0 : b > 1 ? 1 : b;
    L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const mx = r > g ? (r > b ? r : b) : (g > b ? g : b), mn = r < g ? (r < b ? r : b) : (g < b ? g : b);
    const q = (1 + vib * (1 - (mx - mn) / (mx > 1e-4 ? mx : 1e-4))) * sat;
    r = L + (r - L) * q; g = L + (g - L) * q; b = L + (b - L) * q;
    r = uR[((r < 0 ? 0 : r > 1 ? 1 : r) * 1023 + 0.5) | 0] * 255; g = uG[((g < 0 ? 0 : g > 1 ? 1 : g) * 1023 + 0.5) | 0] * 255; b = uB[((b < 0 ? 0 : b > 1 ? 1 : b) * 1023 + 0.5) | 0] * 255;
    if (mix === 1) { pixels[i] = r; pixels[i + 1] = g; pixels[i + 2] = b; }
    else { pixels[i] = r0 + (r - r0) * mix; pixels[i + 1] = g0 + (g - g0) * mix; pixels[i + 2] = b0 + (b - b0) * mix; }
  }
  return pixels;
}
