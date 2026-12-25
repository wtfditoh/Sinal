// Avisa só as lideranças do departamento dono do pedido. Chamada apenas pela Mídia (admin).
const { getMessaging } = require("firebase-admin/messaging");
const { init, resposta, corsHeaders, exigirAdmin, tratarErro, HttpErro } = require("./_shared");
const SITE = process.env.SITE_URL || process.env.URL || "";
const AVISOS = {
  visualizado: "👀 A Mídia viu seu pedido",
  respondido: "💬 A Mídia respondeu seu pedido",
  producao: "🎨 Seu pedido está em produção",
  concluido: "✅ Seu pedido ficou pronto!",
  material: "🎁 Seu material chegou!",
  mensagem: "💬 Mensagem nova da Mídia"
};

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") return { statusCode: 200, headers: corsHeaders(), body: "" };
  if (event.httpMethod !== "POST") return resposta(405, { erro: "Método não permitido" });
  try {
    await exigirAdmin(event);
    const { db } = init();
    const { pedidoId, aviso } = JSON.parse(event.body || "{}");
    if (!/^[A-Za-z0-9]{1,40}$/.test(pedidoId || "") || !AVISOS[aviso]) throw new HttpErro(400, "Dados inválidos");
    const pedido = (await db.collection("pedidosDep").doc(pedidoId).get()).data();
    if (!pedido) throw new HttpErro(404, "Pedido não encontrado");
    const pessoas = await db.collection("usuarios").where("departamento", "==", pedido.dep).get();
    const tokens = [...new Set(pessoas.docs.map((d) => d.data())
      .filter((u) => u.papel === "lider" && !u.bloqueado)
      .flatMap((u) => [...(u.pushTokens || []), u.push?.token]).filter(Boolean))].slice(0, 500);
    if (!tokens.length) return resposta(200, { enviados: 0 });
    const r = await getMessaging().sendEachForMulticast({
      tokens,
      notification: { title: AVISOS[aviso], body: String(pedido.titulo).slice(0, 120) },
      webpush: { notification: { icon: `${SITE}/icon-192.png` }, fcmOptions: { link: `${SITE}/lider.html?p=${pedidoId}` } }
    });
    return resposta(200, { enviados: r.successCount });
  } catch (erro) {
    return tratarErro(erro);
  }
};
