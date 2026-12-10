const crypto = require("crypto");
const { init, corsHeaders, HttpErro, tratarErro } = require("./_shared");
const sha256 = value => crypto.createHash("sha256").update(String(value)).digest("hex");
const normalizarTelefone = value => {
  let digits = String(value || "").replace(/\D/g, "");
  if (digits.startsWith("55") && digits.length >= 12) digits = digits.slice(2);
  return digits;
};
const tokenAleatorio = () => crypto.randomBytes(32).toString("hex");
const codigoCurtoAleatorio = () => crypto.randomBytes(9).toString("base64url");
const codigoValido = value => /^[A-Z0-9]{8}$/.test(String(value || ""));

exports.handler = async event => {
  const headers = corsHeaders();
  if (event.httpMethod === "OPTIONS") return { statusCode: 200, headers, body: "" };
  if (event.httpMethod !== "POST") return { statusCode: 405, headers, body: JSON.stringify({ erro: "Método não permitido" }) };
  try {
    const body = JSON.parse(event.body || "{}");
    const eventoId = String(body.eventoId || "");
    const telefone = normalizarTelefone(body.telefone);
    const codigo = String(body.codigo || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!eventoId || telefone.length < 10 || telefone.length > 13 || !codigoValido(codigo))
      throw new HttpErro(400, "Informe o WhatsApp e o código de recuperação corretamente.");

    const { db } = init();
    const ip = event.headers["x-nf-client-connection-ip"] || event.headers["x-forwarded-for"] || "unknown";
    const rateId = sha256(`${eventoId}:${telefone}:${String(ip).split(",")[0].trim()}`);
    const rateRef = db.collection("_limitesRecuperacao").doc(rateId);
    const agora = Date.now();
    const permitido = await db.runTransaction(async tx => {
      const snap = await tx.get(rateRef);
      const dados = snap.exists ? snap.data() : {};
      const janelaAtiva = Number(dados.inicio || 0) > agora - 60 * 60 * 1000;
      const tentativas = janelaAtiva ? Number(dados.tentativas || 0) : 0;
      if (tentativas >= 8) return false;
      tx.set(rateRef, { inicio: janelaAtiva ? dados.inicio : agora, tentativas: tentativas + 1, atualizadoEm: new Date() });
      return true;
    });
    if (!permitido) throw new HttpErro(429, "Muitas tentativas. Aguarde um pouco e tente novamente.");

    const eventoRef = db.collection("eventos").doc(eventoId);
    const eventoSnap = await eventoRef.get();
    if (!eventoSnap.exists) throw new HttpErro(404, "Não foi possível localizar uma inscrição com esses dados.");
    const registros = await eventoRef.collection("inscricoes").where("telefoneNormalizado", "==", telefone).get();
    const codigoHash = sha256(codigo);
    const encontrados = registros.docs.filter(doc => {
      const dado = doc.data();
      const hash = String(dado.recoveryCodeHash || "");
      return hash.length === codigoHash.length && crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(codigoHash));
    });
    if (!encontrados.length) throw new HttpErro(404, "Não foi possível localizar uma inscrição com esses dados.");

    const ingressos = [];
    for (const registro of encontrados) {
      const dado = registro.data();
      if (!dado.ticketId || !dado.ticketTokenHash) continue;
      if (!["confirmado", "pago"].includes(String(dado.status || "").toLowerCase())) {
        throw new HttpErro(409, "A inscrição foi encontrada, mas o pagamento ainda aguarda confirmação da equipe.");
      }
      const novoToken = tokenAleatorio();
      await registro.ref.update({ ticketTokenHash: sha256(novoToken), ticketTokenAtualizadoEm: new Date() });
      let url = `${process.env.URL || ""}/ingresso.html?e=${encodeURIComponent(eventoId)}&t=${novoToken}`;
      for (let tentativa = 0; tentativa < 4; tentativa++) {
        const codigo = codigoCurtoAleatorio();
        const linkRef = db.collection("_linksIngressos").doc(codigo);
        const criado = await db.runTransaction(async tx => {
          const atual = await tx.get(linkRef);
          if (atual.exists) return false;
          tx.create(linkRef, { eventoId, token: novoToken, criadoEm: new Date() });
          return true;
        });
        if (criado) { url = `${process.env.URL || ""}/i/${codigo}`; break; }
      }
      ingressos.push({ nome: dado.nome || "Participante", url });
    }
    if (!ingressos.length) throw new HttpErro(404, "Não foi possível localizar um ingresso disponível com esses dados.");
    return { statusCode: 200, headers, body: JSON.stringify({ ok: true, ingressos }) };
  } catch (error) {
    if (error instanceof HttpErro) return { statusCode: error.status, headers, body: JSON.stringify({ erro: error.message }) };
    return tratarErro(error);
  }
};
