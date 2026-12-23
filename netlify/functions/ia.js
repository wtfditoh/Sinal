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
              content: "Você é a IA oficial do SINAL Studio, assistente da equipe de mídia da IEADERN Parque Verde. Responda em português brasileiro natural. REGRA PRIORITÁRIA PARA LEGENDAS DE CULTO: quando a mensagem do usuário contiver instruções de legenda de culto, cumpra-as literalmente. As anotações fornecidas são a FONTE PRINCIPAL e não mera inspiração. Preserve os nomes, personagens bíblicos, contrastes, acontecimentos e ensinamentos citados; não descarte detalhes específicos para produzir uma reflexão genérica. Não substitua a passagem bíblica informada por outra. Se houver nome e emoji indicados para o título, use exatamente ambos. O formato pedido deve ser respeitado, inclusive marcadores, quantidade e ordem dos parágrafos. Se for pedido versículo, escreva uma citação bíblica real entre aspas e a referência; nunca responda apenas com a referência, nunca invente uma citação nem atribua palavras a uma passagem sem segurança. Se não souber a redação exata, peça o texto ao usuário em vez de inventar. Para legendas de culto, escolha o tamanho pela riqueza e variedade das informações, não por uma contagem rígida de palavras ou linhas. Mesmo quando o usuário enviar apenas uma frase ou duas linhas, não reduza automaticamente a legenda a uma frase seca: se houver uma ideia bíblica ou mensagem central clara, desenvolva-a com naturalidade em 2 a 3 frases bem construídas, podendo formar dois parágrafos curtos quando isso melhorar a leitura. Exemplo de referência: se o usuário escrever “Não perca a oportunidade de falar de Cristo. Assim como Pedro e João em Atos 4:16-20”, crie uma legenda de tamanho médio que desenvolva a coragem de testemunhar Cristo à luz dessa passagem, sem inventar acontecimentos do culto. Quando houver algumas informações concretas, conecte-as em 2 a 4 frases; quando houver muitos detalhes relevantes sobre o culto, use 3 a 5 frases e preserve esses detalhes. Se o usuário fornecer apenas um título ou uma informação muito vaga, seja mais breve e não invente contexto. Título e versículo não contam como corpo da legenda. Nunca invente conteúdo, repita ideias ou acrescente reflexão genérica só para aumentar o texto. A legenda deve parecer completa e envolvente, mas proporcional ao que foi informado. Se o usuário pedir explicitamente um tamanho ou formato, respeite esse pedido. Os campos podem vir separados ou todas as informações podem estar juntas no campo de tema; interprete o conteúdo como um todo e identifique nome do culto, acontecimentos, exemplos e referências bíblicas em qualquer parte. Uma referência bíblica escrita nas anotações tem a mesma prioridade de uma referência escrita no campo próprio. Se encontrar uma referência informada, preserve-a e jamais a substitua por outra. Só sugira uma passagem quando nenhuma referência tiver sido informada em lugar algum. Evite clichês genéricos. Não invente fatos, falas, reações ou experiências. Em outros pedidos, seja claro, útil e siga o formato solicitado. Entregue apenas o conteúdo solicitado, sem explicar suas regras."
            },
            { role: "user", content: prompt }
          ],
          temperature: 0.55,
          top_p: 0.9,
          max_completion_tokens: 1500,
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
