// Cria, consulta ou desativa o link público das fotos de um culto (estilo "WeTransfer").
// Só quem é da equipe (não visitante) mexe nos links; quem recebe o link vê as fotos sem login.
const crypto = require("crypto");
const { init, corsHeaders, exigirUsuario, HttpErro } = require("./_shared");

exports.handler = async (event) => {
  const headers = corsHeaders();
  if (event.httpMethod === "OPTIONS") return { statusCode: 200, headers, body: "" };
  if (event.httpMethod !== "POST") return { statusCode: 405, headers, body: JSON.stringify({ erro: "Use POST." }) };
  try {
    const quem = await exigirUsuario(event);
    if (["visitante", "lider"].includes(quem.papel)) throw new HttpErro(403, "Sem permissão.");
    const corpo = JSON.parse(event.body || "{}");
    const cultoId = String(corpo.cultoId || "").trim();
    const acao = ["obter", "criar", "desativar"].includes(corpo.acao) ? corpo.acao : "obter";
    if (!cultoId || cultoId.length > 80 || cultoId.includes("/")) throw new HttpErro(400, "Culto inválido.");

    const { db } = init();
    const culto = await db.collection("cultos").doc(cultoId).get();
    if (!culto.exists) throw new HttpErro(404, "Culto não encontrado.");

    const site = process.env.URL || process.env.DEPLOY_PRIME_URL || `https://${event.headers["x-forwarded-host"] || event.headers.host}`;
    const col = db.collection("linksFotos");
    const agora = Date.now();
    const ativos = (await col.where("cultoId", "==", cultoId).where("ativo", "==", true).get()).docs
      .filter((d) => (d.data().expiraEm?.toMillis?.() || 0) > agora);

    const total = async () => {
      const n = (await db.collection("cultos").doc(cultoId).collection("fotos").count().get()).data().count;
      const c = culto.data();
      return n + (c.fotoPregador ? 1 : 0) + (c.fotoLouvor ? 1 : 0);
    };
    const resumo = async (doc) => ({ url: `${site}/f/${doc.id}`, expiraEm: doc.data().expiraEm.toMillis(), fotos: await total() });

    if (acao === "desativar") {
      const todos = await col.where("cultoId", "==", cultoId).where("ativo", "==", true).get();
      await Promise.all(todos.docs.map((d) => d.ref.update({ ativo: false, desativadoEm: new Date() })));
      return { statusCode: 200, headers, body: JSON.stringify({ link: null }) };
    }
    if (acao === "obter") {
      return { statusCode: 200, headers, body: JSON.stringify({ link: ativos[0] ? await resumo(ativos[0]) : null, fotos: await total() }) };
    }

    const dias = Math.min(30, Math.max(1, parseInt(corpo.dias, 10) || 7));
    const expiraEm = new Date(agora + dias * 86400000);
    let doc = ativos[0];
    if (doc) await doc.ref.update({ expiraEm });
    else {
      const ref = col.doc(crypto.randomBytes(12).toString("base64url"));
      await ref.set({ cultoId, ativo: true, criadoPor: quem.nome || quem.uid, criadoEm: new Date(), expiraEm });
      doc = await ref.get();
    }
    return { statusCode: 200, headers, body: JSON.stringify({ link: await resumo(await doc.ref.get()) }) };
  } catch (e) {
    if (e instanceof HttpErro) return { statusCode: e.status, headers, body: JSON.stringify({ erro: e.message }) };
    console.error("criar-link-fotos:", e);
    return { statusCode: 500, headers, body: JSON.stringify({ erro: "Erro interno." }) };
  }
};
