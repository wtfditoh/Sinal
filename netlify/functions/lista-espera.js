// Recebe o cadastro da página inicial (landing.html) e guarda no Firestore em "listaEspera".
// Público de propósito (é um formulário de interesse), por isso valida tamanho e tem limite simples.
const { FieldValue } = require("firebase-admin/firestore");
const { init, resposta, corsHeaders } = require("./_shared");

const limpa = (v, max) => String(v || "").trim().slice(0, max);

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") return { statusCode: 200, headers: corsHeaders(), body: "" };
  if (event.httpMethod !== "POST") return resposta(405, { erro: "Método não permitido" });
  try {
    const d = JSON.parse(event.body || "{}");
    if (d.site) return resposta(200, { ok: true }); // campo-isca anti-robô
    const nome = limpa(d.nome, 80), igreja = limpa(d.igreja, 80), email = limpa(d.email, 120);
    if (!nome || !igreja || !/^\S+@\S+\.\S+$/.test(email)) return resposta(400, { erro: "Preencha nome, igreja e um e-mail válido." });

    const { db } = init();
    // limite simples: no máximo 1 cadastro por e-mail
    const ref = db.collection("listaEspera").doc(email.toLowerCase().replace(/[\/#?\[\]]/g, "_"));
    await ref.set({
      nome, igreja, email,
      cidade: limpa(d.cidade, 80), whatsapp: limpa(d.whatsapp, 30),
      criadoEm: FieldValue.serverTimestamp()
    }, { merge: true });
    return resposta(200, { ok: true });
  } catch (e) {
    console.error("lista-espera:", e.message);
    return resposta(500, { erro: "Erro interno" });
  }
};
