// Chama as funções do Netlify já com o token de login do Firebase.
import { auth } from "./firebase-config.js";

async function obterToken() {
  // espera o Firebase restaurar a sessão se necessário
  if (!auth.currentUser) await new Promise((ok) => { const un = auth.onAuthStateChanged(() => { un(); ok(); }); });
  return auth.currentUser ? auth.currentUser.getIdToken() : null;
}

export async function chamarFuncao(nome, corpo, extra = {}) {
  const token = await obterToken();
  return fetch(`/.netlify/functions/${nome}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(corpo),
    ...extra
  });
}
