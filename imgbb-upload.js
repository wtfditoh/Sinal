// Upload seguro de imagens: a chave ImgBB fica somente na função Netlify.
import { auth } from "./firebase-config.js";
export async function uploadImagemSinal(arquivo) {
  if (!(arquivo instanceof File)) throw new Error("Arquivo de imagem inválido.");
  if (!arquivo.type || !arquivo.type.startsWith("image/")) throw new Error("Selecione uma imagem válida.");
  if (arquivo.size > 4 * 1024 * 1024) throw new Error("A imagem deve ter no máximo 4MB para o envio seguro.");

  const base64 = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
    reader.onerror = () => reject(new Error("Não foi possível ler a imagem."));
    reader.readAsDataURL(arquivo);
  });

  const resposta = await fetch("/.netlify/functions/upload-imgbb", {
    method: "POST",
    signal: AbortSignal.timeout?.(90000), // não deixa o envio preso para sempre
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${await auth.currentUser?.getIdToken()}` },
    body: JSON.stringify({ image: base64, mimeType: arquivo.type, name: arquivo.name })
  });
  let dados;
  try { dados = await resposta.json(); } catch { throw new Error("Resposta inválida do servidor de upload."); }
  if (!resposta.ok || !dados.success || !dados.data?.url) {
    throw new Error(dados.erro || "Não foi possível enviar a imagem.");
  }
  return dados;
}
