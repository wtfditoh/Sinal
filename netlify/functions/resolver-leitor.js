const { init, corsHeaders, HttpErro, tratarErro } = require("./_shared");
exports.handler = async event => {
  const headers = corsHeaders();
  if (event.httpMethod === "OPTIONS") return { statusCode: 200, headers, body: "" };
  if (event.httpMethod !== "POST") return { statusCode: 405, headers, body: JSON.stringify({ erro: "Método não permitido" }) };
  try {
    const { codigo } = JSON.parse(event.body || "{}");
    if (!/^[A-Za-z0-9_-]{8,12}$/.test(String(codigo || ""))) throw new HttpErro(400, "Link inválido.");
    const { db } = init();
    const link = await db.collection("_linksLeitor").doc(String(codigo)).get();
    if (!link.exists) throw new HttpErro(404, "Link de leitor não encontrado ou revogado.");
    const eventoId = String(link.data().eventoId || "");
    const eventoRef = db.collection("eventos").doc(eventoId);
    const [evento, segredo] = await Promise.all([eventoRef.get(), eventoRef.collection("privado").doc("leitor").get()]);
    if (!evento.exists || !segredo.exists || segredo.data().codigoCurto !== codigo || !segredo.data().chave)
      throw new HttpErro(403, "Este link de leitor foi revogado.");
    const ev = evento.data();
    return { statusCode: 200, headers, body: JSON.stringify({ ok: true, eventoId, chave: segredo.data().chave, nome: ev.nome || "Evento", banner: ev.banner || null, corCapa: ev.corCapa || null }) };
  } catch (e) {
    if (e instanceof HttpErro) return { statusCode: e.status, headers, body: JSON.stringify({ erro: e.message }) };
    return tratarErro(e);
  }
};
