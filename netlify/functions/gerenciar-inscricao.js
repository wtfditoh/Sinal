const crypto = require("crypto");
const { init, corsHeaders, HttpErro, exigirAdmin, tratarErro } = require("./_shared");

const sha256 = value => crypto.createHash("sha256").update(String(value)).digest("hex");
const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function novoCodigoRecuperacao() {
  const bytes = crypto.randomBytes(8);
  const codigo = [...bytes].map(byte => ALFABETO[byte % ALFABETO.length]).join("");
  return `${codigo.slice(0, 4)}-${codigo.slice(4)}`;
}

exports.handler = async event => {
  const headers = corsHeaders();
  if (event.httpMethod === "OPTIONS") return { statusCode: 200, headers, body: "" };
  if (event.httpMethod !== "POST") return { statusCode: 405, headers, body: JSON.stringify({ erro: "Método não permitido" }) };

  try {
    const admin = await exigirAdmin(event);
    const body = JSON.parse(event.body || "{}");
    const eventoId = String(body.eventoId || "").trim();
    const inscricaoId = String(body.inscricaoId || "").trim();
    const acao = String(body.acao || "");
    if (!eventoId || !inscricaoId || eventoId.includes("/") || inscricaoId.includes("/") || !["novo-codigo", "excluir"].includes(acao)) {
      throw new HttpErro(400, "Solicitação inválida.");
    }

    const { db } = init();
    const eventoRef = db.collection("eventos").doc(eventoId);
    const inscricaoRef = eventoRef.collection("inscricoes").doc(inscricaoId);

    if (acao === "novo-codigo") {
      const codigo = novoCodigoRecuperacao();
      const resultado = await db.runTransaction(async tx => {
        const [eventoSnap, inscricaoSnap] = await Promise.all([tx.get(eventoRef), tx.get(inscricaoRef)]);
        if (!eventoSnap.exists) throw new HttpErro(404, "Evento não encontrado.");
        if (!inscricaoSnap.exists) throw new HttpErro(404, "Participante não encontrado.");
        const participante = inscricaoSnap.data();
        if (!participante.ticketId || !participante.ticketTokenHash) {
          throw new HttpErro(409, "Este participante não possui ingresso individual com recuperação habilitada.");
        }
        tx.update(inscricaoRef, {
          recoveryCodeHash: sha256(codigo.replace(/-/g, "")),
          recoveryCodeAtualizadoEm: new Date(),
          recoveryCodeAtualizadoPor: admin.uid
        });
        return { nome: participante.nome || "Participante" };
      });
      return { statusCode: 200, headers, body: JSON.stringify({ ok: true, codigo, nome: resultado.nome }) };
    }

    const removido = await db.runTransaction(async tx => {
      const [eventoSnap, inscricaoSnap, contagemSnap] = await Promise.all([
        tx.get(eventoRef),
        tx.get(inscricaoRef),
        tx.get(eventoRef.collection("contagem").doc("total"))
      ]);
      if (!eventoSnap.exists) throw new HttpErro(404, "Evento não encontrado.");
      if (!inscricaoSnap.exists) throw new HttpErro(404, "Participante não encontrado ou já excluído.");
      const participante = inscricaoSnap.data();
      const evento = eventoSnap.data();
      const totalAtual = contagemSnap.exists ? Number(contagemSnap.data().n || 0) : 0;
      const produtos = Array.isArray(evento.produtos) ? evento.produtos.map(p => ({...p})) : [];
      const ingressosVendidos = {...(evento.ingressosVendidos || {})};
      let estoqueAlterado = false;
      for (const linha of (Array.isArray(participante.itensEntregas) ? participante.itensEntregas : [])) {
        const restante = Math.max(0, Number(linha.quantidade || 0) - Number(linha.retirado || 0));
        const produto = produtos.find(p => String(p.id) === String(linha.produtoId));
        if (produto && produto.estoque != null && restante > 0) {
          produto.estoque = Number(produto.estoque || 0) + restante;
          estoqueAlterado = true;
        }
      }
      let ingressoId = participante.ingressoId || null;
      if (!ingressoId && participante.permiteEntrada !== false) {
        const opcoes = Array.isArray(evento.ingressos) && evento.ingressos.length ? evento.ingressos : [{nome:"Inscrição"}];
        const idx = opcoes.findIndex(t => String(t.nome || "Ingresso") === String(participante.ingresso || "Inscrição"));
        if (idx >= 0) ingressoId = String(opcoes[idx].id || `legacy-ticket-${idx}`);
      }
      let ingressoAlterado = false;
      if (ingressoId && participante.permiteEntrada !== false) {
        let vendidos = Number(ingressosVendidos[ingressoId]);
        if (!Object.prototype.hasOwnProperty.call(ingressosVendidos, ingressoId)) {
          const antigos = await tx.get(eventoRef.collection("inscricoes").where("ingresso","==",String(participante.ingresso || "Inscrição")));
          vendidos = antigos.docs.filter(d => d.id !== inscricaoId.id && d.data().permiteEntrada !== false).length + 1;
        }
        ingressosVendidos[ingressoId] = Math.max(0, (Number(vendidos) || 0) - 1);
        ingressoAlterado = true;
      }
      if (estoqueAlterado || ingressoAlterado) {
        tx.update(eventoRef, { ...(estoqueAlterado ? { produtos } : {}), ...(ingressoAlterado ? { ingressosVendidos } : {}) });
      }
      tx.delete(inscricaoRef);
      if (contagemSnap.exists && participante.permiteEntrada !== false) {
        tx.update(eventoRef.collection("contagem").doc("total"), {
          n: Math.max(0, totalAtual - 1),
          atualizadoEm: new Date()
        });
      }
      return { nome: participante.nome || "Participante" };
    });

    return { statusCode: 200, headers, body: JSON.stringify({ ok: true, excluido: true, nome: removido.nome }) };
  } catch (error) {
    if (error instanceof HttpErro) return { statusCode: error.status, headers, body: JSON.stringify({ erro: error.message }) };
    return tratarErro(error);
  }
};
