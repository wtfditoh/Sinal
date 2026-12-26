// Notifica a equipe de Mídia quando um novo pedido de departamento é criado.
// Aceita pedido público recente ou líder autenticado do departamento correspondente.
const { getMessaging } = require("firebase-admin/messaging");
const { init, resposta, corsHeaders, exigirUsuario, HttpErro, tratarErro } = require("./_shared");
const SITE = process.env.URL || process.env.DEPLOY_PRIME_URL || "";

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") return { statusCode: 200, headers: corsHeaders(), body: "" };
  if (event.httpMethod !== "POST") return resposta(405, { erro: "Método não permitido" });
  try {
    const { db } = init();
    const { pedidoId, tipo } = JSON.parse(event.body || "{}");
    if (!/^[A-Za-z0-9]{1,40}$/.test(pedidoId || "")) throw new HttpErro(400, "Pedido inválido");
    const ref = db.collection("pedidosDep").doc(pedidoId);
    const snap = await ref.get();
    if (!snap.exists) throw new HttpErro(404, "Pedido não encontrado");
    const pedido = snap.data();

    const authHeader = event.headers.authorization || event.headers.Authorization || "";
    const criado = pedido.criadoEm && typeof pedido.criadoEm.toMillis === "function" ? pedido.criadoEm.toMillis() : 0;
    const recente = criado && Date.now() - criado <= 15 * 60 * 1000;
    if (authHeader.startsWith("Bearer ")) {
      const usuario = await exigirUsuario(event);
      if (usuario.papel === "lider") {
        const perfil = await db.collection("usuarios").doc(usuario.uid).get();
        if (!perfil.exists || perfil.data().departamento !== pedido.dep) throw new HttpErro(403, "Sem permissão para este departamento");
      } else if (usuario.papel !== "admin" && !recente) {
        throw new HttpErro(403, "Pedido fora da janela de notificação");
      }
    } else if (!recente) {
      throw new HttpErro(403, "Pedido fora da janela de notificação");
    }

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
        notification: {
          title: "📥 Nova solicitação de departamento",
          body: `${String(pedido.titulo || tipo || "Novo pedido").slice(0, 100)} · ${String(pedido.dep || "Departamento")}`
        },
        webpush: { notification: { icon: `${SITE}/icon-192.png`, badge: `${SITE}/icon-192.png` }, fcmOptions: { link: `${SITE}/central-midia.html` } }
      });
      enviados = r.successCount;
    }
    await ref.update({ notificacaoMidiaEm: new Date(), notificacaoMidiaEnviados: enviados });
    return resposta(200, { enviados });
  } catch (erro) {
    return tratarErro(erro);
  }
};
