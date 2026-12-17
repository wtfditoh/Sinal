import { db } from "./firebase-config.js";
import { doc, onSnapshot, collection, addDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { desenharQR } from "./qr.js";
import { pixPayload } from "./pix.js";

const $ = (id) => document.getElementById(id);
const el = (tag, props, ...filhos) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos); return e; };
const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const cid = new URLSearchParams(location.search).get("c");
const seguro = (u) => typeof u === "string" && u.startsWith("https://");
let cant = null, sacola = new Map(), tToast;
const aviso = (m) => { $("toast").textContent = m; $("toast").hidden = false; clearTimeout(tToast); tToast = setTimeout(() => ($("toast").hidden = true), 2600); };
const memoria = () => { try { return JSON.parse(localStorage.getItem("cantina:" + cid) || "null"); } catch { return null; } };

const linhas = () => (cant?.produtos || []).filter((p) => sacola.get(p.id) > 0).map((p) => ({ id: p.id, nome: p.nome, qtd: sacola.get(p.id), preco: Number(p.preco) || 0 }));
const total = () => linhas().reduce((t, l) => t + l.qtd * l.preco, 0);

function desenhar() {
  if (!cant) return;
  document.title = cant.nome; $("nome").textContent = cant.nome; $("desc").textContent = cant.descricao || "";
  $("capa").classList.toggle("com-foto", seguro(cant.banner)); if (seguro(cant.banner)) $("capa").style.setProperty("--capa", `url(${JSON.stringify(cant.banner)})`);
  $("status").textContent = cant.aberta ? "Reservas abertas" : "Reservas encerradas"; $("status").className = "chip-st" + (cant.aberta ? " aberta" : "");
  $("retirada").hidden = !cant.retirada; $("retirada").textContent = cant.retirada ? "📍 " + cant.retirada : "";
  $("aviso").hidden = !!cant.aberta; $("minha").hidden = !memoria();
  $("produtos").replaceChildren(...((cant.produtos || []).length ? cant.produtos.map((p, i) => {
    const q = sacola.get(p.id) || 0, ok = cant.aberta && p.disponivel !== false;
    const foto = el("div", { className: "foto" }, seguro(p.foto) ? "" : "🍽️"); if (seguro(p.foto)) foto.style.backgroundImage = `url(${JSON.stringify(p.foto)})`;
    const ctl = !ok ? el("span", { className: "esg", textContent: cant.aberta ? "Esgotado" : "Encerrado" }) : q ? el("div", { className: "qtd" }, el("button", { textContent: "−", ariaLabel: "Tirar um", onclick: () => mudarQtd(p.id, -1) }), el("b", { textContent: q }), el("button", { className: "mais", textContent: "+", ariaLabel: "Colocar mais um", onclick: () => mudarQtd(p.id, 1) })) : el("button", { className: "add", textContent: "Adicionar", onclick: () => mudarQtd(p.id, 1) });
    const c = el("article", { className: "prod" + (ok ? "" : " esgotado") }, foto, el("div", { className: "meio" }, el("b", { textContent: p.nome }), ...(p.descricao ? [el("p", { textContent: p.descricao })] : []), el("span", { className: "preco", textContent: brl.format(Number(p.preco) || 0) })), ctl);
    c.style.setProperty("--i", Math.min(i, 10)); return c;
  }) : [el("p", { className: "sub", textContent: "O cardápio ainda não foi cadastrado." })]));
  barra();
}
function barra() {
  const n = linhas().reduce((t, l) => t + l.qtd, 0);
  $("sacolaBar").hidden = !n || !cant?.aberta; $("sbQtd").textContent = `${n} ${n === 1 ? "item" : "itens"}`; $("sbTotal").textContent = brl.format(total());
}
function mudarQtd(id, d) { const q = Math.max(0, Math.min(30, (sacola.get(id) || 0) + d)); q ? sacola.set(id, q) : sacola.delete(id); desenhar(); if (!$("shSacola").hidden) desenharSacola(); }

const abrir = (id) => { $("fundoSh").hidden = false; ["shSacola", "shDados", "shPix"].forEach((s) => ($(s).hidden = s !== id)); };
const fechar = () => { $("fundoSh").hidden = true; ["shSacola", "shDados", "shPix"].forEach((s) => ($(s).hidden = true)); };
$("fundoSh").onclick = fechar;
function desenharSacola() {
  const ls = linhas(); if (!ls.length) return fechar();
  $("linhasSacola").replaceChildren(...ls.map((l) => el("div", { className: "linha-s" }, el("div", { className: "n" }, el("b", { textContent: l.nome }), el("small", { textContent: `${brl.format(l.preco)} cada` })),
    el("div", { className: "qtd" }, el("button", { textContent: "−", onclick: () => mudarQtd(l.id, -1) }), el("b", { textContent: l.qtd }), el("button", { className: "mais", textContent: "+", onclick: () => mudarQtd(l.id, 1) })), el("div", { className: "v", textContent: brl.format(l.qtd * l.preco) }))));
  $("totalSacola").textContent = brl.format(total());
}
$("verSacola").onclick = () => { desenharSacola(); abrir("shSacola"); };
$("continuar").onclick = () => { try { $("nome1").value ||= localStorage.getItem("cantina:nome") || ""; $("tel1").value ||= localStorage.getItem("cantina:tel") || ""; } catch {} abrir("shDados"); };

function mostrarPix(r) {
  const payload = cant.pix?.chave ? pixPayload({ chave: cant.pix.chave, nome: cant.pix.nome || cant.nome, cidade: cant.pix.cidade, valor: r.total, txid: r.codigo }) : "";
  $("pixResumo").textContent = `Código ${r.codigo} · ${r.itens.map((i) => `${i.qtd}× ${i.nome}`).join(", ")}`; $("pixValor").textContent = brl.format(r.total);
  $("qr").hidden = !payload; if (payload) desenharQR($("qr"), payload, 480);
  $("copiarPix").hidden = !payload; $("pixChave").textContent = payload ? `Chave Pix: ${cant.pix.chave}${cant.pix.nome ? " · " + cant.pix.nome : ""}` : "Pix ainda não configurado. Combine o pagamento com a equipe.";
  $("copiarPix").onclick = async () => { try { await navigator.clipboard.writeText(payload); $("copiarPix").textContent = "Código copiado ✓"; setTimeout(() => ($("copiarPix").textContent = "Copiar código Pix (copia e cola)"), 2200); } catch { window.prompt("Copie o código Pix:", payload); } };
  const zap = String(cant.whatsapp || "").replace(/\D/g, "");
  $("comprovante").hidden = !zap; if (zap) $("comprovante").href = `https://wa.me/${zap.length <= 11 ? "55" + zap : zap}?text=${encodeURIComponent(`Olá! Fiz a reserva ${r.codigo} na ${cant.nome} (${brl.format(r.total)}) e já paguei. Segue o comprovante:`)}`;
  abrir("shPix");
}
$("fecharPix").onclick = fechar;
$("minha").onclick = () => { const m = memoria(); if (m) mostrarPix(m); };

$("reservar").onclick = async () => {
  const nome = $("nome1").value.trim(), tel = $("tel1").value.trim(), erro = (m) => { $("erro").textContent = m; $("erro").hidden = false; };
  $("erro").hidden = true; if ($("armadilha").value) return;
  if (nome.length < 2) return erro("Diga seu nome."); if (tel.replace(/\D/g, "").length < 10) return erro("Confira o WhatsApp, com DDD.");
  if (!cant.aberta) return erro("As reservas foram encerradas."); const ls = linhas(); if (!ls.length) return erro("A sacola está vazia.");
  $("reservar").disabled = true;
  const codigo = Array.from({ length: 4 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 32)]).join("");
  const r = { nome, telefone: tel, itens: ls, total: Math.round(total() * 100) / 100, codigo, obs: $("obs").value.trim().slice(0, 200), status: "aguardando" };
  try {
    await addDoc(collection(db, "cantinas", cid, "reservas"), { ...r, criadoEm: serverTimestamp() });
    try { localStorage.setItem("cantina:" + cid, JSON.stringify({ ...r, itens: ls })); localStorage.setItem("cantina:nome", nome); localStorage.setItem("cantina:tel", tel); } catch {}
    sacola.clear(); desenhar(); mostrarPix(r);
  } catch { erro("Não foi possível reservar agora. Tente de novo em instantes."); }
  $("reservar").disabled = false;
};

if (!cid) { $("status").textContent = "Link incompleto"; $("nome").textContent = "Cantina não encontrada"; }
else onSnapshot(doc(db, "cantinas", cid), (s) => { if (!s.exists()) { $("status").textContent = "Não encontrada"; $("nome").textContent = "Cantina não encontrada"; $("produtos").replaceChildren(); return; } cant = s.data(); desenhar(); }, () => ($("status").textContent = "Não foi possível carregar"));
