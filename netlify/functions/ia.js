const { resposta, corsHeaders, exigirUsuario, tratarErro } = require("./_shared");

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") return { statusCode: 200, headers: corsHeaders(), body: "" };
  if (event.httpMethod !== "POST") return resposta(405, { erro: "Método não permitido." });

  try {
    await exigirUsuario(event); // só quem está logado usa a IA

    const { prompt } = JSON.parse(event.body || "{}");
    if (!prompt || !prompt.trim()) return resposta(400, { erro: "Prompt vazio" });
    if (prompt.length > 4000) return resposta(400, { erro: "Texto muito longo" });

    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Authorization": `Bearer ${process.env.GROQ_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "meta-llama/llama-4-scout-17b-16e-instruct",
        temperature: 0.8,
        max_tokens: 1024,
        messages: [
          { role: "system", content: "Você é a IA oficial do SINAL Studio. Especialista em criar legendas para Instagram, convites, avisos de igreja, hashtags, descrições para Reels, correção de textos e ideias para mídia cristã." },
          { role: "user", content: prompt }
        ]
      })
    });
    const data = await r.json();
    if (!r.ok) { console.error("Erro Groq:", r.status); return resposta(r.status, { erro: "Erro na IA" }); }

    const texto = data.choices?.[0]?.message?.content;
    if (!texto) return resposta(500, { erro: "IA não retornou texto" });
    return resposta(200, { resposta: texto });
  } catch (e) {
    return tratarErro(e);
  }
};
