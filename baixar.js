// Download de materiais do SINAL. Funciona com imagens e arquivos comuns; quando
// o servidor externo bloqueia CORS, abre o arquivo em outra aba para salvar manualmente.
const extensaoPorMime = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif",
  "application/pdf": "pdf", "application/zip": "zip", "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/msword": "doc", "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx", "text/plain": "txt"
};
const nomeSeguro = (nome) => String(nome || "material").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9_-]+/gi, "-").replace(/^-+|-+$/g, "").slice(0, 70) || "material";

export async function baixarImagem(url, nomeArquivo, botao) {
  const textoOriginal = botao ? botao.innerHTML : null;
  if (botao) { botao.innerHTML = "Baixando…"; botao.disabled = true; }
  try {
    const resposta = await fetch(url, { mode: "cors", credentials: "omit" });
    if (!resposta.ok) throw new Error("Não foi possível baixar o arquivo.");
    const blob = await resposta.blob();
    if (!blob.size) throw new Error("O arquivo está vazio.");
    const mime = (blob.type || "application/octet-stream").split(";")[0].toLowerCase();
    const urlExt = (() => { try { return new URL(url).pathname.match(/\.([a-z0-9]{2,5})$/i)?.[1]?.toLowerCase(); } catch { return ""; } })();
    const ext = extensaoPorMime[mime] || urlExt || "bin";
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = blobUrl; link.download = `${nomeSeguro(nomeArquivo)}.${ext}`;
    document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
  } catch (erro) {
    const abriu = window.open(url, "_blank", "noopener,noreferrer");
    if (!abriu) location.href = url;
    if (botao) botao.title = "O arquivo foi aberto em outra aba. Use o menu do navegador para salvar.";
  } finally {
    if (botao) { botao.innerHTML = textoOriginal; botao.disabled = false; }
  }
}

export const baixarArquivo = baixarImagem;
