const crypto = require("crypto");
const { init, corsHeaders, HttpErro, exigirAdmin, tratarErro } = require("./_shared");
const sha256 = value => crypto.createHash("sha256").update(String(value)).digest("hex");
const novaChave = () => crypto.randomBytes(32).toString("hex");

exports.handler = async event => {
  const headers = corsHeaders();
  if (event.httpMethod === "OPTIONS") return { statusCode: 200, headers, body: "" };
  if (event.httpMethod !== "POST") return { statusCode: 405, headers, body: JSON.stringify({ erro: "Método não permitido" }) };
  try {
    await exigirAdmin(event);
    const { eventoId, acao = "obter" } = JSON.parse(event.body || "{}");
    if (!eventoId || !["obter", "novo"].includes(acao)) throw new HttpErro(400, "Solicitação inválida");
    const { db } = init();
    const eventoRef = db.collection("eventos").doc(String(eventoId));
    // A chave em texto puro fica em um documento privado (sem regra pública de leitura).
    // O documento público do evento guarda somente o hash usado na validação do QR.
    const segredoRef = eventoRef.collection("privado").doc("leitor");
    const chave = await db.runTransaction(async tx => {
      const [eventoSnap, segredoSnap] = await Promise.all([tx.get(eventoRef), tx.get(segredoRef)]);
      if (!eventoSnap.exists) throw new HttpErro(404, "Evento não encontrado");
      const atual = segredoSnap.exists ? segredoSnap.data().chave : null;
      const precisaGerar = acao === "novo" || !atual;
      const valor = precisaGerar ? novaChave() : atual;
      tx.set(segredoRef, { chave: valor, atualizadoEm: new Date() });
      tx.update(eventoRef, { controleEntrada: true, chaveLeitorHash: sha256(valor), chaveLeitorAtualizadaEm: new Date() });
      return valor;
    });
    return { statusCode: 200, headers, body: JSON.stringify({ ok: true, chave }) };
  } catch (error) {
    if (error instanceof HttpErro) return { statusCode: error.status, headers, body: JSON.stringify({ erro: error.message }) };
    return tratarErro(error);
  }
};
