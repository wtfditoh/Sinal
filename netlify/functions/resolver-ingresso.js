const { init, corsHeaders, HttpErro, tratarErro } = require("./_shared");
exports.handler = async event => {
  const headers = corsHeaders();
  if (event.httpMethod === "OPTIONS") return { statusCode: 200, headers, body: "" };
  if (event.httpMethod !== "POST") return { statusCode: 405, headers, body: JSON.stringify({ erro: "Método não permitido" }) };
  try {
    const { codigo } = JSON.parse(event.body || "{}");
    if (!/^[A-Za-z0-9_-]{10,14}$/.test(String(codigo || ""))) throw new HttpErro(400, "Link inválido.");
    const { db } = init();
    const snap = await db.collection("_linksIngressos").doc(String(codigo)).get();
    if (!snap.exists) throw new HttpErro(404, "Este link de ingresso não foi encontrado.");
    const d = snap.data();
    return { statusCode: 200, headers, body: JSON.stringify({ ok: true, eventoId: d.eventoId, token: d.token }) };
  } catch (e) {
    if (e instanceof HttpErro) return { statusCode: e.status, headers, body: JSON.stringify({ erro: e.message }) };
    return tratarErro(e);
  }
};
