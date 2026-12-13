// Texto: João Ferreira de Almeida (domínio público), servido por bible-api.com e /.netlify/functions/biblia.
import { auth } from "./firebase-config.js";
import { mudar } from "./controle.js";
import { somar } from "./playlists.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

const $ = (id) => document.getElementById(id);
const PT = "Gênesis,Êxodo,Levítico,Números,Deuteronômio,Josué,Juízes,Rute,1 Samuel,2 Samuel,1 Reis,2 Reis,1 Crônicas,2 Crônicas,Esdras,Neemias,Ester,Jó,Salmos,Provérbios,Eclesiastes,Cantares,Isaías,Jeremias,Lamentações,Ezequiel,Daniel,Oséias,Joel,Amós,Obadias,Jonas,Miquéias,Naum,Habacuque,Sofonias,Ageu,Zacarias,Malaquias,Mateus,Marcos,Lucas,João,Atos,Romanos,1 Coríntios,2 Coríntios,Gálatas,Efésios,Filipenses,Colossenses,1 Tessalonicenses,2 Tessalonicenses,1 Timóteo,2 Timóteo,Tito,Filemom,Hebreus,Tiago,1 Pedro,2 Pedro,1 João,2 João,3 João,Judas,Apocalipse".split(",");
const EN = "Genesis,Exodus,Leviticus,Numbers,Deuteronomy,Joshua,Judges,Ruth,1 Samuel,2 Samuel,1 Kings,2 Kings,1 Chronicles,2 Chronicles,Ezra,Nehemiah,Esther,Job,Psalms,Proverbs,Ecclesiastes,Song of Solomon,Isaiah,Jeremiah,Lamentations,Ezekiel,Daniel,Hosea,Joel,Amos,Obadiah,Jonah,Micah,Nahum,Habakkuk,Zephaniah,Haggai,Zechariah,Malachi,Matthew,Mark,Luke,John,Acts,Romans,1 Corinthians,2 Corinthians,Galatians,Ephesians,Philippians,Colossians,1 Thessalonians,2 Thessalonians,1 Timothy,2 Timothy,Titus,Philemon,Hebrews,James,1 Peter,2 Peter,1 John,2 John,3 John,Jude,Revelation".split(",");
const USFM = "GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV".split(" ");
const USADOS = ["Salmos", "João", "Mateus", "Romanos", "Provérbios", "Isaías"];
const GRUPOS = [
  [0, "Lei", 0, 5], [0, "Históricos", 5, 17], [0, "Poéticos", 17, 22], [0, "Profetas", 22, 39],
  [1, "Evangelhos e Atos", 39, 44], [1, "Cartas e Apocalipse", 44, 66],
];
let siglas = {};
let usuarioSelecionouVersao = false;
async function servidor(corpo) {
  const r = await fetch("/.netlify/functions/biblia", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${await auth.currentUser.getIdToken()}` },
    body: JSON.stringify(corpo),
  });
  if (!r.ok) throw new Error(r.status);
  return r.json();
}

const CAPS = [50,40,27,36,34,24,21,4,31,24,22,25,29,36,10,13,10,42,150,31,12,8,66,52,5,48,12,14,3,9,1,4,7,3,3,3,2,14,4,28,16,24,21,28,16,16,13,6,6,4,4,5,3,6,4,3,1,13,5,5,3,5,1,1,1,22];
let livro = null, cap = null, versos = [], direitos = "", pedido = 0, teste = 1, selecao = null;
const marcados = new Set();
const el = (tag, props, ...filhos) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos); return e; };
const botao = (texto, onclick, classe = "") => el("button", { type: "button", textContent: texto, onclick, className: classe });
const tela = (...nos) => { $("opcoes").replaceChildren(...nos); window.scrollTo({ top: 0 }); };

function cabecalho(titulo, voltar, ...extra) {
  return el("div", { className: "cab" }, botao("‹", voltar, "btn volta"), el("h2", { textContent: titulo }), ...extra);
}

function livros() {
  livro = cap = null; pedido++; marcados.clear(); preencher();
  const abas = el("div", { className: "seg" }, ...[[0, "Antigo Testamento"], [1, "Novo Testamento"]].map(([t, nome]) =>
    botao(nome, () => { teste = t; livros(); }, "seg-btn" + (teste === t ? " ativo" : ""))));
  const usados = el("div", { className: "usados" }, ...USADOS.map((n) => botao(n, () => capitulos(PT.indexOf(n)), "chip-btn")));
  const grupos = GRUPOS.filter((g) => g[0] === teste).flatMap(([, nome, de, ate]) => [
    el("h3", { className: "grupo", textContent: nome }),
    el("div", { className: "grade2" }, ...PT.slice(de, ate).map((n, i) => botao(n, () => capitulos(de + i), "livro"))),
  ]);
  tela(abas, el("h3", { className: "grupo", textContent: "Mais usados" }), usados, ...grupos);
}

function capitulos(i) {
  livro = i; cap = null; pedido++; marcados.clear(); preencher();
  tela(cabecalho(PT[i], livros), el("p", { className: "sub", textContent: "Escolha o capítulo" }),
    el("div", { className: "grade6" }, ...Array.from({ length: CAPS[i] }, (_, n) => botao(n + 1, () => abrir(n + 1), "cap"))));
}

function marcar() {
  [...$("opcoes").querySelectorAll(".verso")].forEach((b, i) => b.setAttribute("aria-current", marcados.has(versos[i]?.n)));
  preencher();
}

function preencher() {
  const nums = [...marcados].sort((a, b) => a - b);
  const faixas = [];
  for (const n of nums) {
    const f = faixas.at(-1);
    if (f && n === f[1] + 1) f[1] = n; else faixas.push([n, n]);
  }
  const ref = faixas.map(([a, b]) => (a === b ? a : `${a}-${b}`)).join(", ");
  const valVersao = $("versao").value;
  const sigla = siglas[valVersao] || "Almeida";
  $("acoes").hidden = !nums.length;
  if (!nums.length) { selecao = null; return; }
  selecao = {
    titulo: `${PT[livro]} ${cap}:${ref} (${sigla})${direitos ? " | " + direitos : ""}`,
    slides: versos.filter((v) => marcados.has(v.n)).map((v) => ({ texto: `${v.n} ${v.t}` })),
  };
  $("contagem").textContent = `${PT[livro]} ${cap}:${ref}`;
}

async function abrir(n) {
  cap = n; versos = []; marcados.clear(); preencher();
  const meu = ++pedido;
  const mudarCap = (d) => () => abrir(cap + d);
  const nav = [botao("‹", mudarCap(-1), "btn volta"), botao("›", mudarCap(1), "btn volta")];
  nav[0].disabled = n <= 1; nav[1].disabled = n >= CAPS[livro];
  const topo = cabecalho(`${PT[livro]} ${cap}`, () => capitulos(livro), ...nav);
  tela(topo, el("p", { className: "sub", textContent: "Carregando…" }));
  const versao = $("versao").value;
  try {
    let lista, aviso = "";
    if (versao) {
      const d = await servidor({ versao, passagem: `${USFM[livro]}.${cap}` });
      aviso = (d.direitos || "").replace(/\s+/g, " ").trim();
      lista = [...(d.texto || "").matchAll(/\[(\d+)\]([^\[]*)/g)].map((m) => ({ n: +m[1], t: m[2].replace(/\s+/g, " ").trim() }));
    } else {
      const r = await fetch(`https://bible-api.com/${encodeURIComponent(`${EN[livro]} ${cap}`)}?translation=almeida&single_chapter_book_matching=indifferent`);
      if (!r.ok) throw new Error(r.status);
      lista = (await r.json()).verses.map((v) => ({ n: v.verse, t: v.text.replace(/\s+/g, " ").trim() }));
    }
    if (meu !== pedido) return;
    versos = lista; direitos = aviso;
    const tudo = el("div", { className: "dupla" },
      botao("Capítulo todo", () => { versos.forEach((v) => marcados.add(v.n)); marcar(); }, "btn"),
      botao("Limpar", () => { marcados.clear(); marcar(); }, "btn"));
    const linhas = versos.map((v) => {
      const b = el("button", { type: "button", className: "verso" }, el("b", { textContent: v.n }), el("span", { textContent: v.t }));
      b.onclick = () => { marcados.has(v.n) ? marcados.delete(v.n) : marcados.add(v.n); marcar(); };
      return b;
    });
    $("opcoes").replaceChildren(topo, tudo, ...linhas);
  } catch {
    if (meu === pedido) {
      $("opcoes").replaceChildren(topo, el("p", { className: "sub", textContent: "Não carregou essa tradução." }),
        botao("Tentar de novo", () => abrir(n), "btn"),
        botao("Usar Almeida livre", () => { usuarioSelecionouVersao = true; $("versao").value = ""; abrir(n); }, "btn"));
    }
  }
}

$("enviarVersos").onclick = () => selecao && mudar({ ...selecao, idx: 0, oculto: false });
$("somarVersos").onclick = () => selecao && somar(selecao);
$("versao").onchange = () => { usuarioSelecionouVersao = true; if (cap) abrir(cap); };

// "joao 3 16", "Jo 3:16-18", "sl 23"
const simples = (t) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s/g, "");
const CURTOS = { jo: "João", sl: "Salmos", mt: "Mateus", mc: "Marcos", lc: "Lucas", rm: "Romanos", pv: "Provérbios", gn: "Gênesis", ap: "Apocalipse" };
$("ref").onkeydown = async (e) => {
  if (e.key !== "Enter") return;
  const m = e.target.value.trim().match(/^(.+?)\s*(\d+)(?:\s*[:.,\s]\s*(\d+)(?:\s*-\s*(\d+))?)?$/);
  const nome = m && simples(CURTOS[simples(m[1])] || m[1]);
  let i = m ? PT.findIndex((p) => simples(p) === nome) : -1;
  if (m && i < 0) i = PT.findIndex((p) => simples(p).startsWith(nome));
  if (i < 0 || +m[2] < 1 || +m[2] > CAPS[i]) return alert("Não achei essa referência. Ex.: João 3 16");
  livro = i; teste = i >= 39 ? 1 : 0;
  e.target.blur();
  await abrir(+m[2]);
  if (!m[3] || livro !== i) return;
  versos.forEach((v) => v.n >= +m[3] && v.n <= +(m[4] || m[3]) && marcados.add(v.n));
  marcar();
};

livros();

// Identifica as 4 traduções que a igreja usa, mesmo que a API as chame de outro jeito.
const ALVOS = [
  ["ARC", "Almeida Revista e Corrigida", /\barc\b|revista e corrigida/i],
  ["ARA", "Almeida Revista e Atualizada", /\bara\b|\baar\b|revista e atualizada/i],
  ["NAA", "Nova Almeida Atualizada", /\bnaa\b|nova almeida atualizada/i],
  ["NVI", "Nova Versão Internacional", /\bnvi\b|nova vers[aã]o internacional/i],
];
onAuthStateChanged(auth, async (u) => {
  if (!u) return;
  const sel = $("versao");
  try {
    const { versoes } = await servidor({});
    const achadas = {};
    for (const v of versoes || []) {
      const rotulo = `${v.sigla || ""} ${v.nome || ""}`;
      const alvo = ALVOS.find(([, , re]) => re.test(rotulo));
      if (alvo && !achadas[alvo[0]]) { achadas[alvo[0]] = v; siglas[v.id] = alvo[0]; }
      else siglas[v.id] = v.sigla || v.nome;
    }
    const outras = (versoes || []).filter((v) => !Object.values(achadas).includes(v));
    sel.replaceChildren(new Option("Almeida (uso livre)", ""),
      ...ALVOS.map(([sig, nome]) => { const o = new Option(achadas[sig] ? `${sig} · ${nome}` : `${sig} · indisponível`, achadas[sig]?.id || ""); o.disabled = !achadas[sig]; o.dataset.sig = sig; return o; }),
      ...outras.map((v) => new Option(`${v.sigla || ""} ${v.nome || ""}`.trim(), v.id)));
    let salva = ""; try { salva = localStorage.getItem("sinalVersao") || ""; } catch {}
    const padrao = [...sel.options].some((o) => o.value === salva && !o.disabled) ? salva : (achadas.ARA || achadas.ARC)?.id || "";
    if (!usuarioSelecionouVersao && padrao) { sel.value = padrao; if (cap) abrir(cap); }
  } catch (e) {
    console.warn("Versões do API.Bible indisponíveis:", e.message);
  }
});
$("versao").addEventListener("change", (e) => { try { localStorage.setItem("sinalVersao", e.target.value); } catch {} });
