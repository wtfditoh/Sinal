// Contas de estoque da cantina (usadas na página pública e no painel).
// O servidor guarda em cantina.reservado: { <produto>: n, <produto>_<sabor>: n }.
export const lim = (v) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
export const usado = (c, pid, sid) => Number(c?.reservado?.[sid ? `${pid}_${sid}` : pid] || 0);
export const restamSabor = (c, p, s) => { const l = lim(s.estoque); return l === null ? Infinity : Math.max(0, l - usado(c, p.id, s.id)); };
export function restamProduto(c, p) {
  const l = lim(p.estoque); let r = l === null ? Infinity : Math.max(0, l - usado(c, p.id));
  if (p.sabores?.length) r = Math.min(r, p.sabores.reduce((t, s) => t + restamSabor(c, p, s), 0));
  return r;
}
export const emojiDe = (txt) => { const t = (txt || "").toLowerCase(); return /salgad|coxinh|past[eé]l|empad|esfih|p[aã]o/.test(t) ? "🥟" : /doce|bolo|brigad|torta|pudim|sobremes/.test(t) ? "🍰" : /bebid|suco|caf[eé]|refri|[aá]gua|ch[aá]/.test(t) ? "🥤" : /combo|kit|promo/.test(t) ? "🎁" : /lanche|hamb|cachorro|hot/.test(t) ? "🌭" : "🍽️"; };
