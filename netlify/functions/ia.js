const { resposta, corsHeaders, exigirUsuario, tratarErro } = require("./_shared");

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
// GPT-OSS 20B é o perfil rápido; pode ser alterado no ambiente sem novo deploy.
const MODELO_PADRAO = "openai/gpt-oss-20b";

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 200, headers: corsHeaders(), body: "" };
  }
  if (event.httpMethod !== "POST") {
    return resposta(405, { erro: "Método não permitido.", codigo: "METODO_INVALIDO" });
  }

  try {
    await exigirUsuario(event);

    let body;
    try {
      body = JSON.parse(event.body || "{}");
    } catch {
      return resposta(400, { erro: "Não consegui ler a solicitação. Tente novamente.", codigo: "JSON_INVALIDO" });
    }

    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    if (!prompt) return resposta(400, { erro: "Escreva o que deseja gerar.", codigo: "PROMPT_VAZIO" });
    if (prompt.length > 12000) {
      return resposta(400, { erro: "O pedido ficou muito longo. Resuma um pouco e tente novamente.", codigo: "PROMPT_LONGO" });
    }

    const apiKey = process.env.GROQ_API_KEY;
    if (!apiKey || !apiKey.trim()) {
      console.error("GROQ_API_KEY não configurada no ambiente Netlify.");
      return resposta(503, {
        erro: "A chave da IA não está configurada no servidor. Confira a variável GROQ_API_KEY no Netlify.",
        codigo: "CHAVE_AUSENTE"
      });
    }

    const model = MODELO_PADRAO;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25000);

    let providerResponse;
    try {
      providerResponse = await fetch(GROQ_URL, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${apiKey.trim()}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model,
          messages: [
            {
              role: "system",
              content: "Você é a IA do SINAL Studio, assistente de comunicação da IEADERN Parque Verde. Escreva em português brasileiro natural, claro e humano. Seja direto, útil e específico. Evite clichês, exageros, linguagem artificial e emojis em excesso. Siga exatamente o formato pedido pelo usuário. Não invente informações, datas, nomes ou referências bíblicas. Quando pedirem uma legenda, entregue apenas a legenda pronta; quando pedirem ideias ou explicações, organize a resposta de forma prática."
            },
            { role: "user", content: prompt }
          ],
          temperature: 0.65,
          top_p: 0.9,
          max_completion_tokens: 1100,
          reasoning_effort: "low",
          include_reasoning: false,
          stream: false
        }),
        signal: controller.signal
      });
    } catch (error) {
      if (error.name === "AbortError") {
        console.error("Timeout ao consultar Groq.");
        return resposta(504, { erro: "A IA demorou além do esperado. Tente novamente.", codigo: "PROVEDOR_TIMEOUT" });
      }
      console.error("Falha de conexão com Groq:", error.message);
      return resposta(502, { erro: "Não consegui conectar ao serviço de IA agora.", codigo: "PROVEDOR_INDISPONIVEL" });
    } finally {
      clearTimeout(timeout);
    }

    let data = {};
    try {
      data = await providerResponse.json();
    } catch {
      console.error("Groq retornou uma resposta que não é JSON. HTTP:", providerResponse.status);
    }

    if (!providerResponse.ok) {
      const providerMessage = data.error?.message || data.message || "Erro sem detalhes do provedor.";
      console.error("Erro Groq:", providerResponse.status, providerMessage);

      if (providerResponse.status === 401 || providerResponse.status === 403) {
        return resposta(502, { erro: "A chave GROQ_API_KEY foi recusada. Confira se a chave está correta e ativa no Netlify.", codigo: "CHAVE_INVALIDA" });
      }
      if (providerResponse.status === 429) {
        return resposta(429, { erro: "O limite de uso da IA foi atingido. Aguarde um pouco e tente novamente.", codigo: "LIMITE_PROVEDOR" });
      }
      if (providerResponse.status === 400 && /model|decommission|not found/i.test(providerMessage)) {
        return resposta(502, { erro: "O modelo configurado não está disponível na Groq. Remova GROQ_MODEL do Netlify ou configure um modelo ativo.", codigo: "MODELO_INDISPONIVEL" });
      }
      return resposta(502, { erro: "O serviço de IA recusou a solicitação. Tente novamente em instantes.", codigo: "ERRO_PROVEDOR" });
    }

    const texto = data.choices?.[0]?.message?.content?.trim();
    if (!texto) {
      console.error("Groq não retornou conteúdo:", JSON.stringify({
        model, finish_reason: data.choices?.[0]?.finish_reason
      }));
      return resposta(502, { erro: "A IA não retornou texto. Tente reformular o pedido.", codigo: "RESPOSTA_VAZIA" });
    }

    return resposta(200, { resposta: texto, modelo: model });
  } catch (error) {
    return tratarErro(error);
  }
};
