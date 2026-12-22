// Prepara a foto para o envio. Se couber no limite (4 MB), vai o ARQUIVO ORIGINAL, sem mexer em nada.
// Se for maior, mantém a resolução e reduz só a qualidade do JPEG o mínimo necessário.
export const LIMITE_BYTES = 4 * 1024 * 1024 - 100 * 1024; // folga para o envio

const paraBlob = (canvas, q) => new Promise((ok) => canvas.toBlob(ok, "image/jpeg", q));

export async function prepararFoto(arquivo) {
  const bmp = await createImageBitmap(arquivo, { imageOrientation: "from-image" }).catch(() => null);
  const base = { arquivo, original: true, largura: bmp?.width || null, altura: bmp?.height || null };
  if (arquivo.size <= LIMITE_BYTES) { bmp?.close?.(); return base; }
  if (!bmp) throw new Error("não consegui abrir a foto para ajustar o tamanho");
  if (arquivo.type === "image/gif") throw new Error("GIF acima de 4 MB");

  const canvas = document.createElement("canvas");
  for (let escala = 1, volta = 0; volta < 6; volta++, escala *= 0.85) {
    canvas.width = Math.round(bmp.width * escala); canvas.height = Math.round(bmp.height * escala);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    for (const q of [0.95, 0.92, 0.88, 0.84, 0.8, 0.75]) {
      const blob = await paraBlob(canvas, q);
      if (blob && blob.size <= LIMITE_BYTES) {
        bmp.close?.();
        const nome = arquivo.name.replace(/\.[^.]+$/, "") + ".jpg";
        return { arquivo: new File([blob], nome, { type: "image/jpeg" }), original: false, largura: canvas.width, altura: canvas.height };
      }
    }
  }
  bmp.close?.();
  throw new Error("não consegui reduzir abaixo de 4 MB");
}
