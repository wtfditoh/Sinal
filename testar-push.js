// Manda uma notificação de teste só para os aparelhos de quem pediu e explica o que aconteceu.
const { getMessaging } = require("firebase-admin/messaging");
const { FieldValue } = require("firebase-admin/firestore");
const { init, corsHeaders, exigirUsuario, HttpErro } = require("./_shared");
const SITE = process.env.URL || process.env.DEPLOY_PRIME_URL || "";

exports.handler = async (event) => {
  const headers = corsHeaders();
  if (event.httpMethod === "OPTIONS") return { statusCode: 200, headers, body: "" };
  if (event.httpMethod !== "POST") return { statusCode: 405, headers, body: JSON.stringify({ erro: "Use POST." }) };
  try {
    const quem = await exigirUsuario(event);
    const { db } = init();
    const ref = db.collection("usuarios").doc(quem.uid);
    const d = (await ref.get()).data() || {};
    const tokens = [...new Set([d.push?.token, ...(Array.isArray(d.pushTokens) ? d.pushTokens : [])].filter((t) => typeof t === "string" && t))];
    if (!tokens.length) return { statusCode: 200, headers, body: JSON.stringify({ aparelhos: 0, enviados: 0, falhas: 0, motivos: [] }) };

    const r = await getMessaging().sendEachForMulticast({
      tokens,
      notification: { title: "🔔 Teste do SINAL", body: "Se você está lendo isso, as notificações estão funcionando neste aparelho." },
      webpush: {
        headers: { Urgency: "high", TTL: "600" },
        notification: { icon: `${SITE}/icon-192.png`, badge: `${SITE}/icon-192.png` },
        fcmOptions: { link: `${SITE}/dashboard.html` }
      }
    });
    const invalidos = [], motivos = [];
    r.responses.forEach((x, i) => {
      if (x.success) return;
      const c = x.error?.code || "desconhecido"; motivos.push(c);
      if (c === "messaging/registration-token-not-registered" || c === "messaging/invalid-registration-token") invalidos.push(tokens[i]);
    });
    if (invalidos.length) await ref.update({ pushTokens: FieldValue.arrayRemove(...invalidos), ...(invalidos.includes(d.push?.token) ? { "push.token": null } : {}) });
    return { statusCode: 200, headers, body: JSON.stringify({ aparelhos: tokens.length, enviados: r.successCount, falhas: r.failureCount, motivos, removidos: invalidos.length }) };
  } catch (e) {
    if (e instanceof HttpErro) return { statusCode: e.status, headers, body: JSON.stringify({ erro: e.message }) };
    console.error("testar-push:", e);
    return { statusCode: 500, headers, body: JSON.stringify({ erro: "Erro interno." }) };
  }
};
