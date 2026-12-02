// Utilitários compartilhados das funções: Firebase Admin + checagem de login.
const { initializeApp, getApps, cert } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore } = require("firebase-admin/firestore");

function init() {
  if (!getApps().length) {
    initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) });
  }
  return { auth: getAuth(), db: getFirestore() };
}

// Defina ALLOWED_ORIGIN no Netlify (ex: https://sinalpv.netlify.app). Sem isso, usa o padrão abaixo.
function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": process.env.ALLOWED_ORIGIN || "https://sinalpv.netlify.app",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json"
  };
}

function resposta(status, obj) {
  return { statusCode: status, headers: corsHeaders(), body: JSON.stringify(obj) };
}

class HttpErro extends Error {
  constructor(status, mensagem) { super(mensagem); this.status = status; }
}

// Valida o ID token do Firebase enviado no header Authorization: Bearer <token>
async function exigirUsuario(event) {
  const { auth, db } = init();
  const cab = event.headers.authorization || event.headers.Authorization || "";
  const token = cab.startsWith("Bearer ") ? cab.slice(7) : null;
  if (!token) throw new HttpErro(401, "Não autenticado");
  let decodificado;
  try { decodificado = await auth.verifyIdToken(token); }
  catch (e) { throw new HttpErro(401, "Sessão inválida"); }
  const snap = await db.collection("usuarios").doc(decodificado.uid).get();
  const dados = snap.exists ? snap.data() : {};
  if (dados.bloqueado) throw new HttpErro(403, "Acesso bloqueado");
  return { uid: decodificado.uid, papel: dados.papel || "membro", nome: dados.nome || "" };
}

async function exigirAdmin(event) {
  const u = await exigirUsuario(event);
  if (u.papel !== "admin") throw new HttpErro(403, "Só administradores");
  return u;
}

function tratarErro(e) {
  if (e instanceof HttpErro) return resposta(e.status, { erro: e.message });
  console.error(e);
  return resposta(500, { erro: "Erro interno" });
}

module.exports = { init, corsHeaders, resposta, HttpErro, exigirUsuario, exigirAdmin, tratarErro };
