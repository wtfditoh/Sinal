// Notifica a Equipe de Mídia quando a liderança cria uma programação ou comunicado.
const { getMessaging } = require("firebase-admin/messaging");
const { init, resposta, corsHeaders, exigirUsuario, HttpErro, tratarErro } = require("./_shared");
const SITE = process.env.SITE_URL || process.env.URL || process.env.DEPLOY_PRIME_URL || "";
const COLECOES = { programacao: "programacoesDept", comunicado: "comunicadosDept" };

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") return { statusCode: 200, headers: corsHeaders(), body: "" };
  if (event.httpMethod !== "POST") return resposta(405, { erro: "Método não permitido" });
  try {
    const usuario = await exigirUsuario(event);
    if (usuario.papel !== "lider") throw new HttpErro(403, "Apenas a liderança pode publicar na rotina do departamento");
    const { db } = init();
    const { tipo, itemId } = JSON.parse(event.body || "{}");
    const colecao = COLECOES[tipo];
    if (!colecao || !/^[A-Za-z0-9]{1,40}$/.test(itemId || "")) throw new HttpErro(400, "Registro inválido");
    const ref = db.collection(colecao).doc(itemId);
    const snap = await ref.get();
    if (!snap.exists) throw new HttpErro(404, "Registro não encontrado");
    const item = snap.data();
    const perfil = await db.collection("usuarios").doc(usuario.uid).get();
    if (!perfil.exists || perfil.data().departamento !== item.dep || item.autorUid !== usuario.uid) throw new HttpErro(403, "Sem acesso a este registro");
    if (item.notificacaoMidiaEm) return resposta(200, { enviados: 0, duplicado: true });

    const usuarios = await db.collection("usuarios").get();
    const tokens = [...new Set(usuarios.docs.flatMap((d) => {
      const u = d.data();
      if (u.bloqueado || u.papel === "lider" || u.papel === "visitante") return [];
      return [...(Array.isArray(u.pushTokens) ? u.pushTokens : []), u.push?.token].filter((t) => typeof t === "string" && t);
    }))].slice(0, 500);
    let enviados = 0;
    if (tokens.length) {
      const comunicado = tipo === "comunicado";
      const r = await getMessaging().sendEachForMulticast({
        tokens,
        notification: { title: comunicado ? "📣 Novo comunicado de departamento" : "📅 Nova programação de departamento", body: `${String(item.titulo || "Novo registro").slice(0, 90)} · ${String(item.departamentoNome || item.dep || "Departamento")}` },
        webpush: { notification: { icon: `${SITE}/icon-192.png`, badge: `${SITE}/icon-192.png` }, fcmOptions: { link: `${SITE}/central-midia.html?aba=rotina` } }
      });
      enviados = r.successCount;
    }
    await ref.update({ notificacaoMidiaEm: new Date(), notificacaoMidiaEnviados: enviados });
    return resposta(200, { enviados });
  } catch (erro) { return tratarErro(erro); }
};
