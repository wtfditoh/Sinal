const { init, corsHeaders, HttpErro, tratarErro } = require("./_shared");
const { FieldValue } = require("firebase-admin/firestore");
const limpa = (v) => String(v || "").trim();
const LETRAS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const codigoNovo = () => Array.from({ length: 4 }, () => LETRAS[Math.floor(Math.random() * LETRAS.length)]).join("");

// Reserva da cantina feita pelo SERVIDOR: confere o estoque, usa o preço cadastrado e desconta na hora.
// Assim duas pessoas nunca pegam o último item juntas e ninguém consegue mexer no preço pelo navegador.
exports.handler = async (event) => {
  const headers = corsHeaders();
  if (event.httpMethod === "OPTIONS") return { statusCode: 200, headers, body: "" };
  if (event.httpMethod !== "POST") return { statusCode: 405, headers, body: JSON.stringify({ erro: "Método não permitido" }) };
  try {
    const b = JSON.parse(event.body || "{}"), cid = limpa(b.cantinaId), nome = limpa(b.nome), tel = limpa(b.telefone), obs = limpa(b.obs).slice(0, 200), digitos = tel.replace(/\D/g, "");
    if (!cid || cid.includes("/")) throw new HttpErro(400, "Cantina inválida.");
    if (limpa(b.armadilha)) throw new HttpErro(400, "Pedido inválido.");
    if (nome.length < 2 || nome.length > 80) throw new HttpErro(400, "Confira o seu nome.");
    if (digitos.length < 10 || digitos.length > 13) throw new HttpErro(400, "Confira o WhatsApp, com DDD.");
    const pedidos = new Map(); // "produto|sabor" -> quantidade
    for (const it of Array.isArray(b.itens) ? b.itens.slice(0, 40) : []) { const q = Math.floor(Number(it.qtd)); if (it.id && q >= 1 && q <= 30) { const k = `${it.id}|${it.sid || ""}`; pedidos.set(k, Math.min(30, (pedidos.get(k) || 0) + q)); } }
    if (!pedidos.size) throw new HttpErro(400, "A sacola está vazia.");

    const { db } = init(), ref = db.collection("cantinas").doc(cid);
    const pendentes = await ref.collection("reservas").where("telefone", "==", tel).where("status", "==", "aguardando").limit(5).get();
    if (pendentes.size >= 4) throw new HttpErro(429, "Você já tem reservas aguardando pagamento. Fale com a equipe.");

    const reserva = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw new HttpErro(404, "Cantina não encontrada.");
      const c = snap.data();
      if (c.aberta === false) throw new HttpErro(409, "As reservas estão encerradas.");
      const prods = new Map((c.produtos || []).map((p) => [String(p.id), p])), usados = c.reservado || {};
      const itens = [], faltas = [], porProduto = new Map(); let total = 0;
      const limite = (v) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
      for (const [k, qtd] of pedidos) {
        const [id, sid] = k.split("|"), p = prods.get(id);
        if (!p || p.disponivel === false) throw new HttpErro(409, `"${p?.nome || "Um item"}" não está disponível hoje.`);
        const sab = (p.sabores || []).find((s) => String(s.id) === sid);
        if ((p.sabores || []).length && !sab) throw new HttpErro(400, `Escolha o sabor de ${p.nome}.`);
        if (sab) {
          const l = limite(sab.estoque), restam = l === null ? Infinity : Math.max(0, l - Number(usados[`${id}_${sid}`] || 0));
          if (qtd > restam) { faltas.push(`${p.nome} ${sab.nome} (${restam === 0 ? "esgotou" : `restam ${restam}`})`); continue; }
        }
        porProduto.set(id, (porProduto.get(id) || 0) + qtd);
        const preco = Math.round(Number(p.preco) * 100) / 100;
        itens.push({ id, ...(sab ? { sid, sabor: String(sab.nome) } : {}), nome: String(p.nome), qtd, preco }); total += qtd * preco;
      }
      for (const [id, qtd] of porProduto) {
        const p = prods.get(id), l = limite(p.estoque), restam = l === null ? Infinity : Math.max(0, l - Number(usados[id] || 0));
        if (qtd > restam) faltas.push(`${p.nome} (${restam === 0 ? "esgotou" : `restam ${restam}`})`);
      }
      if (faltas.length) throw new HttpErro(409, `Acabou antes de você: ${faltas.join(", ")}. Ajuste a sacola e tente de novo.`);
      const rRef = ref.collection("reservas").doc(), codigo = codigoNovo();
      const dados = { nome, telefone: tel, itens, total: Math.round(total * 100) / 100, codigo, obs, status: "aguardando" };
      const inc = {};
      for (const [id, q] of porProduto) inc[`reservado.${id}`] = FieldValue.increment(q);
      for (const i of itens) if (i.sid) inc[`reservado.${i.id}_${i.sid}`] = FieldValue.increment(i.qtd);
      tx.update(ref, inc);
      tx.set(rRef, { ...dados, criadoEm: FieldValue.serverTimestamp() });
      return dados;
    });
    return { statusCode: 200, headers, body: JSON.stringify({ ok: true, reserva }) };
  } catch (e) { return tratarErro(e); }
};
