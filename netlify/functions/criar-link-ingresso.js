const crypto = require("crypto");
const { init, corsHeaders, HttpErro, tratarErro } = require("./_shared");
const sha256 = value => crypto.createHash("sha256").update(String(value)).digest("hex");
const novoCodigo = () => crypto.randomBytes(9).toString("base64url");
exports.handler = async event => {
  const headers = corsHeaders();
  if (event.httpMethod === "OPTIONS") return { statusCode: 200, headers, body: "" };
  if (event.httpMethod !== "POST") return { statusCode: 405, headers, body: JSON.stringify({ erro: "Método não permitido" }) };
  try {
    const { eventoId, token } = JSON.parse(event.body || "{}");
    if (!eventoId || !/^[a-f0-9]{64}$/i.test(String(token || ""))) throw new HttpErro(400, "Dados do ingresso incompletos.");
    const { db } = init();
    const ref = db.collection("eventos").doc(String(eventoId));
    const snap = await ref.collection("inscricoes").where("ticketTokenHash", "==", sha256(token)).limit(1).get();
    if (snap.empty) throw new HttpErro(404, "Ingresso não encontrado.");
    let codigo = "";
    for (let i=0; i<4; i++) {
      const tentativa = novoCodigo(), linkRef = db.collection("_linksIngressos").doc(tentativa);
      const criado = await db.runTransaction(async tx => {
        const atual = await tx.get(linkRef);
        if (atual.exists) return false;
        tx.create(linkRef, { eventoId: String(eventoId), token, criadoEm: new Date() });
        return true;
      });
      if (criado) { codigo = tentativa; break; }
    }
    if (!codigo) throw new HttpErro(503, "Não foi possível criar um link curto. Tente novamente.");
    return { statusCode: 200, headers, body: JSON.stringify({ ok: true, url: `${process.env.URL || ""}/i/${codigo}` }) };
  } catch (e) {
    if (e instanceof HttpErro) return { statusCode: e.status, headers, body: JSON.stringify({ erro: e.message }) };
    return tratarErro(e);
  }
};
