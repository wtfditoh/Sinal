const { init, resposta, corsHeaders, exigirAdmin, tratarErro, HttpErro } = require("./_shared");

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") return { statusCode: 200, headers: corsHeaders(), body: "" };
  if (event.httpMethod !== "POST") return resposta(405, { erro: "Método não permitido" });

  try {
    const quem = await exigirAdmin(event);
    const { auth, db } = init();
    const { uid, acao } = JSON.parse(event.body || "{}");

    if (!uid || !acao) return resposta(400, { erro: "UID e ação são obrigatórios" });
    if (uid === quem.uid && (acao === "bloquear" || acao === "excluir")) {
      throw new HttpErro(400, "Você não pode bloquear ou excluir a si mesmo");
    }

    if (acao === "bloquear") {
      await auth.updateUser(uid, { disabled: true });
      await db.collection("usuarios").doc(uid).update({ bloqueado: true, bloqueadoEm: new Date() });
      return resposta(200, { sucesso: true, mensagem: "Usuário bloqueado" });
    }
    if (acao === "desbloquear") {
      await auth.updateUser(uid, { disabled: false });
      await db.collection("usuarios").doc(uid).update({ bloqueado: false, desbloqueadoEm: new Date() });
      return resposta(200, { sucesso: true, mensagem: "Usuário desbloqueado" });
    }
    if (acao === "excluir") {
      await auth.deleteUser(uid);
      await db.collection("usuarios").doc(uid).delete();
      return resposta(200, { sucesso: true, mensagem: "Usuário excluído" });
    }
    return resposta(400, { erro: "Ação inválida. Use: bloquear, desbloquear ou excluir" });
  } catch (erro) {
    if (erro.code === "auth/user-not-found") return resposta(400, { erro: "Usuário não encontrado" });
    return tratarErro(erro);
  }
};
