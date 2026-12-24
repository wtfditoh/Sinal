// Upload seguro de imagens: a chave ImgBB fica somente na função Netlify.
import { auth } from "./firebase-config.js";
export async function uploadImagemSinal(arquivo, aoProgredir) {
  if (!(arquivo instanceof File)) throw new Error("Arquivo de imagem inválido.");
  if (!arquivo.type || !arquivo.type.startsWith("image/")) throw new Error("Selecione uma imagem válida.");
  if (arquivo.size > 4 * 1024 * 1024) throw new Error("A imagem deve ter no máximo 4MB para o envio seguro.");

  const base64 = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
    reader.onerror = () => reject(new Error("Não foi possível ler a imagem."));
    reader.readAsDataURL(arquivo);
  });

  const token = await auth.currentUser?.getIdToken();
  // XMLHttpRequest porque o fetch não informa quanto já subiu
  const resposta = await new Promise((ok, erro) => {
    const x = new XMLHttpRequest();
    x.open("POST", "/.netlify/functions/upload-imgbb");
    x.setRequestHeader("Content-Type", "application/json");
    x.setRequestHeader("Authorization", `Bearer ${token}`);
    x.timeout = 180000;
    x.upload.onprogress = (e) => { if (e.lengthComputable) aoProgredir?.(e.loaded / e.total); };
    x.onload = () => ok({ ok: x.status >= 200 && x.status < 300, texto: x.responseText });
    x.onerror = () => erro(new Error("Falha de internet no envio."));
    x.ontimeout = () => erro(new Error("O envio demorou demais. Tente com uma internet melhor."));
    x.send(JSON.stringify({ image: base64, mimeType: arquivo.type, name: arquivo.name }));
  });
  let dados;
  try { dados = JSON.parse(resposta.texto); } catch { throw new Error("Resposta inválida do servidor de upload."); }
  if (!resposta.ok || !dados.success || !dados.data?.url) {
    throw new Error(dados.erro || "Não foi possível enviar a imagem.");
  }
  return dados;
}
