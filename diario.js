import { exigirLogin } from "./auth.js";
import { auth, db } from "./firebase-config.js";
import { collection, doc, addDoc, updateDoc, deleteDoc, onSnapshot, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { confirmarExclusao } from "./confirm.js";

const $ = (id) => document.getElementById(id);
const el = (tag, props, ...filhos) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos); return e; };
const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const limpar = (t) => (t || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
const cents = (v) => Math.round(v * 100);
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const deIso = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d, 12); };
const hojeIso = () => iso(new Date());
const somaDias = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const matiz = (nome) => [...limpar(nome)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
const avatar = (nome) => { const a = el("div", { className: "avatar", textContent: (nome || "?")[0].toUpperCase() }); a.style.setProperty("--h", matiz(nome)); return a; };

let col, lista = [], pessoas = [], periodo = "mes", editando = null, tipoSel = "saiu", abertoAntes = null, saldoAntes = 0, novoId = null, ultimoDesfazer = null;
let tToast;
const aviso = (msg, desfazer) => {
  $("toastTxt").textContent = msg; $("toast").hidden = false; $("toastDesfazer").hidden = !desfazer; ultimoDesfazer = desfazer || null;
  clearTimeout(tToast); tToast = setTimeout(() => ($("toast").hidden = true), desfazer ? 5500 : 3000);
};
$("toastDesfazer").onclick = () => { ultimoDesfazer?.(); $("toast").hidden = true; };

// ---------- cálculo ----------
// A conta de cada pessoa zera quando a soma chega a 0: tudo até ali fica ✅ (quitado), o resto está em aberto.
function calcular() {
  const ord = [...lista].sort((a, b) => a.data.localeCompare(b.data) || (a.criadoEm?.toMillis?.() || 0) - (b.criadoEm?.toMillis?.() || 0));
  const grupos = new Map();
  for (const e of ord) { e.quitado = false; if (e.tipo === "saldo") continue; const k = limpar(e.quem); if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(e); }
  pessoas = [];
  for (const es of grupos.values()) {
    let soma = 0, corte = -1;
    es.forEach((e, i) => { soma += cents(e.valor); if (soma === 0) corte = i; });
    es.forEach((e, i) => (e.quitado = i <= corte));
    const abertos = es.slice(corte + 1);
    if (abertos.length) pessoas.push({ quem: es[0].quem, aberto: abertos.reduce((s, e) => s + cents(e.valor), 0), itens: abertos.length });
  }
  pessoas.sort((a, b) => a.aberto - b.aberto);
}

const noPeriodo = (e) => {
  if (periodo === "tudo") return true;
  const d = deIso(e.data), h = new Date(); h.setHours(12, 0, 0, 0);
  if (periodo === "mes") return d.getMonth() === h.getMonth() && d.getFullYear() === h.getFullYear();
  const ini = somaDias(h, -((h.getDay() + 6) % 7)); // segunda-feira
  return d >= ini;
};

// ---------- desenho ----------
function contar(elem, de, para) {
  const t0 = performance.now(), dur = 800;
  const f = (t) => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 4); elem.textContent = brl.format((de + (para - de) * e) / 100); if (k < 1) requestAnimationFrame(f); };
  requestAnimationFrame(f);
}
function desenhar() {
  calcular();
  const vis = lista.filter(noPeriodo).filter((e) => e.tipo !== "saldo");
  const ganhei = vis.filter((e) => e.valor < 0).reduce((t, e) => t - cents(e.valor), 0), recebi = vis.filter((e) => e.valor > 0).reduce((t, e) => t + cents(e.valor), 0);
  const devem = pessoas.filter((p) => p.aberto < 0), receber = devem.reduce((t, p) => t - p.aberto, 0);
  contar($("saldo"), saldoAntes, receber); saldoAntes = receber;
  $("saldoSub").textContent = !lista.length ? "Comece anotando a primeira diária" : devem.length ? `${devem.length} pessoa${devem.length > 1 ? "s" : ""} ${devem.length > 1 ? "devem" : "deve"} a você` : "Tudo em dia ✅";
  $("stGanhei").textContent = brl.format(ganhei / 100); $("stRecebi").textContent = brl.format(recebi / 100); $("stDiarias").textContent = vis.filter((e) => e.valor < 0).length;
  const antigo = lista.filter((e) => e.tipo === "saldo").reduce((t, e) => t + cents(e.valor), 0);
  $("antigo").hidden = !antigo; $("antigo").textContent = `Valor antigo anotado: ${brl.format(antigo / 100)}`;

  // quem acabou de quitar? (aberto foi diferente de zero e agora sumiu)
  const agora = new Map(pessoas.map((p) => [limpar(p.quem), p.aberto]));
  if (abertoAntes) for (const [k, v] of abertoAntes) if (v !== 0 && !agora.has(k)) { confete(); aviso(`${lista.find((e) => limpar(e.quem) === k)?.quem || "Conta"} quitou ✅`); break; }
  abertoAntes = agora;

  // lançar rápido: combinações que se repetem (ex.: Vanessa -50)
  const freq = new Map();
  for (const e of lista) if (e.tipo !== "saldo" && e.valor < 0 && e.data >= iso(somaDias(new Date(), -90))) { const k = `${limpar(e.quem)}|${e.valor}`; const f = freq.get(k) || { e, n: 0 }; f.n++; freq.set(k, f); }
  const top = [...freq.values()].filter((f) => f.n >= 2).sort((a, b) => b.n - a.n).slice(0, 6);
  $("rapidos").hidden = !top.length;
  $("chipsRapidos").replaceChildren(...top.map(({ e }) => el("button", { className: "chip", onclick: () => salvar({ valor: e.valor, quem: e.quem, nota: e.nota || "", data: hojeIso(), cobrar: true }, true) }, `${e.quem} `, el("b", { textContent: brl.format(Math.abs(e.valor)) }))));

  // contas em aberto
  $("pessoas").hidden = !pessoas.length;
  const maior = Math.max(1, ...pessoas.map((p) => Math.abs(p.aberto)));
  $("cartoesPessoas").replaceChildren(...pessoas.map((p, i) => {
    const c = el("div", { className: "pessoa" }, el("div", { className: "topo" }, avatar(p.quem), el("b", { textContent: p.quem })),
      el("div", { className: "deve", textContent: brl.format(Math.abs(p.aberto) / 100) }), el("small", { textContent: p.aberto < 0 ? `te deve · ${p.itens} diária${p.itens > 1 ? "s" : ""}` : "pagou a mais (adiantado)" }),
      el("div", { className: "barra" }, el("i")), el("button", { className: "btn btn-primary", textContent: p.aberto < 0 ? "Recebi o pagamento" : "Acertar", onclick: () => abrirPagamento(p) }));
    c.style.animationDelay = i * 70 + "ms"; requestAnimationFrame(() => c.querySelector(".barra i").style.setProperty("--w", (Math.abs(p.aberto) / maior) * 100 + "%")); return c;
  }));

  // linha do tempo por dia
  const dias = new Map();
  for (const e of lista.filter(noPeriodo).sort((a, b) => b.data.localeCompare(a.data) || (b.criadoEm?.toMillis?.() || 0) - (a.criadoEm?.toMillis?.() || 0))) { if (!dias.has(e.data)) dias.set(e.data, []); dias.get(e.data).push(e); }
  let i = 0;
  $("linha").replaceChildren(...(dias.size ? [...dias].map(([d, es]) => {
    const dt = deIso(d), hoje = hojeIso(), rot = d === hoje ? "Hoje" : d === iso(somaDias(new Date(), -1)) ? "Ontem" : dt.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "short" }).replace(/-feira/i, "");
    const dia = es.filter((e) => e.tipo !== "saldo"), ganho = dia.filter((e) => e.valor < 0).reduce((t, e) => t - cents(e.valor), 0), rec = dia.filter((e) => e.valor > 0).reduce((t, e) => t + cents(e.valor), 0);
    return el("section", { className: "dia" }, el("div", { className: "dia-cab" }, el("b", { textContent: rot }), el("span", { className: "t", textContent: [ganho ? `${brl.format(ganho / 100)} em diárias` : "", rec ? `+${brl.format(rec / 100)} recebido` : ""].filter(Boolean).join(" · ") })),
      ...es.map((e) => {
        const saldoIni = e.tipo === "saldo";
        const b = el("button", { className: "lanc" + (saldoIni ? " saldo-ini" : "") + (e.id === novoId ? " novo" : ""), onclick: () => abrirFolha(e) },
          saldoIni ? el("div", { className: "avatar", textContent: "★" }) : avatar(e.quem),
          el("div", { className: "meio" }, el("b", {}, saldoIni ? "Saldo anterior" : e.quem, ...(saldoIni ? [] : e.valor < 0 ? [el("span", { className: "selo" + (e.quitado ? " ok" : ""), textContent: e.quitado ? "✅ recebido" : "a receber" })] : [el("span", { className: "selo ok", textContent: "pagou" })])),
            ...(e.nota && e.nota !== "pagou" ? [el("small", { textContent: e.nota })] : [])),
          el("div", { className: "v " + (e.valor >= 0 ? "pos" : "neg"), textContent: (e.valor >= 0 ? "+" : "") + brl.format(Math.abs(e.valor)).replace(/\s/g, " ") }));
        b.style.setProperty("--i", Math.min(i++, 14)); return b;
      }));
  }) : [el("div", { className: "vazio" }, el("b", { textContent: lista.length ? "Nada neste período" : "Seu diário está vazio" }), lista.length ? "Troque o período acima ou lance algo novo." : "Toque no + para anotar a primeira diária, ou use “Importar do WhatsApp” pra trazer o que você já tem.")]));
  novoId = null;
}

// ---------- folha de lançamento ----------
const abrir = (id) => { $("fundoSheet").hidden = false; $(id).hidden = false; };
const fecharTudo = () => { $("fundoSheet").hidden = true; ["folha", "folhaPagar", "folhaImp"].forEach((x) => ($(x).hidden = true)); };
$("fundoSheet").onclick = fecharTudo;
const num = (t) => { const v = parseFloat(String(t).replace(/\./g, "").replace(",", ".")); return Number.isFinite(v) ? v : NaN; };

function marcarTipo(t) { tipoSel = t; document.querySelectorAll("#tipo button").forEach((b) => b.classList.toggle("on", b.dataset.t === t)); }
function marcarData(d) {
  $("fData").value = d; const h = hojeIso();
  document.querySelectorAll(".datas button").forEach((b) => b.classList.toggle("on", iso(somaDias(new Date(), +b.dataset.d)) === d));
  if (d !== h && d !== iso(somaDias(new Date(), -1))) document.querySelectorAll(".datas button").forEach((b) => b.classList.remove("on"));
}
function nomesRecentes() {
  const c = new Map();
  for (const e of lista) if (e.tipo !== "saldo" && e.quem) c.set(e.quem, (c.get(e.quem) || 0) + 1);
  return [...c].sort((a, b) => b[1] - a[1]).map(([n]) => n);
}

function abrirFolha(e) {
  editando = e?.id || null;
  if (e?.tipo === "saldo") { $("folhaTitulo").textContent = "Saldo anterior"; } else $("folhaTitulo").textContent = e ? "Editar lançamento" : "Novo lançamento";
  marcarTipo(e && e.valor > 0 ? "entrou" : "saiu");
  $("fValor").value = e ? String(Math.abs(e.valor)).replace(".", ",") : ""; $("fQuem").value = e?.tipo === "saldo" ? "Saldo anterior" : e?.quem || ""; $("fNota").value = e?.nota || "";
  marcarData(e?.data || hojeIso());
  const nomes = nomesRecentes();
  $("listaQuem").replaceChildren(...nomes.map((n) => el("option", { value: n })));
  $("chipsQuem").replaceChildren(...nomes.slice(0, 8).map((n) => el("button", { type: "button", className: "chip", textContent: n, onclick: () => { $("fQuem").value = n; } })));
  $("fExcluir").hidden = !e; $("fSalvar").textContent = e ? "Salvar" : "Adicionar"; abrir("folha");
  setTimeout(() => $("fValor").focus(), 120);
}
document.querySelectorAll("#tipo button").forEach((b) => (b.onclick = () => marcarTipo(b.dataset.t)));
document.querySelectorAll(".datas button").forEach((b) => (b.onclick = () => marcarData(iso(somaDias(new Date(), +b.dataset.d)))));
$("fData").onchange = () => $("fData").value && marcarData($("fData").value);
$("novo").onclick = () => abrirFolha(null);

async function salvar(dados, comDesfazer) {
  try {
    const ref = await addDoc(col, { ...dados, criadoEm: serverTimestamp() });
    novoId = ref.id;
    aviso(`${dados.quem}: ${dados.valor < 0 ? "diária de" : "recebeu"} ${brl.format(Math.abs(dados.valor))} anotada`, comDesfazer ? () => deleteDoc(ref).catch(() => {}) : null);
  } catch { aviso("Não foi possível salvar. Verifique a conexão."); }
}
$("fSalvar").onclick = async () => {
  const v = num($("fValor").value), quem = $("fQuem").value.trim();
  if (!(v > 0)) return aviso("Digite o valor.");
  const eSaldo = editando && lista.find((e) => e.id === editando)?.tipo === "saldo";
  if (!quem && !eSaldo) return aviso("Diga quem paga.");
  const dados = { valor: Math.round(v * 100) / 100 * (tipoSel === "saiu" ? -1 : 1), quem: eSaldo ? "Saldo anterior" : quem.slice(0, 60), nota: $("fNota").value.trim().slice(0, 200), data: $("fData").value || hojeIso(), cobrar: !eSaldo, ...(eSaldo ? { tipo: "saldo" } : {}) };
  fecharTudo();
  if (editando) { try { await updateDoc(doc(col, editando), dados); novoId = editando; } catch { aviso("Não foi possível salvar."); } }
  else await salvar(dados, false);
};
$("fExcluir").onclick = async () => {
  const e = lista.find((x) => x.id === editando);
  if (!(await confirmarExclusao(`Excluir "${e?.quem}" de ${brl.format(Math.abs(e?.valor || 0))}?`))) return;
  fecharTudo(); deleteDoc(doc(col, editando)).catch(() => aviso("Não foi possível excluir."));
};

// ---------- receber pagamento ----------
let pagando = null;
function abrirPagamento(p) {
  pagando = p; $("pagarTitulo").textContent = p.aberto < 0 ? `${p.quem} pagou?` : `Acertar com ${p.quem}`;
  $("pagarSub").textContent = `${p.quem} te deve ${brl.format(Math.abs(p.aberto) / 100)}. Se pagar tudo, as diárias ficam ✅ recebidas.`;
  $("pgValor").value = String(Math.abs(p.aberto) / 100).replace(".", ","); abrir("folhaPagar");
}
$("pgConfirmar").onclick = async () => {
  const v = num($("pgValor").value); if (!(v > 0)) return aviso("Digite o valor.");
  fecharTudo();
  await salvar({ valor: Math.round(v * 100) / 100 * (pagando.aberto < 0 ? 1 : -1), quem: pagando.quem, nota: "pagou", data: hojeIso(), cobrar: true }, false);
};

// ---------- importar do WhatsApp ----------
const SEMANA = { domingo: 0, dom: 0, segunda: 1, seg: 1, terca: 2, ter: 2, quarta: 3, qua: 3, quinta: 4, qui: 4, sexta: 5, sex: 5, sabado: 6, sab: 6 };
let previa = [];
function lerZap(texto) {
  const hoje = new Date(); let msg = null, dia = null; const saida = [];
  const ultimo = (wd, ref) => { const d = new Date(ref); while (d.getDay() !== wd) d.setDate(d.getDate() - 1); return d; };
  for (let l of texto.replace(/\r/g, "").split("\n")) {
    const m = l.match(/^\[(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?,?\s*\d{1,2}:\d{2}(?::\d{2})?\]\s*[^:]+:\s*(.*)$/);
    if (m) { let ano = m[3] ? +m[3] : hoje.getFullYear(); if (ano < 100) ano += 2000; if (!m[3] && +m[2] - 1 > hoje.getMonth()) ano--; msg = new Date(ano, +m[2] - 1, +m[1], 12); dia = msg; l = m[4]; }
    l = l.trim(); if (!l || !msg) continue;
    const h = l.match(/^[-–•*]?\s*([a-zçáéíóú]+)\s*[:.]?\s*$/i);
    if (h && SEMANA[limpar(h[1])] !== undefined) { dia = ultimo(SEMANA[limpar(h[1])], msg); continue; }
    l = l.replace(/^[-–•*]\s+/, "").replace(/[✅✔☑️]/gu, "").trim();
    const n = l.match(/([+\-–]?)\s?(\d+(?:[.,]\d{1,2})?)/); if (!n) continue;
    let valor = parseFloat(n[2].replace(",", ".")), resto = (l.slice(0, n.index) + " " + l.slice(n.index + n[0].length)).replace(/^[\s\-–:]+|[\s\-–:]+$/g, "").trim();
    const saldo = /antigo|anterior|saldo/i.test(resto);
    const pag = resto.match(/^(.+?)\s+pagou\b/i);
    valor = saldo ? valor : n[1] === "+" ? valor : -valor;
    saida.push({ valor, quem: saldo ? "Saldo anterior" : pag ? pag[1].trim() : resto || "Sem nome", nota: pag ? "pagou" : "", data: iso(dia), tipo: saldo ? "saldo" : undefined });
  }
    return saida.map((e) => ({ ...e, cobrar: e.tipo !== "saldo" })).filter((e) => !lista.some((x) => x.data === e.data && limpar(x.quem) === limpar(e.quem) && x.valor === e.valor));
}
$("abrirImport").onclick = () => { previa = []; $("impPrevia").replaceChildren(); $("impConfirmar").hidden = true; abrir("folhaImp"); };
$("impLer").onclick = () => {
  previa = lerZap($("impTexto").value);
  $("impPrevia").replaceChildren(...(previa.length ? previa.map((e) => el("div", { className: "imp-lin" }, el("span", {}, e.quem, el("br"), el("small", { textContent: deIso(e.data).toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short" }) + (e.tipo === "saldo" ? " · valor antigo" : e.valor < 0 ? " · diária" : " · pagou") })), el("b", { textContent: (e.valor >= 0 ? "+" : "") + brl.format(Math.abs(e.valor)) }))) : [el("p", { className: "sub", textContent: "Não encontrei lançamentos novos. Confira se o texto tem a data entre colchetes e os valores." })]));
  $("impConfirmar").hidden = !previa.length; $("impConfirmar").textContent = `Importar ${previa.length} lançamento${previa.length > 1 ? "s" : ""}`;
};
$("impConfirmar").onclick = async () => {
  fecharTudo();
  try { for (const e of previa) { const d = { ...e }; if (d.tipo === undefined) delete d.tipo; await addDoc(col, { ...d, criadoEm: serverTimestamp() }); } aviso(`${previa.length} lançamentos importados ✅`); confete(); }
  catch { aviso("Não consegui importar tudo. Tente de novo."); }
};

// ---------- confete ----------
function confete() {
  const cv = $("confete"), x = cv.getContext("2d"); cv.width = innerWidth; cv.height = innerHeight;
  const ps = Array.from({ length: 90 }, () => ({ x: innerWidth / 2, y: innerHeight * 0.45, vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 14 - 4, r: 4 + Math.random() * 5, c: `hsl(${Math.random() * 360} 85% 60%)`, a: Math.random() * 6 }));
  let t = 0; const f = () => { x.clearRect(0, 0, cv.width, cv.height); ps.forEach((p) => { p.vy += 0.35; p.x += p.vx; p.y += p.vy; p.a += 0.2; x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.fillStyle = p.c; x.fillRect(-p.r / 2, -p.r / 2, p.r, p.r * 0.6); x.restore(); }); if (++t < 110) requestAnimationFrame(f); else x.clearRect(0, 0, cv.width, cv.height); };
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) f();
}

document.querySelectorAll("#periodo button").forEach((b) => (b.onclick = () => { periodo = b.dataset.p; document.querySelectorAll("#periodo button").forEach((x) => x.classList.toggle("ativo", x === b)); desenhar(); }));
addEventListener("keydown", (e) => e.key === "Escape" && fecharTudo());

exigirLogin(() => {
  const uid = auth.currentUser?.uid;
  col = collection(db, "diario", uid, "lancamentos");
  onSnapshot(col, (s) => { lista = s.docs.map((d) => ({ ...d.data(), id: d.id })); desenhar(); }, () => ($("saldoSub").textContent = "Sem permissão. Publique as regras do Firestore."));
});
