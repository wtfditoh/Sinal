const { init } = require("./_shared");
const SITE = process.env.URL || process.env.DEPLOY_PRIME_URL || "";
const esc = v => String(v || "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");

function obterEventoId(event) {
  const query = event.queryStringParameters || {};
  const multi = event.multiValueQueryStringParameters || {};
  let id = query.id || query.e || (multi.id && multi.id[0]) || (multi.e && multi.e[0]);
  if (id) return String(id).trim();

  // Netlify pode expor a URL original no rawUrl/rawQuery, dependendo do tipo de rewrite.
  for (const raw of [event.rawUrl, event.url]) {
    if (!raw) continue;
    try {
      const parsed = new URL(raw, "https://sinal.invalid");
      id = parsed.searchParams.get("id") || parsed.searchParams.get("e");
      if (id) return id.trim();
      const match = parsed.pathname.match(/\/evento\/([^/]+)\/?$/);
      if (match) return decodeURIComponent(match[1]);
    } catch {}
  }
  if (event.rawQuery) {
    const params = new URLSearchParams(event.rawQuery.replace(/^\?/, ""));
    id = params.get("id") || params.get("e");
    if (id) return id.trim();
  }
  const path = event.path || event.rawPath || event.requestContext?.http?.path || "";
  const match = String(path).match(/\/evento\/([^/]+)\/?$/);
  if (match) {
    try { return decodeURIComponent(match[1]); } catch { return match[1]; }
  }
  return "";
}

exports.handler = async event => {
  try {
    const id = obterEventoId(event);
    const headers = event.headers || {};
    const host = headers["x-forwarded-host"] || headers["host"] || "";
    const proto = headers["x-forwarded-proto"] || "https";
    const site = SITE || (host ? `${proto}://${host}` : "");
    if (!id) return { statusCode: 400, headers: { "Content-Type":"text/html; charset=utf-8", "Cache-Control":"no-store" }, body: "Link incompleto: não foi possível identificar o evento. Peça um novo link à equipe." };
    const { db } = init();
    const snap = await db.collection("eventos").doc(id).get();
    if (!snap.exists) return { statusCode: 404, headers: { "Content-Type":"text/html; charset=utf-8" }, body: "Evento não encontrado." };
    const ev = snap.data();
    const title = esc(ev.modo === "cantina" ? `🥟 ${ev.nome || "Cantina"} · Cantina SINAL` : (ev.nome || "Evento SINAL"));
    const description = esc((ev.modo === "cantina" ? (ev.descricao || "Confira o cardápio, escolha seus produtos e faça seu pedido pelo SINAL.") : (ev.descricao || "Confira as informações e faça sua inscrição.")).slice(0, 240));
    const image = esc(ev.banner || `${site}/icon-512.png`);
    const destination = `${site}/inscricao.html?e=${encodeURIComponent(id)}`;
    const canonical = `${site}/evento/${encodeURIComponent(id)}`;
    const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · SINAL</title><meta name="description" content="${description}"><meta property="og:type" content="website"><meta property="og:site_name" content="SINAL"><meta property="og:locale" content="pt_BR"><meta property="og:title" content="${title}"><meta property="og:description" content="${description}"><meta property="og:image" content="${image}"><meta property="og:image:alt" content="Cartaz de ${title}"><meta property="og:url" content="${canonical}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${title}"><meta name="twitter:description" content="${description}"><meta name="twitter:image" content="${image}"><meta http-equiv="refresh" content="0;url=${destination}"></head><body><p>Abrindo ${title}… <a href="${destination}">Continuar para inscrição</a></p><script>location.replace(${JSON.stringify(destination)});</script></body></html>`;
    return { statusCode: 200, headers: { "Content-Type":"text/html; charset=utf-8", "Cache-Control":"public, max-age=60, s-maxage=300" }, body: html };
  } catch (e) {
    console.error("Preview evento:", e);
    return { statusCode: 500, headers: { "Content-Type":"text/html; charset=utf-8" }, body: "Não foi possível abrir o evento." };
  }
};
