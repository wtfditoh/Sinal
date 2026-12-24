// Prepara a foto para o envio. Se couber no limite (4 MB), vai o ARQUIVO ORIGINAL, sem mexer em nada.
// Se for maior, mantém a resolução e reduz só a qualidade do JPEG o mínimo necessário.
export const LIMITE_BYTES = 4 * 1024 * 1024 - 100 * 1024; // folga para o envio
export const MAX_PIXELS = 16e6; // fotos maiores (câmeras de 50 a 200 MP) são reduzidas para isso: ~4600×3500

const paraBlob = (canvas, q) => new Promise((ok) => canvas.toBlob(ok, "image/jpeg", q));

// Lê largura e altura olhando só o início do arquivo (JPEG/PNG), sem decodificar a foto inteira.
export async function lerDimensoes(arquivo) {
  try {
    const v = new DataView(await arquivo.slice(0, 262144).arrayBuffer());
    if (v.getUint16(0) === 0xffd8) { // JPEG
      let o = 2, orient = 1;
      while (o + 4 < v.byteLength) {
        const m = v.getUint16(o), len = v.getUint16(o + 2);
        if (m === 0xffe1 && v.getUint32(o + 4) === 0x45786966) { // EXIF: orientação
          const t = o + 10, le = v.getUint16(t) === 0x4949, n = v.getUint16(t + v.getUint32(t + 4, le), le);
          for (let i = 0; i < n; i++) { const e = t + v.getUint32(t + 4, le) + 2 + i * 12; if (v.getUint16(e, le) === 0x0112) orient = v.getUint16(e + 8, le); }
        }
        if (m >= 0xffc0 && m <= 0xffcf && m !== 0xffc4 && m !== 0xffc8 && m !== 0xffcc) {
          const h = v.getUint16(o + 5), w = v.getUint16(o + 7);
          return orient >= 5 && orient <= 8 ? { largura: h, altura: w } : { largura: w, altura: h };
        }
        o += 2 + len;
      }
    } else if (v.getUint32(0) === 0x89504e47) return { largura: v.getUint32(16), altura: v.getUint32(20) }; // PNG
  } catch (e) {}
  return null;
}

// meta (opcional): { largura, altura } quando a foto acabou de ser gerada pelo app.
export async function prepararFoto(arquivo, meta) {
  if (arquivo.size <= LIMITE_BYTES) { // cabe no limite: vai o arquivo original, sem decodificar nada
    const d = meta?.largura ? meta : await lerDimensoes(arquivo);
    return { arquivo, original: true, largura: d?.largura || null, altura: d?.altura || null };
  }
  const bmp = await abrirReduzida(arquivo).catch(() => null);
  const base = { arquivo, original: true, largura: bmp?.width || null, altura: bmp?.height || null };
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

// Abre a foto reduzida: lado maior até "lado" px (ou até MAX_PIXELS se não passar nada). Respeita a rotação do celular.
export async function abrirReduzida(arquivo, lado, dims) {
  const d = dims || (await lerDimensoes(arquivo));
  if (d && d.largura && d.altura) {
    const k = Math.min(1, lado ? lado / Math.max(d.largura, d.altura) : Math.sqrt(MAX_PIXELS / (d.largura * d.altura)));
    if (k < 1) {
      try { return await createImageBitmap(arquivo, { imageOrientation: "from-image", resizeWidth: Math.max(1, Math.round(d.largura * k)), resizeHeight: Math.max(1, Math.round(d.altura * k)), resizeQuality: lado ? "medium" : "high" }); } catch (e) {}
    }
  }
  return createImageBitmap(arquivo, { imageOrientation: "from-image" });
}
