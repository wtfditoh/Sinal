const { FieldValue } = require("firebase-admin/firestore");
const { init, resposta, corsHeaders, exigirAdmin, tratarErro } = require("./_shared");

function nomeParaEmail(nome) {
  return nome.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, ".") + "@sinal.app";
}

const PAPEIS = ["membro", "visitante", "admin", "lider"];

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") return { statusCode: 200, headers: corsHeaders(), body: "" };
  if (event.httpMethod !== "POST") return resposta(405, { erro: "Método não permitido" });

  try {
    const quem = await exigirAdmin(event);
    const { auth, db } = init();
    const { nome, senha, papel, departamento, nivelDepartamento } = JSON.parse(event.body || "{}");

    if (!nome || !senha) return resposta(400, { erro: "Nome e senha são obrigatórios" });
    if (senha.length < 6) return resposta(400, { erro: "Senha deve ter pelo menos 6 caracteres" });

    const papelFinal = PAPEIS.includes(papel) ? papel : "membro";
    if (papelFinal === "lider" && !/^[a-z0-9-]{2,40}$/.test(departamento || "")) return resposta(400, { erro: "Escolha o departamento" });
    const nivelFinal = papelFinal === "lider" ? (nivelDepartamento === "vice" ? "vice" : "lider") : null;
    if (papelFinal === "lider") {
      const depSnap = await db.collection("departamentos").doc(departamento).get();
      if (!depSnap.exists || depSnap.data().ativo === false) return resposta(400, { erro: "Departamento não encontrado ou desativado" });
    }
    const email = nomeParaEmail(nome);

    const userRecord = await auth.createUser({ email, password: senha, displayName: nome, disabled: false });
    await db.collection("usuarios").doc(userRecord.uid).set({
      nome, papel: papelFinal, ...(papelFinal === "lider" ? { departamento, nivelDepartamento: nivelFinal } : {}), criadoEm: FieldValue.serverTimestamp(), criadoPor: quem.nome || quem.uid
    });
    return resposta(200, { sucesso: true, uid: userRecord.uid, email });
  } catch (erro) {
    if (erro.code === "auth/email-already-exists") return resposta(400, { erro: "Já existe uma conta com esse nome" });
    if (erro.code === "auth/invalid-password") return resposta(400, { erro: "Senha muito fraca (mínimo 6 caracteres)" });
    return tratarErro(erro);
  }
};
