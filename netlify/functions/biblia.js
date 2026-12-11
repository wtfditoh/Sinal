// Ponte para o API.Bible: a chave fica só no servidor (variável API_BIBLE_KEY).
const { resposta, corsHeaders, exigirUsuario, tratarErro, HttpErro } = require("./_shared");

async function api(caminho) {
  const r = await fetch(`https://rest.api.bible/v1${caminho}`, { headers: { "api-key": process.env.API_BIBLE_KEY } });
  if (!r.ok) throw new HttpErro(r.status === 404 ? 404 : 502, `API.Bible respondeu ${r.status}`);
  return (await r.json()).data;
}

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") return { statusCode: 200, headers: corsHeaders(), body: "" };
  if (event.httpMethod !== "POST") return resposta(405, { erro: "Método não permitido" });
  try {
    if ((await exigirUsuario(event)).papel === "visitante") throw new HttpErro(403, "Sem permissão");
    if (!process.env.API_BIBLE_KEY) throw new HttpErro(503, "API_BIBLE_KEY não configurada");
    const { versao, passagem } = JSON.parse(event.body || "{}");
    if (!versao) {
      const lista = await api("/bibles?language=por");
      return resposta(200, { versoes: lista.map((b) => ({ id: b.id, nome: b.nameLocal || b.name, sigla: b.abbreviationLocal || b.abbreviation })) });
    }
    if (!/^[\w-]+$/.test(versao) || !/^[1-3A-Z]{3}\.\d+(\.\d+(-[1-3A-Z]{3}\.\d+\.\d+)?)?$/.test(passagem || "")) throw new HttpErro(400, "Pedido inválido");
    const tipo = passagem.split(".").length === 2 ? "chapters" : "passages";
    const d = await api(`/bibles/${versao}/${tipo}/${passagem}?content-type=text&include-titles=false&include-notes=false&include-chapter-numbers=false`);
    return resposta(200, { texto: d.content, direitos: d.copyright || "" });
  } catch (e) { return tratarErro(e); }
};
