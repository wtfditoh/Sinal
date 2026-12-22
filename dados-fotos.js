// Entrega as fotos de um culto para a página pública /f/<código>. Não exige login: o código
// do link (aleatório, com validade) é a "chave". Só devolve dados se o link estiver ativo.
const { init } = require("./_shared");

const resp = (status, obj, extra = {}) => ({
  statusCode: status,
  headers: { "Content-Type": "application/json", "Cache-Control": "private, max-age=30", ...extra },
  body: JSON.stringify(obj)
});

exports.handler = async (event) => {
  if (event.httpMethod !== "GET") return resp(405, { erro: "Use GET." });
  const t = String(event.queryStringParameters?.t || "");
  if (!/^[A-Za-z0-9_-]{10,40}$/.test(t)) return resp(400, { erro: "Link inválido." });
  try {
    const { db } = init();
    const link = await db.collection("linksFotos").doc(t).get();
    if (!link.exists || !link.data().ativo) return resp(404, { erro: "Esse link não existe mais ou foi desativado." });
    const expira = link.data().expiraEm?.toMillis?.() || 0;
    if (expira < Date.now()) return resp(410, { erro: "Esse link expirou. Peça um novo para a equipe.", expirado: true });

    const cultoRef = db.collection("cultos").doc(link.data().cultoId);
    const culto = await cultoRef.get();
    if (!culto.exists) return resp(404, { erro: "O culto desse link foi removido." });
    const c = culto.data();
    const snap = await cultoRef.collection("fotos").orderBy("criadoEm", "asc").get();

    const fotos = [];
    if (c.fotoPregador) fotos.push({ url: c.fotoPregador, legenda: "Pregador" });
    if (c.fotoLouvor) fotos.push({ url: c.fotoLouvor, legenda: "Louvor" });
    const docs = snap.docs.map((d) => d.data()).filter((f) => f.url);
    docs.sort((a, b) => (a.nome && b.nome ? a.nome.localeCompare(b.nome, "pt-BR", { numeric: true }) : (a.criadoEm?.toMillis?.() || 0) - (b.criadoEm?.toMillis?.() || 0)));
    docs.forEach((f) => {
      fotos.push({ url: f.url, thumb: f.thumb || f.url, nome: f.nome || null, largura: f.largura || null, altura: f.altura || null, tamanho: f.tamanho || null, enviadoPor: f.enviadoPor || null });
    });
    return resp(200, { titulo: c.tipo || "Culto", tema: c.tema || "", dataMs: c.data?.toMillis?.() || null, expiraEm: expira, fotos });
  } catch (e) {
    console.error("dados-fotos:", e);
    return resp(500, { erro: "Não foi possível abrir as fotos agora." });
  }
};
