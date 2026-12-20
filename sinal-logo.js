// SINAL — logo oficial (fonte única: usada pelo gerador, pela página de download e pelos ícones)
const D = "M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.6 5.6a9 9 0 0 0 0 12.8M18.4 5.6a9 9 0 0 1 0 12.8";
// Ícone do app: a logo ocupa o ícone inteiro (o celular arredonda os cantos sozinho)
export const PADRAO = { tile: 1, raio: 0, simb: 0.74, fundo: "violeta", estilo: "claro" };
const FUNDOS = { escuro: "#0B0920", claro: "#F5F4FC" };
const VIOLETA = [["0", "#3A22C9"], [".5", "#5B3DF5"], ["1", "#8A6CFF"]];

function cores(o) { const r = o.estilo === "roxo"; return { a: r ? "#5B3DF5" : "#FFFFFF", b: r ? "#7C5CFF" : "#C9BEFF", s: r ? "#FFFFFF" : "#5B3DF5" }; }
function geo(S, o) { const T = S * o.tile, x = (S - T) / 2; return { T, x, r: T * o.raio, k: (T * (o.simb || 0.62)) / 24 }; }
function pts(x0, y0, S, deg) { const a = deg * Math.PI / 180, dx = Math.sin(a), dy = -Math.cos(a), h = S * (Math.abs(dx) + Math.abs(dy)) / 2; return [x0 + S / 2 - dx * h, y0 + S / 2 - dy * h, x0 + S / 2 + dx * h, y0 + S / 2 + dy * h]; }

export function desenhar(ctx, S, o = PADRAO) {
  const { T, x, r, k } = geo(S, o), c = cores(o), solta = o.fundo === "transparente";
  ctx.clearRect(0, 0, S, S);
  const sombra = !solta && o.tile < 0.99;
  if (!solta) {
    if (o.fundo === "violeta") { const p = pts(0, 0, S, 150), g = ctx.createLinearGradient(...p); VIOLETA.forEach(([s, col]) => g.addColorStop(+s, col)); ctx.fillStyle = g; }
    else ctx.fillStyle = FUNDOS[o.fundo];
    ctx.fillRect(0, 0, S, S);
    if (sombra) { ctx.shadowColor = "rgba(10,4,70,.45)"; ctx.shadowBlur = T * 0.22; ctx.shadowOffsetY = T * 0.09; }
  }
  const g2 = ctx.createLinearGradient(...pts(x, x, T, 135)); g2.addColorStop(0, c.a); g2.addColorStop(1, c.b);
  ctx.fillStyle = g2; ctx.beginPath(); ctx.roundRect(x, x, T, T, r); ctx.fill();
  ctx.shadowColor = "transparent"; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.save(); ctx.translate(x + T / 2 - 12 * k, x + T / 2 - 12 * k); ctx.scale(k, k);
  ctx.fillStyle = ctx.strokeStyle = c.s; ctx.lineWidth = 2.2; ctx.lineCap = "round";
  ctx.beginPath(); ctx.arc(12, 12, 1.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke(new Path2D(D)); ctx.restore();
}

export function svg(S, o = PADRAO) {
  const { T, x, r, k } = geo(S, o), c = cores(o), solta = o.fundo === "transparente", f = n => +n.toFixed(2);
  const p = pts(0, 0, S, 150), q = pts(x, x, T, 135);
  let bg = "";
  if (!solta) bg = o.fundo === "violeta"
    ? `<linearGradient id="bg" gradientUnits="userSpaceOnUse" x1="${f(p[0])}" y1="${f(p[1])}" x2="${f(p[2])}" y2="${f(p[3])}">${VIOLETA.map(([s, col]) => `<stop offset="${s}" stop-color="${col}"/>`).join("")}</linearGradient>`
    : "";
  const fill = o.fundo === "violeta" ? "url(#bg)" : FUNDOS[o.fundo];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}"><defs>${bg}<linearGradient id="t" gradientUnits="userSpaceOnUse" x1="${f(q[0])}" y1="${f(q[1])}" x2="${f(q[2])}" y2="${f(q[3])}"><stop offset="0" stop-color="${c.a}"/><stop offset="1" stop-color="${c.b}"/></linearGradient>${!solta && o.tile < 0.99 ? `<filter id="s" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="${f(T * 0.09)}" stdDeviation="${f(T * 0.11)}" flood-color="#0A0446" flood-opacity=".45"/></filter>` : ""}</defs>${solta ? "" : `<rect width="${S}" height="${S}" fill="${fill}"/>`}<rect x="${f(x)}" y="${f(x)}" width="${f(T)}" height="${f(T)}" rx="${f(r)}" fill="url(#t)"${!solta && o.tile < 0.99 ? ' filter="url(#s)"' : ""}/><g transform="translate(${f(x + T / 2 - 12 * k)} ${f(x + T / 2 - 12 * k)}) scale(${f(k * 1000) / 1000})" fill="${c.s}" stroke="${c.s}" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="1.8" stroke="none"/><path d="${D}" fill="none"/></g></svg>`;
}

export function baixarBlob(blob, nome) {
  const u = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = u; a.download = nome; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 2000);
}
export function baixarPng(S, o, nome) {
  const c = document.createElement("canvas"); c.width = c.height = S; desenhar(c.getContext("2d"), S, o);
  c.toBlob(b => baixarBlob(b, nome), "image/png");
}
export function baixarSvg(S, o, nome) { baixarBlob(new Blob([svg(S, o)], { type: "image/svg+xml" }), nome); }
