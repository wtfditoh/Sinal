import { db } from "./firebase-config.js";
import { doc, onSnapshot, getDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { desenharQR } from "./qr.js";
import { pixPayload } from "./pix.js";
import { aplicarFundoTema, pararFundoTema, COR_TEXTO } from "./temas.js";
import { restamProduto, restamSabor, emojiDe } from "./cantina-estoque.js";

const $ = (id) => document.getElementById(id);
const el = (tag, props, ...filhos) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos); return e; };
const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const cid = new URLSearchParams(location.search).get("c");
const seguro = (u) => typeof u === "string" && u.startsWith("https://");
const chave = (id, sid) => `${id}|${sid || ""}`;
let cant = null, cesta = new Map(), tToast, aberto = null, temaAtual = "";
const aviso = (m) => { $("toast").textContent = m; $("toast").hidden = false; clearTimeout(tToast); tToast = setTimeout(() => ($("toast").hidden = true), 2800); };
const memoria = () => { try { return JSON.parse(localStorage.getItem("cantina:" + cid) || "null"); } catch { return null; } };
const prod = (id) => (cant?.produtos || []).find((p) => p.id === id);
const sabor = (p, sid) => (p?.sabores || []).find((s) => s.id === sid);

const qtdProduto = (id) => [...cesta.values()].filter((l) => l.id === id).reduce((t, l) => t + l.qtd, 0);
// quantas unidades ainda podem entrar na sacola deste item/sabor
const livre = (p, sid) => {
  const linha = cesta.get(chave(p.id, sid))?.qtd || 0, s = sid ? sabor(p, sid) : null;
  return Math.max(0, Math.min(restamProduto(cant, p) - qtdProduto(p.id), s ? restamSabor(cant, p, s) - linha : Infinity, 30 - linha));
};
const linhas = () => [...cesta.values()].map((l) => { const p = prod(l.id); return p ? { ...l, nome: p.nome, sabor: sabor(p, l.sid)?.nome || "", preco: Number(p.preco) || 0 } : null; }).filter(Boolean);
const total = () => linhas().reduce((t, l) => t + l.qtd * l.preco, 0);

// ---------- cabeçalho e cardápio ----------
function capa() {
  document.title = cant.nome; $("nome").textContent = cant.nome; $("desc").textContent = cant.descricao || "";
  const foto = seguro(cant.banner), tema = cant.tema || "padrao";
  $("capa").classList.toggle("com-foto", foto); if (foto) $("capa").style.setProperty("--capa", `url(${JSON.stringify(cant.banner)})`);
  $("capa").classList.toggle("claro", !foto && !!COR_TEXTO[tema]);
  if (foto) { pararFundoTema($("capaFundo")); $("capaFundo").replaceChildren(); temaAtual = ""; }
  else if (temaAtual !== tema) { $("capaFundo").replaceChildren(); aplicarFundoTema($("capaFundo"), tema); temaAtual = tema; }
  $("status").textContent = cant.aberta ? "Reservas abertas" : "Reservas encerradas"; $("status").className = "chip-st" + (cant.aberta ? " aberta" : "");
  $("prazo").hidden = !cant.prazo; $("prazo").textContent = cant.prazo ? "⏰ " + cant.prazo : "";
  $("retirada").hidden = !cant.retirada; $("retirada").textContent = cant.retirada ? "📍 " + cant.retirada : "";
  const n = (cant.produtos || []).reduce((t, p) => t + Number(cant.reservado?.[p.id] || 0), 0);
  $("reservados").hidden = n < 5; $("reservados").textContent = `🔥 ${n} itens já reservados`;
  $("causa").hidden = !cant.causa; $("causaTxt").textContent = cant.causa || "";
  $("aviso").hidden = !!cant.aberta; $("minha").hidden = !memoria();
}

function cartao(p, i, top) {
  const rest = restamProduto(cant, p), ok = cant.aberta && p.disponivel !== false && rest > 0, nCesta = qtdProduto(p.id), temSab = !!p.sabores?.length;
  const foto = el("div", { className: "foto" }, seguro(p.foto) ? "" : emojiDe(p.categoria || p.nome)); if (seguro(p.foto)) foto.style.backgroundImage = `url(${JSON.stringify(p.foto)})`;
  const l = !temSab ? cesta.get(chave(p.id, "")) : null;
  const ctl = !ok ? el("span", { className: "esg", textContent: !cant.aberta ? "Encerrado" : "Esgotado" })
    : temSab ? el("button", { className: "add", textContent: nCesta ? `${nCesta} na sacola` : "Escolher", onclick: (e) => { e.stopPropagation(); abrirItem(p); } })
    : l ? el("div", { className: "qtd", onclick: (e) => e.stopPropagation() }, el("button", { textContent: "−", ariaLabel: "Tirar um", onclick: () => mudarLinha(chave(p.id, ""), -1) }), el("b", { textContent: l.qtd }), el("button", { className: "mais", textContent: "+", ariaLabel: "Colocar mais um", disabled: livre(p, "") <= 0, onclick: () => mudarLinha(chave(p.id, ""), 1) }))
    : el("button", { className: "add", textContent: "Adicionar", onclick: (e) => { e.stopPropagation(); mudarLinha(chave(p.id, ""), 1, p); } });
  const selos = [...(p.destaque ? [el("span", { className: "selo-c estrela", textContent: "⭐ Destaque" })] : []), ...(top.has(p.id) ? [el("span", { className: "selo-c fogo", textContent: "🔥 Mais pedido" })] : []), ...(ok && rest <= 10 ? [el("span", { className: "selo-c resta", textContent: rest === 1 ? "Resta 1!" : `Restam ${rest}` })] : [])];
  const c = el("article", { className: "prod" + (ok ? "" : " esgotado"), onclick: () => ok && abrirItem(p) }, foto,
    el("div", { className: "meio" }, ...(selos.length ? [el("div", { className: "selos" }, ...selos)] : []), el("b", { textContent: p.nome }), ...(p.descricao ? [el("p", { textContent: p.descricao })] : []),
      el("span", { className: "preco", textContent: brl.format(Number(p.preco) || 0) }), ...(temSab ? [el("span", { className: "sab-res", textContent: p.sabores.map((s) => s.nome).join(" · ") })] : [])), ctl);
  c.style.setProperty("--i", Math.min(i, 10)); return c;
}

function desenhar() {
  if (!cant) return; capa();
  const ps = cant.produtos || [];
  // "mais pedidos": os 3 itens com mais reservas (a partir de 3 unidades)
  const top = new Set([...ps].map((p) => [p.id, Number(cant.reservado?.[p.id] || 0)]).filter(([, n]) => n >= 3).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => id));
  const grupos = new Map(); for (const p of ps) { const c = (p.categoria || "").trim(); if (!grupos.has(c)) grupos.set(c, []); grupos.get(c).push(p); }
  const nomes = [...grupos.keys()], tit = nomes.length > 1 || nomes[0];
  $("cats").hidden = nomes.length < 2; $("cats").replaceChildren(...nomes.map((n, k) => el("a", { href: "#cat-" + k, textContent: `${emojiDe(n)} ${n || "Outros"}` })));
  let i = 0;
  $("produtos").replaceChildren(...(ps.length ? nomes.flatMap((n, k) => [...(tit ? [el("div", { className: "cat-tit", id: "cat-" + k }, el("span", { textContent: emojiDe(n) }), el("h2", { textContent: n || "Cardápio" }))] : [el("h2", { textContent: "Cardápio" })]), ...grupos.get(n).map((p) => cartao(p, i++, top))]) : [el("p", { className: "sub", textContent: "O cardápio ainda não foi cadastrado." })]));
  // sacola nunca passa do que sobrou
  for (const [k, l] of cesta) { const p = prod(l.id); if (!p) { cesta.delete(k); continue; } const max = restamSabor(cant, p, sabor(p, l.sid) || {}); if (l.qtd > max) { max > 0 ? (l.qtd = max) : cesta.delete(k); aviso(`Só restam ${Math.max(0, max)} de ${p.nome}.`); } }
  barra();
}
function barra() { const n = linhas().reduce((t, l) => t + l.qtd, 0); $("sacolaBar").hidden = !n || !cant?.aberta; $("sbQtd").textContent = `${n} ${n === 1 ? "item" : "itens"}`; $("sbTotal").textContent = brl.format(total()); }
function mudarLinha(k, d, p0) {
  const [id, sid] = k.split("|"), p = p0 || prod(id), atual = cesta.get(k)?.qtd || 0;
  if (d > 0 && livre(p, sid) <= 0) return aviso("Não tem mais unidades disponíveis.");
  const q = Math.max(0, atual + d); q ? cesta.set(k, { id, sid, qtd: q }) : cesta.delete(k); desenhar(); if (!$("shSacola").hidden) desenharSacola();
}

// ---------- folhas ----------
const FOLHAS = ["shItem", "shSacola", "shDados", "shPix"];
const abrir = (id) => { $("fundoSh").hidden = false; FOLHAS.forEach((s) => ($(s).hidden = s !== id)); };
const fechar = () => { $("fundoSh").hidden = true; FOLHAS.forEach((s) => ($(s).hidden = true)); };
$("fundoSh").onclick = fechar;

function abrirItem(p) {
  aberto = { p, sid: (p.sabores || []).find((s) => restamSabor(cant, p, s) > 0)?.id || "", qtd: 1 };
  $("itFoto").className = "item-foto" + (seguro(p.foto) ? "" : " sem"); $("itFoto").textContent = seguro(p.foto) ? "" : emojiDe(p.categoria || p.nome); $("itFoto").style.backgroundImage = seguro(p.foto) ? `url(${JSON.stringify(p.foto)})` : "";
  $("itNome").textContent = p.nome; $("itPreco").textContent = brl.format(Number(p.preco) || 0); $("itDesc").textContent = p.descricao || ""; $("itDesc").hidden = !p.descricao;
  desenharItem(); abrir("shItem");
}
function desenharItem() {
  const { p, sid } = aberto, temSab = !!p.sabores?.length;
  $("itSaboresBox").hidden = !temSab;
  $("itSabores").replaceChildren(...(p.sabores || []).map((s) => { const r = restamSabor(cant, p, s); return el("button", { className: "sabor" + (s.id === sid ? " on" : ""), disabled: r <= 0, onclick: () => { aberto.sid = s.id; aberto.qtd = Math.min(aberto.qtd, Math.max(1, Math.min(restamSabor(cant, p, s), 30))); desenharItem(); } }, s.nome, ...(r <= 5 && r !== Infinity ? [el("small", { textContent: r ? `restam ${r}` : "esgotado" })] : [])); }));
  const max = Math.max(0, livre(p, sid)); aberto.qtd = Math.min(Math.max(1, aberto.qtd), Math.max(1, max));
  $("itQtd").textContent = aberto.qtd; $("itMais").disabled = aberto.qtd >= max; $("itMenos").disabled = aberto.qtd <= 1;
  $("itAdd").disabled = !max || (temSab && !sid); $("itAdd").textContent = !max ? "Esgotado" : `Adicionar · ${brl.format(aberto.qtd * (Number(p.preco) || 0))}`;
}
$("itMais").onclick = () => { aberto.qtd++; desenharItem(); }; $("itMenos").onclick = () => { aberto.qtd--; desenharItem(); };
$("itAdd").onclick = () => { const k = chave(aberto.p.id, aberto.sid), atual = cesta.get(k)?.qtd || 0; cesta.set(k, { id: aberto.p.id, sid: aberto.sid, qtd: atual + aberto.qtd }); fechar(); desenhar(); aviso(`${aberto.p.nome} na sacola ✓`); };

function desenharSacola() {
  const ls = linhas(); if (!ls.length) return fechar();
  $("linhasSacola").replaceChildren(...ls.map((l) => { const k = chave(l.id, l.sid); return el("div", { className: "linha-s" }, el("div", { className: "n" }, el("b", { textContent: l.nome }), el("small", { textContent: `${l.sabor ? l.sabor + " · " : ""}${brl.format(l.preco)} cada` })),
    el("div", { className: "qtd" }, el("button", { textContent: "−", onclick: () => mudarLinha(k, -1) }), el("b", { textContent: l.qtd }), el("button", { className: "mais", textContent: "+", disabled: livre(prod(l.id), l.sid) <= 0, onclick: () => mudarLinha(k, 1) })), el("div", { className: "v", textContent: brl.format(l.qtd * l.preco) })); }));
  $("totalSacola").textContent = brl.format(total());
}
$("verSacola").onclick = () => { desenharSacola(); abrir("shSacola"); };
$("continuar").onclick = () => { try { $("nome1").value ||= localStorage.getItem("cantina:nome") || ""; $("tel1").value ||= localStorage.getItem("cantina:tel") || ""; } catch {} abrir("shDados"); };

function confete() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const cv = $("confete"), x = cv.getContext("2d"); cv.width = innerWidth; cv.height = innerHeight;
  const ps = Array.from({ length: 120 }, () => ({ x: innerWidth / 2, y: innerHeight * 0.4, vx: (Math.random() - 0.5) * 16, vy: -Math.random() * 15 - 4, r: 5 + Math.random() * 6, c: `hsl(${Math.random() * 360} 85% 60%)`, a: Math.random() * 6 }));
  let t = 0; const f = () => { x.clearRect(0, 0, cv.width, cv.height); ps.forEach((p) => { p.vy += 0.38; p.x += p.vx; p.y += p.vy; p.a += 0.2; x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.fillStyle = p.c; x.fillRect(-p.r / 2, -p.r / 2, p.r, p.r * 0.6); x.restore(); }); if (++t < 120) requestAnimationFrame(f); else x.clearRect(0, 0, cv.width, cv.height); }; f();
}
const nomeItem = (i) => `${i.qtd}× ${i.nome}${i.sabor ? ` (${i.sabor})` : ""}`;
function mostrarPix(r, festa) {
  const payload = cant.pix?.chave ? pixPayload({ chave: cant.pix.chave, nome: cant.pix.nome || cant.nome, cidade: cant.pix.cidade, valor: r.total, txid: r.codigo }) : "";
  $("pixResumo").textContent = `Código ${r.codigo} · ${r.itens.map(nomeItem).join(", ")}`; $("pixValor").textContent = brl.format(r.total);
  $("qr").hidden = !payload; if (payload) desenharQR($("qr"), payload, 480);
  $("copiarPix").hidden = !payload; $("pixChave").textContent = payload ? `Chave Pix: ${cant.pix.chave}${cant.pix.nome ? " · " + cant.pix.nome : ""}` : "Pix ainda não configurado. Combine o pagamento com a equipe.";
  $("copiarPix").onclick = async () => { try { await navigator.clipboard.writeText(payload); $("copiarPix").textContent = "Código copiado ✓"; setTimeout(() => ($("copiarPix").textContent = "Copiar código Pix (copia e cola)"), 2200); } catch { window.prompt("Copie o código Pix:", payload); } };
  const zap = String(cant.whatsapp || "").replace(/\D/g, "");
  $("comprovante").hidden = !zap; if (zap) $("comprovante").href = `https://wa.me/${zap.length <= 11 ? "55" + zap : zap}?text=${encodeURIComponent(`Olá! Fiz a reserva ${r.codigo} na ${cant.nome} (${brl.format(r.total)}) e já paguei. Segue o comprovante:`)}`;
  abrir("shPix"); if (festa) confete();
}
$("fecharPix").onclick = fechar; $("minha").onclick = () => { const m = memoria(); if (m) mostrarPix(m); };

$("reservar").onclick = async () => {
  const nome = $("nome1").value.trim(), tel = $("tel1").value.trim(), erro = (m) => { $("erro").textContent = m; $("erro").hidden = false; };
  $("erro").hidden = true; if ($("armadilha").value) return;
  if (nome.length < 2) return erro("Diga seu nome."); if (tel.replace(/\D/g, "").length < 10) return erro("Confira o WhatsApp, com DDD.");
  if (!cant.aberta) return erro("As reservas foram encerradas."); const ls = linhas(); if (!ls.length) return erro("A sacola está vazia.");
  $("reservar").disabled = true;
  try {
    const resp = await fetch("/.netlify/functions/reservar-cantina", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cantinaId: cid, nome, telefone: tel, obs: $("obs").value.trim().slice(0, 200), armadilha: $("armadilha").value, itens: ls.map((l) => ({ id: l.id, sid: l.sid, qtd: l.qtd })) }) });
    const dados = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(dados.erro || "Não foi possível reservar agora.");
    const r = dados.reserva;
    try { localStorage.setItem("cantina:" + cid, JSON.stringify(r)); localStorage.setItem("cantina:nome", nome); localStorage.setItem("cantina:tel", tel); } catch {}
    cesta.clear(); desenhar(); mostrarPix(r, true);
  } catch (e) { erro(e.message || "Não foi possível reservar agora. Tente de novo em instantes."); if (/Acabou|dispon|esgot/i.test(e.message)) { fechar(); desenhar(); aviso(e.message); } }
  $("reservar").disabled = false;
};
$("compartilhar").onclick = () => navigator.share ? navigator.share({ title: cant?.nome, text: `Reserve na ${cant?.nome}`, url: location.href }).catch(() => {}) : navigator.clipboard?.writeText(location.href).then(() => aviso("Link copiado!"));
getDoc(doc(db, "configuracoes", "app")).then((s) => { $("igreja").textContent = s.data()?.nomeIgreja || ""; }).catch(() => {});

if (!cid) { $("status").textContent = "Link incompleto"; $("nome").textContent = "Cantina não encontrada"; }
else onSnapshot(doc(db, "cantinas", cid), (s) => { if (!s.exists()) { $("status").textContent = "Não encontrada"; $("nome").textContent = "Cantina não encontrada"; $("produtos").replaceChildren(); return; } cant = s.data(); desenhar(); if (!$("shItem").hidden && aberto) desenharItem(); }, () => ($("status").textContent = "Não foi possível carregar"));
