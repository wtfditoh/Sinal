const { getMessaging } = require("firebase-admin/messaging");
const { FieldValue } = require("firebase-admin/firestore");
const { init, corsHeaders, exigirUsuario, HttpErro } = require("./_shared");

const SITE = process.env.URL || process.env.DEPLOY_PRIME_URL || "";

exports.handler = async (event) => {

  const headers = corsHeaders();

  // Trata requisição OPTIONS (preflight) — não tem body, só confirma
  if (event.httpMethod === "OPTIONS") {
    return {
      statusCode: 200,
      headers,
      body: ""
    };
  }

  // Garante que é POST
  if (event.httpMethod !== "POST") {
    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ erro: "Método não permitido. Use POST." })
    };
  }

  try {

    // Verifica se tem body antes de tentar parsear
    if (!event.body || event.body.trim() === "") {
      console.error("Body vazio recebido. Event completo:", JSON.stringify(event));
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ erro: "Corpo da requisição vazio" })
      };
    }

    let dados;
    try {
      dados = JSON.parse(event.body);
    } catch (e) {
      console.error("Erro ao parsear JSON:", event.body);
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ erro: "JSON inválido no corpo da requisição" })
      };
    }

    const { db } = init();
    const messaging = getMessaging();
    let { titulo, mensagem, link, imagem, id } = dados;

    const temToken = (event.headers.authorization || event.headers.Authorization || "").startsWith("Bearer ");
    if (temToken) {
      await exigirUsuario(event); // membro/líder/admin logado
    } else {
      // Caso público: líder acabou de responder o formulário (sem login).
      // Só aceita se a solicitação existe, foi respondida há pouco e ainda não notificou.
      const sid = dados.solicitacaoId;
      if (!sid) throw new HttpErro(401, "Não autenticado");
      const ref = db.collection("solicitacoes").doc(String(sid));
      const snap = await ref.get();
      const d = snap.exists ? snap.data() : null;
      const resp = d && d.respondidoEm && d.respondidoEm.toMillis ? d.respondidoEm.toMillis() : 0;
      if (!d || !resp || Date.now() - resp > 10 * 60 * 1000 || d.notificadoEm) {
        throw new HttpErro(403, "Solicitação inválida");
      }
      await ref.update({ notificadoEm: new Date() });
      titulo = "✅ Formulário respondido!";
      link = SITE + "/dashboard.html";
      imagem = null;
    }
    titulo = String(titulo || "").slice(0, 80);
    mensagem = String(mensagem || "").slice(0, 240);
    if (!titulo || !mensagem) throw new HttpErro(400, "Título e mensagem são obrigatórios");

    // Busca usuários com token de notificação
    const usuarios = await db.collection("usuarios").get();

    // Cada pessoa pode ter mais de um aparelho/navegador (push.token + pushTokens); evita repetidos.
    const conjunto = new Set();
    const tokensInvalidos = [];
    const motivos = {};

    usuarios.forEach((doc) => {
      const dados = doc.data();
      [dados.push?.token, ...(Array.isArray(dados.pushTokens) ? dados.pushTokens : [])]
        .filter((t) => typeof t === "string" && t)
        .forEach((t) => conjunto.add(t));
    });
    const tokens = [...conjunto];

    if (tokens.length === 0) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({
          erro: "Nenhum token encontrado"
        })
      };
    }

    // Envia em lotes de 500 (limite do FCM)
    const resultados = [];
    const LOTES = 500;

    for (let i = 0; i < tokens.length; i += LOTES) {
      const lote = tokens.slice(i, i + LOTES);
      
      const resultado = await messaging.sendEachForMulticast({
        tokens: lote,
        notification: {
          title: titulo,
          body: mensagem,
        },
        webpush: {
          // "high" + validade: o Android entrega na hora, mesmo com o celular parado
          headers: { Urgency: "high", TTL: "86400" },
          notification: {
            icon: `${SITE}/icon-192.png`,
            badge: `${SITE}/icon-192.png`,
            ...(imagem ? { image: imagem } : {})
          },
          fcmOptions: {
            link: link || `${SITE}/dashboard.html`
          }
        }
      });

      resultados.push(resultado);

      // Identifica tokens inválidos
      resultado.responses.forEach((resp, index) => {
        if (!resp.success) {
          const errorCode = resp.error?.code;
          motivos[errorCode || "desconhecido"] = (motivos[errorCode || "desconhecido"] || 0) + 1;
          if (errorCode === "messaging/registration-token-not-registered" ||
              errorCode === "messaging/invalid-registration-token") {
            tokensInvalidos.push(lote[index]);
          }
        }
      });
    }

    // Remove tokens inválidos do Firestore (limpeza automática)
    if (tokensInvalidos.length > 0) {
      const usuariosSnapshot = await db.collection("usuarios").get();
      const batch = db.batch();
      
      usuariosSnapshot.forEach((doc) => {
        const dados = doc.data();
        const meusInvalidos = tokensInvalidos.filter((t) => dados.push?.token === t || (dados.pushTokens || []).includes(t));
        if (meusInvalidos.length) {
          batch.update(doc.ref, {
            ...(meusInvalidos.includes(dados.push?.token) ? { "push.token": null, "push.tokenInvalidoEm": new Date() } : {}),
            pushTokens: FieldValue.arrayRemove(...meusInvalidos)
          });
        }
      });

      await batch.commit();
    }

    // Soma os resultados de todos os lotes
    const totalEnviados = resultados.reduce((acc, r) => acc + r.successCount, 0);
    const totalFalhas = resultados.reduce((acc, r) => acc + r.failureCount, 0);

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        enviados: totalEnviados,
        falhas: totalFalhas,
        aparelhos: tokens.length,
        motivos,
        tokensRemovidos: tokensInvalidos.length
      })
    };

  } catch (erro) {

    if (erro instanceof HttpErro) {
      return { statusCode: erro.status, headers, body: JSON.stringify({ erro: erro.message }) };
    }
    console.error("Erro no envio:", erro);
    return { statusCode: 500, headers, body: JSON.stringify({ erro: "Erro interno" }) };

  }

};
