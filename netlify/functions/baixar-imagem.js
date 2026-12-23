// Entrega imagens do ImgBB pelo próprio site, para o navegador poder baixar e montar stories
// mesmo se o ImgBB não permitir acesso direto. Exige login e só aceita endereços do ImgBB.
const { exigirUsuario } = require("./_shared");
const HOST_OK = /(^|\.)ibb\.co(\.com)?$/i;
const MAX_BYTES = 5 * 1024 * 1024;

const cab = (extra = {}) => ({
  "Access-Control-Allow-Origin": process.env.URL || "",
  "Access-Control-Allow-Headers": "Authorization",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  ...extra
});
const erro = (status, msg) => ({ statusCode: status, headers: cab({ "Content-Type": "application/json" }), body: JSON.stringify({ erro: msg }) });

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: cab(), body: "" };
  if (event.httpMethod !== "GET") return erro(405, "Método não permitido.");
  try { await exigirUsuario(event); } catch (e) { return erro(e.status || 401, e.message || "Faça login."); }

  let alvo;
  try { alvo = new URL(event.queryStringParameters?.url || ""); } catch { return erro(400, "Endereço inválido."); }
  if (alvo.protocol !== "https:" || !HOST_OK.test(alvo.hostname)) return erro(400, "Endereço não permitido.");

  try {
    const r = await fetch(alvo, { redirect: "error" });
    if (!r.ok) return erro(502, "Não foi possível buscar a imagem.");
    const tipo = (r.headers.get("content-type") || "").split(";")[0];
    if (!/^image\/(png|jpeg|webp|gif)$/.test(tipo)) return erro(415, "Esse endereço não é uma imagem.");
    const buf = Buffer.from(await r.arrayBuffer());
    if (!buf.length || buf.length > MAX_BYTES) return erro(413, "Imagem grande demais.");
    return { statusCode: 200, headers: cab({ "Content-Type": tipo, "Cache-Control": "private, max-age=3600" }), body: buf.toString("base64"), isBase64Encoded: true };
  } catch (e) {
    console.error("baixar-imagem:", e);
    return erro(502, "Não foi possível buscar a imagem.");
  }
};
