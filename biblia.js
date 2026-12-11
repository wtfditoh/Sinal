// Texto: João Ferreira de Almeida (domínio público), servido por bible-api.com e /.netlify/functions/biblia.
import { auth } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

const $ = (id) => document.getElementById(id);
const PT = "Gênesis,Êxodo,Levítico,Números,Deuteronômio,Josué,Juízes,Rute,1 Samuel,2 Samuel,1 Reis,2 Reis,1 Crônicas,2 Crônicas,Esdras,Neemias,Ester,Jó,Salmos,Provérbios,Eclesiastes,Cantares,Isaías,Jeremias,Lamentações,Ezequiel,Daniel,Oséias,Joel,Amós,Obadias,Jonas,Miquéias,Naum,Habacuque,Sofonias,Ageu,Zacarias,Malaquias,Mateus,Marcos,Lucas,João,Atos,Romanos,1 Coríntios,2 Coríntios,Gálatas,Efésios,Filipenses,Colossenses,1 Tessalonicenses,2 Tessalonicenses,1 Timóteo,2 Timóteo,Tito,Filemom,Hebreus,Tiago,1 Pedro,2 Pedro,1 João,2 João,3 João,Judas,Apocalipse".split(",");
const EN = "Genesis,Exodus,Leviticus,Numbers,Deuteronomy,Joshua,Judges,Ruth,1 Samuel,2 Samuel,1 Kings,2 Kings,1 Chronicles,2 Chronicles,Ezra,Nehemiah,Esther,Job,Psalms,Proverbs,Ecclesiastes,Song of Solomon,Isaiah,Jeremiah,Lamentations,Ezekiel,Daniel,Hosea,Joel,Amos,Obadiah,Jonah,Micah,Nahum,Habakkuk,Zephaniah,Haggai,Zechariah,Malachi,Matthew,Mark,Luke,John,Acts,Romans,1 Corinthians,2 Corinthians,Galatians,Ephesians,Philippians,Colossenses,1 Thessalonians,2 Thessalonians,1 Timothy,2 Timothy,Titus,Philemon,Hebrews,James,1 Peter,2 Peter,1 John,2 John,3 John,Jude,Revelation".split(",");
const USFM = "GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV".split(" ");
const ATALHOS_LIVROS = ["Salmos", "João", "Mateus", "Romanos", "Efésios", "Filipenses"];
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
let livro = null, cap = null, versos = [], direitos = "", pedido = 0;
const marcados = new Set();
const botao = (texto, onclick, classe = "item") => Object.assign(document.createElement("button"), { textContent: texto, onclick, className: classe });

function barraAtalhosLivros() {
  const wrap = document.createElement("div");
  wrap.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px";
  for (const nome of ATALHOS_LIVROS) {
    const idx = PT.indexOf(nome);
    if (idx >= 0) {
      const b = botao(nome, () => capitulos(idx), "btn");
      b.style.cssText = "min-height:34px;padding:0 12px;font-size:12px";
      wrap.append(b);
    }
  }
  return wrap;
}

function mostrar(titulo, itens, grade) {
  if ($("passo")) $("passo").textContent = titulo;
  if ($("opcoes")) {
    $("opcoes").className = grade || "";
    if (livro === null && itens.length) {
      $("opcoes").replaceChildren(barraAtalhosLivros(), ...itens);
    } else {
      $("opcoes").replaceChildren(...itens);
    }
    $("opcoes").scrollTop = 0;
  }
  if ($("voltar")) $("voltar").hidden = livro === null;
  if ($("acoes")) $("acoes").hidden = cap === null;
  if ($("caps")) $("caps").hidden = cap === null;
}

function livros() {
  livro = cap = null; pedido++;
  mostrar("1. Escolha o livro", PT.map((nome, i) => botao(nome, () => capitulos(i))), "grade livros");
}

function capitulos(i) {
  livro = i; cap = null; pedido++;
  mostrar(`2. ${PT[i]} — escolha o capítulo`, Array.from({ length: CAPS[i] }, (_, n) => botao(n + 1, () => abrir(n + 1))), "grade");
}

function atualizarBotoesVersos() {
  const botoes = $("opcoes") ? $("opcoes").querySelectorAll("button.item") : [];
  botoes.forEach((b, idx) => {
    const v = versos[idx];
    if (v) b.setAttribute("aria-current", marcados.has(v.n));
  });
}

function preencher() {
  const nums = [...marcados].sort((a, b) => a - b);
  const faixas = [];
  for (const n of nums) {
    const f = faixas.at(-1);
    if (f && n === f[1] + 1) f[1] = n; else faixas.push([n, n]);
  }
  const ref = faixas.map(([a, b]) => (a === b ? a : `${a}-${b}`)).join(", ");
  const sel = $("versao");
  const valVersao = sel ? sel.value : "";
  const sigla = siglas[valVersao] || (valVersao === "aar" ? "AAR" : "Almeida");
  if ($("novo")) $("novo").click();
  if (!nums.length) {
    if ($("contagem")) $("contagem").textContent = "Toque nos versículos que quer projetar";
    return;
  }
  if ($("titulo")) $("titulo").value = `${PT[livro]} ${cap}:${ref} (${sigla})${direitos ? " | " + direitos : ""}`;
  if ($("letra")) $("letra").value = versos.filter((v) => marcados.has(v.n)).map((v) => `${v.n} ${v.t}`).join("\n\n");
  if ($("contagem")) $("contagem").textContent = `Selecionados: ${PT[livro]} ${cap}:${ref} (${nums.length} versículo${nums.length > 1 ? "s" : ""})`;
}

async function abrir(n) {
  cap = n; versos = []; marcados.clear(); preencher();
  const meu = ++pedido;
  const versao = $("versao") ? $("versao").value : "";
  mostrar(`${PT[livro]} ${cap}: carregando…`, []);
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

    const barraSelecao = document.createElement("div");
    barraSelecao.style.cssText = "display:flex;gap:8px;margin-bottom:10px";
    const btnTodos = botao("Selecionar capítulo", () => {
      versos.forEach((v) => marcados.add(v.n));
      atualizarBotoesVersos();
      preencher();
    }, "btn");
    btnTodos.style.cssText = "min-height:36px;padding:0 12px;font-size:12px;flex:1";
    const btnLimpar = botao("Limpar", () => {
      marcados.clear();
      atualizarBotoesVersos();
      preencher();
    }, "btn");
    btnLimpar.style.cssText = "min-height:36px;padding:0 12px;font-size:12px";
    barraSelecao.append(btnTodos, btnLimpar);

    const listaBotoes = versos.map((v) => {
      const b = botao(`${v.n}  ${v.t}`, () => {
        marcados.has(v.n) ? marcados.delete(v.n) : marcados.add(v.n);
        b.setAttribute("aria-current", marcados.has(v.n));
        preencher();
      });
      return b;
    });

    mostrar(`3. ${PT[livro]} ${cap} — toque nos versículos`, [barraSelecao, ...listaBotoes]);
  } catch {
    if (meu === pedido) {
      mostrar(
        "Não carregou a tradução selecionada.",
        [
          botao("Tentar de novo", () => abrir(n)),
          botao("Usar Almeida livre", () => {
            usuarioSelecionouVersao = true;
            if ($("versao")) $("versao").value = "";
            abrir(n);
          })
        ]
      );
    }
  }
}

const usar = (id) => (marcados.size ? $(id).click() : alert("Toque em pelo menos um versículo."));
if ($("enviarVersos")) $("enviarVersos").onclick = () => usar("enviar");
if ($("somarVersos")) $("somarVersos").onclick = () => usar("adicionar");
if ($("voltar")) $("voltar").onclick = () => (cap === null ? livros() : capitulos(livro));
if ($("capAnt")) $("capAnt").onclick = () => cap > 1 && abrir(cap - 1);
if ($("capSeg")) $("capSeg").onclick = () => cap < CAPS[livro] && abrir(cap + 1);
if ($("versao")) {
  $("versao").onchange = () => {
    usuarioSelecionouVersao = true;
    if (cap) abrir(cap);
  };
}

livros();

onAuthStateChanged(auth, async (u) => {
  if (!u) return;
  try {
    const { versoes } = await servidor({});
    let idAar = "";
    for (const v of versoes || []) {
      siglas[v.id] = v.sigla;
      const sel = $("versao");
      if (sel) {
        const jaExiste = [...sel.options].some((o) => o.value === v.id);
        if (!jaExiste) {
          sel.add(new Option(`${v.sigla}: ${v.nome}`, v.id));
        }
      }
      const rotulo = `${v.sigla || ""} ${v.nome || ""}`.toLowerCase();
      if (!idAar && (rotulo.includes("aar") || rotulo.includes("revista e atualizada"))) {
        idAar = v.id;
      }
    }
    if (idAar && !usuarioSelecionouVersao && $("versao")) {
      $("versao").value = idAar;
      if (cap) abrir(cap);
    }
  } catch (e) {
    console.warn("Versões do API.Bible indisponíveis:", e.message);
  }
});
