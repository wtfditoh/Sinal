const { init } = require("./_shared");
const SITE = process.env.URL || process.env.DEPLOY_PRIME_URL || "";
const esc = (v) => String(v || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

// Link bonito para o grupo da igreja: mostra a capa e o nome da cantina, e abre a página de reservas.
exports.handler = async (event) => {
  try {
    const q = event.queryStringParameters || {};
    let id = String(q.id || q.c || "").trim();
    if (!id) { const m = String(event.path || event.rawUrl || "").match(/\/cantina\/([^/?#]+)/); if (m) id = decodeURIComponent(m[1]); }
    const h = event.headers || {}, host = h["x-forwarded-host"] || h.host || "", site = SITE || (host ? `${h["x-forwarded-proto"] || "https"}://${host}` : "");
    if (!id || id.includes("/")) return { statusCode: 400, headers: { "Content-Type": "text/html; charset=utf-8" }, body: "Link incompleto. Peça um novo link à equipe." };
    const { db } = init();
    const snap = await db.collection("cantinas").doc(id).get();
    if (!snap.exists) return { statusCode: 404, headers: { "Content-Type": "text/html; charset=utf-8" }, body: "Cantina não encontrada." };
    const c = snap.data(), titulo = esc(c.nome || "Cantina"), desc = esc((c.descricao || "Reserve pelo celular e pague com Pix.").slice(0, 240));
    const img = esc(c.banner || `${site}/icon-512.png`), destino = `${site}/cantina.html?c=${encodeURIComponent(id)}`, canon = `${site}/cantina/${encodeURIComponent(id)}`;
    const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${titulo}</title><meta name="description" content="${desc}">
<meta property="og:type" content="website"><meta property="og:title" content="${titulo}"><meta property="og:description" content="${desc}"><meta property="og:image" content="${img}"><meta property="og:url" content="${esc(canon)}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${titulo}"><meta name="twitter:image" content="${img}">
<meta http-equiv="refresh" content="0; url=${esc(destino)}"><script>location.replace(${JSON.stringify(destino)})</script></head><body><p>Abrindo <a href="${esc(destino)}">${titulo}</a>…</p></body></html>`;
    return { statusCode: 200, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=60, s-maxage=300" }, body: html };
  } catch (e) {
    console.error("Preview cantina:", e);
    return { statusCode: 500, headers: { "Content-Type": "text/html; charset=utf-8" }, body: "Não foi possível abrir a cantina." };
  }
};
