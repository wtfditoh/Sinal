// Texto: João Ferreira de Almeida (domínio público), servido por bible-api.com.
import { auth } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

const $ = (id) => document.getElementById(id);
const PT = "Gênesis,Êxodo,Levítico,Números,Deuteronômio,Josué,Juízes,Rute,1 Samuel,2 Samuel,1 Reis,2 Reis,1 Crônicas,2 Crônicas,Esdras,Neemias,Ester,Jó,Salmos,Provérbios,Eclesiastes,Cantares,Isaías,Jeremias,Lamentações,Ezequiel,Daniel,Oséias,Joel,Amós,Obadias,Jonas,Miquéias,Naum,Habacuque,Sofonias,Ageu,Zacarias,Malaquias,Mateus,Marcos,Lucas,João,Atos,Romanos,1 Coríntios,2 Coríntios,Gálatas,Efésios,Filipenses,Colossenses,1 Tessalonicenses,2 Tessalonicenses,1 Timóteo,2 Timóteo,Tito,Filemom,Hebreus,Tiago,1 Pedro,2 Pedro,1 João,2 João,3 João,Judas,Apocalipse".split(",");
const EN = "Genesis,Exodus,Leviticus,Numbers,Deuteronomy,Joshua,Judges,Ruth,1 Samuel,2 Samuel,1 Kings,2 Kings,1 Chronicles,2 Chronicles,Ezra,Nehemiah,Esther,Job,Psalms,Proverbs,Ecclesiastes,Song of Solomon,Isaiah,Jeremiah,Lamentations,Ezekiel,Daniel,Hosea,Joel,Amos,Obadiah,Jonah,Micah,Nahum,Habakkuk,Zephaniah,Haggai,Zechariah,Malachi,Matthew,Mark,Luke,John,Acts,Romans,1 Corinthians,2 Corinthians,Galatians,Ephesians,Philippians,Colossians,1 Thessalonians,2 Thessalonians,1 Timothy,2 Timothy,Titus,Philemon,Hebrews,James,1 Peter,2 Peter,1 John,2 John,3 John,Jude,Revelation".split(",");
const USFM = "GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV".split(" ");
let siglas = {};

async function servidor(corpo) {
  const r = await fetch("/.netlify/functions/biblia", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${await auth.currentUser.getIdToken()}` },
    body: JSON.stringify(corpo),
  });
  if (!r.ok) throw new Error(r.status);
  return r.json();
}

const limpar = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, "");
const NOMES = PT.map(limpar);

async function buscar() {
  const m = $("ref").value.trim().match(/^(.+?)\s*(\d+)(?:\s*[:.]\s*(\d+(?:\s*-\s*\d+)?))?$/);
  if (!m) return alert("Escreva assim: João 3:16, João 3:16-18 ou Salmos 23");
  const q = limpar(m[1]);
  let i = NOMES.indexOf(q);
  if (i < 0) i = NOMES.findIndex((n) => n.startsWith(q));
  if (i < 0) return alert("Livro não encontrado.");
  const versos = m[3]?.replace(/\s/g, "");
  const consulta = `${EN[i]} ${m[2]}${versos ? ":" + versos : ""}`;
  $("buscarRef").disabled = true;
  try {
    const versao = $("versao").value;
    let slides, sigla = "Almeida", direitos = "";
    if (versao) {
      const [a, b] = (versos || "").split("-");
      const base = `${USFM[i]}.${m[2]}`;
      const passagem = a ? `${base}.${a}${b ? `-${base}.${b}` : ""}` : base;
      const d = await servidor({ versao, passagem });
      sigla = siglas[versao];
      direitos = d.direitos;
      slides = d.texto.split(/(?=\[\d+\])/).map((t) => t.replace(/\[(\d+)\]/, "$1 ").replace(/\s+/g, " ").trim()).filter(Boolean);
    } else {
      const r = await fetch(`https://bible-api.com/${encodeURIComponent(consulta)}?translation=almeida&single_chapter_book_matching=indifferent`);
      if (!r.ok) throw new Error(r.status);
      slides = (await r.json()).verses.map((v) => `${v.verse} ${v.text.replace(/\s+/g, " ").trim()}`);
    }
    $("novo").click(); // sai da edição de um louvor antes de preencher
    $("titulo").value = `${PT[i]} ${m[2]}${versos ? ":" + versos : ""} (${sigla})${direitos ? " " + direitos.replace(/\s+/g, " ").trim() : ""}`;
    $("letra").value = slides.join("\n\n");
  } catch {
    alert("Não foi possível buscar. Confira a referência e a internet.");
  } finally { $("buscarRef").disabled = false; }
}

function capitulo(n) {
  const m = $("ref").value.trim().match(/^(.+?)\s*(\d+)(?:\s*[:.].*)?$/);
  if (!m || +m[2] + n < 1) return;
  $("ref").value = `${m[1]} ${+m[2] + n}`;
  buscar();
}

$("livros").replaceChildren(...PT.map((l) => new Option(l)));
$("buscarRef").onclick = buscar;
$("ref").onkeydown = (e) => e.key === "Enter" && buscar();
$("capAnt").onclick = () => capitulo(-1);
$("capSeg").onclick = () => capitulo(1);
$("versao").onchange = () => $("ref").value.trim() && buscar();

onAuthStateChanged(auth, async (u) => {
  if (!u) return;
  try {
    const { versoes } = await servidor({});
    for (const v of versoes) { siglas[v.id] = v.sigla; $("versao").add(new Option(`${v.sigla}: ${v.nome}`, v.id)); }
  } catch (e) { console.warn("Versões do API.Bible indisponíveis:", e.message); }
});
