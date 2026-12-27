// Notifica a equipe de Mídia quando uma liderança solicita a criação de um evento.
const { getMessaging } = require("firebase-admin/messaging");
const { init, resposta, corsHeaders, exigirUsuario, HttpErro, tratarErro } = require("./_shared");
const SITE = process.env.SITE_URL || process.env.URL || process.env.DEPLOY_PRIME_URL || "";

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") return { statusCode: 200, headers: corsHeaders(), body: "" };
  if (event.httpMethod !== "POST") return resposta(405, { erro: "Método não permitido" });
  try {
    const usuario = await exigirUsuario(event);
    if (usuario.papel !== "lider") throw new HttpErro(403, "Apenas líderes podem solicitar eventos");
    const { db } = init();
    const { pedidoId } = JSON.parse(event.body || "{}");
    if (!/^[A-Za-z0-9]{1,40}$/.test(pedidoId || "")) throw new HttpErro(400, "Solicitação inválida");
    const ref = db.collection("pedidosEventoDept").doc(pedidoId);
    const snap = await ref.get();
    if (!snap.exists) throw new HttpErro(404, "Solicitação não encontrada");
    const pedido = snap.data();
    const perfil = await db.collection("usuarios").doc(usuario.uid).get();
    if (!perfil.exists || perfil.data().departamento !== pedido.dep || pedido.autorUid !== usuario.uid) throw new HttpErro(403, "Sem acesso a esta solicitação");
    if (pedido.notificacaoMidiaEm) return resposta(200, { enviados: 0, duplicado: true });

    const usuarios = await db.collection("usuarios").get();
    const tokens = [...new Set(usuarios.docs.flatMap((d) => {
      const u = d.data();
      if (u.bloqueado || u.papel === "lider" || u.papel === "visitante") return [];
      return [...(Array.isArray(u.pushTokens) ? u.pushTokens : []), u.push?.token].filter((t) => typeof t === "string" && t);
    }))].slice(0, 500);
    let enviados = 0;
    if (tokens.length) {
      const r = await getMessaging().sendEachForMulticast({
        tokens,
        notification: { title: "🎟️ Pedido de criação de evento", body: `${String(pedido.titulo || "Novo evento").slice(0, 90)} · ${String(pedido.dep || "Departamento")}` },
        webpush: { notification: { icon: `${SITE}/icon-192.png`, badge: `${SITE}/icon-192.png` }, fcmOptions: { link: `${SITE}/central-midia.html?evento=${encodeURIComponent(pedidoId)}` } }
      });
      enviados = r.successCount;
    }
    await ref.update({ notificacaoMidiaEm: new Date(), notificacaoMidiaEnviados: enviados });
    return resposta(200, { enviados });
  } catch (erro) { return tratarErro(erro); }
};
