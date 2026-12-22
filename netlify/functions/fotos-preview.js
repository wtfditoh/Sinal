// Página que o WhatsApp/Instagram lê ao colar o link: mostra o cartão com a primeira foto,
// e leva a pessoa direto para a galeria (fotos.html).
const { init } = require("./_shared");
const esc = (v) => String(v || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function pegarToken(event) {
  let t = event.queryStringParameters?.t;
  if (!t) {
    const m = String(event.rawUrl || event.path || "").match(/\/f\/([A-Za-z0-9_-]+)/);
    t = m && m[1];
  }
  return /^[A-Za-z0-9_-]{10,40}$/.test(t || "") ? t : "";
}

exports.handler = async (event) => {
  const h = event.headers || {};
  const site = process.env.URL || `${h["x-forwarded-proto"] || "https"}://${h["x-forwarded-host"] || h.host}`;
  const t = pegarToken(event);
  let titulo = "Fotos do culto", desc = "Abra para ver e baixar as fotos em qualidade original.", imagem = `${site}/icon-512.png`;
  try {
    if (t) {
      const { db } = init();
      const link = await db.collection("linksFotos").doc(t).get();
      if (link.exists && link.data().ativo && (link.data().expiraEm?.toMillis?.() || 0) > Date.now()) {
        const cultoRef = db.collection("cultos").doc(link.data().cultoId);
        const c = (await cultoRef.get()).data() || {};
        const primeira = (await cultoRef.collection("fotos").orderBy("criadoEm", "asc").limit(1).get()).docs[0]?.data();
        const n = (await cultoRef.collection("fotos").count().get()).data().count + (c.fotoPregador ? 1 : 0) + (c.fotoLouvor ? 1 : 0);
        const dia = c.data?.toDate ? c.data.toDate().toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Fortaleza" }) : "";
        titulo = `Fotos do ${c.tipo || "culto"}${dia ? " · " + dia : ""}`;
        desc = `${n} ${n === 1 ? "foto" : "fotos"} para baixar em qualidade original. Toque para abrir.`;
        imagem = primeira?.url || c.fotoPregador || c.fotoLouvor || imagem;
      }
    }
  } catch (e) { console.error("fotos-preview:", e); }
  const destino = `${site}/fotos.html?t=${encodeURIComponent(t)}`;
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(titulo)} · SINAL</title>
<meta name="description" content="${esc(desc)}"><meta property="og:type" content="website"><meta property="og:title" content="${esc(titulo)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:image" content="${esc(imagem)}"><meta property="og:url" content="${esc(`${site}/f/${t}`)}"><meta name="twitter:card" content="summary_large_image">
<meta http-equiv="refresh" content="0;url=${esc(destino)}"><script>location.replace(${JSON.stringify(destino)})</script></head><body style="font-family:system-ui;padding:24px">Abrindo as fotos… <a href="${esc(destino)}">toque aqui se não abrir</a></body></html>`;
  return { statusCode: 200, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=60, s-maxage=120" }, body: html };
};
