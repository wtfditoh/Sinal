// Avisa o líder quando a equipe de Mídia atualiza uma solicitação de evento.
const { getMessaging } = require("firebase-admin/messaging");
const { init, resposta, corsHeaders, exigirAdmin, HttpErro, tratarErro } = require("./_shared");
const SITE = process.env.SITE_URL || process.env.URL || process.env.DEPLOY_PRIME_URL || "";
const TITULOS = { em_analise: "👀 A Mídia está analisando seu evento", criado: "🎉 Seu evento foi criado", recusado: "Atualização sobre seu pedido de evento", novo: "Seu pedido de evento foi recebido" };
exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") return { statusCode: 200, headers: corsHeaders(), body: "" };
  if (event.httpMethod !== "POST") return resposta(405, { erro: "Método não permitido" });
  try {
    await exigirAdmin(event);
    const { db } = init();
    const { pedidoId, status } = JSON.parse(event.body || "{}");
    if (!/^[A-Za-z0-9]{1,40}$/.test(pedidoId || "") || !TITULOS[status]) throw new HttpErro(400, "Dados inválidos");
    const snap = await db.collection("pedidosEventoDept").doc(pedidoId).get();
    if (!snap.exists) throw new HttpErro(404, "Solicitação não encontrada");
    const pedido = snap.data();
    const pessoas = await db.collection("usuarios").where("departamento", "==", pedido.dep).get();
    const tokens = [...new Set(pessoas.docs.map((d) => d.data()).filter((u) => u.papel === "lider" && !u.bloqueado).flatMap((u) => [...(u.pushTokens || []), u.push?.token]).filter((t) => typeof t === "string" && t))].slice(0, 500);
    if (!tokens.length) return resposta(200, { enviados: 0 });
    const r = await getMessaging().sendEachForMulticast({
      tokens,
      notification: { title: TITULOS[status], body: String(pedido.titulo || "Solicitação de evento").slice(0, 110) },
      webpush: { notification: { icon: `${SITE}/icon-192.png` }, fcmOptions: { link: `${SITE}/lider.html?aba=rotina` } }
    });
    return resposta(200, { enviados: r.successCount });
  } catch (erro) { return tratarErro(erro); }
};
