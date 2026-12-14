// Proxy seguro para o ImgBB. A chave nunca é enviada ao navegador.
// Exige login: visitante e quem não está logado não podem usar o envio.
const { exigirUsuario } = require("./_shared");
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

function headers() {
  return {
    "Access-Control-Allow-Origin": process.env.URL || "",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json",
    "Cache-Control": "no-store"
  };
}
function json(statusCode, payload) {
  return { statusCode, headers: headers(), body: JSON.stringify(payload) };
}

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: headers(), body: "" };
  if (event.httpMethod !== "POST") return json(405, { erro: "Método não permitido." });

  try {
    const quem = await exigirUsuario(event);
    if (quem.papel === "visitante") return json(403, { erro: "Sem permissão para enviar imagens." });
  } catch (e) {
    return json(e.status || 401, { erro: e.message || "Faça login para enviar imagens." });
  }

  const apiKey = process.env.IMGBB_API_KEY;
  if (!apiKey) {
    console.error("IMGBB_API_KEY não configurada no ambiente.");
    return json(500, { erro: "Serviço de imagens não configurado." });
  }

  try {
    const body = JSON.parse(event.body || "{}");
    const image = typeof body.image === "string" ? body.image : "";
    const mimeType = typeof body.mimeType === "string" ? body.mimeType : "";
    if (!ALLOWED_TYPES.has(mimeType)) return json(400, { erro: "Formato não permitido. Use JPG, PNG, WEBP ou GIF." });
    if (!image || !/^[A-Za-z0-9+/]+={0,2}$/.test(image)) return json(400, { erro: "Imagem inválida." });

    const bytes = Buffer.from(image, "base64");
    if (!bytes.length || bytes.length > MAX_IMAGE_BYTES) return json(413, { erro: "A imagem deve ter no máximo 4MB." });

    // Confere a assinatura real do arquivo, não apenas o MIME informado pelo navegador.
    const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    const isPng = bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
    const isGif = bytes.subarray(0, 3).toString() === "GIF";
    const isWebp = bytes.subarray(0, 4).toString() === "RIFF" && bytes.subarray(8, 12).toString() === "WEBP";
    if (!(isJpeg || isPng || isGif || isWebp)) return json(400, { erro: "O arquivo enviado não parece ser uma imagem válida." });

    const form = new FormData();
    form.append("key", apiKey);
    form.append("image", image);
    const response = await fetch("https://api.imgbb.com/1/upload", { method: "POST", body: form });
    const result = await response.json();
    if (!response.ok || !result.success || !result.data?.url) {
      console.error("ImgBB recusou o upload:", response.status);
      return json(502, { erro: "O ImgBB não conseguiu receber a imagem. Tente novamente." });
    }
    return json(200, {
      success: true,
      data: {
        url: result.data.url,
        display_url: result.data.display_url || result.data.url,
        thumb: { url: result.data.thumb?.url || result.data.url }
      }
    });
  } catch (error) {
    console.error("Falha no proxy ImgBB:", error);
    return json(400, { erro: "Não foi possível processar o envio da imagem." });
  }
};
