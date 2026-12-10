const { init } = require("./_shared");
const SITE = process.env.URL || process.env.DEPLOY_PRIME_URL || "";
const esc = v => String(v || "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
exports.handler = async event => {
  try {
    const id = String(event.queryStringParameters?.id || "").trim();
    if (!id) return { statusCode: 400, headers: { "Content-Type":"text/html; charset=utf-8" }, body: "Evento não informado." };
    const { db } = init();
    const snap = await db.collection("eventos").doc(id).get();
    if (!snap.exists) return { statusCode: 404, headers: { "Content-Type":"text/html; charset=utf-8" }, body: "Evento não encontrado." };
    const ev = snap.data();
    const title = esc(ev.nome || "Evento SINAL");
    const description = esc((ev.descricao || "Confira as informações e faça sua inscrição.") .slice(0, 240));
    const image = esc(ev.banner || `${SITE}/icon-512.png`);
    const destination = `${SITE}/inscricao.html?e=${encodeURIComponent(id)}`;
    const canonical = `${SITE}/evento/${encodeURIComponent(id)}`;
    const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · SINAL</title><meta name="description" content="${description}"><meta property="og:type" content="website"><meta property="og:site_name" content="SINAL"><meta property="og:title" content="${title}"><meta property="og:description" content="${description}"><meta property="og:image" content="${image}"><meta property="og:image:alt" content="Cartaz de ${title}"><meta property="og:url" content="${canonical}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${title}"><meta name="twitter:description" content="${description}"><meta name="twitter:image" content="${image}"><meta http-equiv="refresh" content="0;url=${destination}"></head><body><p>Abrindo ${title}… <a href="${destination}">Continuar para inscrição</a></p><script>location.replace(${JSON.stringify(destination)});</script></body></html>`;
    return { statusCode: 200, headers: { "Content-Type":"text/html; charset=utf-8", "Cache-Control":"public, max-age=60, s-maxage=300" }, body: html };
  } catch (e) {
    console.error("Preview evento:", e);
    return { statusCode: 500, headers: { "Content-Type":"text/html; charset=utf-8" }, body: "Não foi possível abrir o evento." };
  }
};
