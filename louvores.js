import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { collection, doc, addDoc, updateDoc, deleteDoc, onSnapshot, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { mudar, lerVideo } from "./controle.js";
import { somar } from "./playlists.js";
import { confirmarExclusao } from "./confirm.js";

const $ = (id) => document.getElementById(id);
const col = collection(db, "louvores");
const limpar = (s) => (s || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
const chave = (l) => limpar(l.titulo) + "|" + limpar(l.artista);
const el = (tag, props, ...filhos) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos); return e; };
let lista = [], editando = null, aberto = null, filtro = "todos";
const CAMPOS = { titulo: "lNome", artista: "lArtista", categoria: "lCategoria", tom: "lTom", video: "lVideo", letra: "lLetra" };
const CATEGORIAS = ["Adoração", "Louvor", "Hino", "Infantil", "Jovens", "Natal", "Páscoa"];

// ---------- letra → slides ----------
// Cada parágrafo vira um slide; parágrafo longo é dividido de 4 em 4 linhas.
function slidesDe(letra) {
  return (letra || "").replace(/\r/g, "").split(/\n\s*\n/).flatMap((bloco) => {
    const l = bloco.split("\n").map((x) => x.trim()).filter((x) => x && !/^(\[.*\]|refr[aã]o:?)$/i.test(x));
    const partes = [], n = l.length > 6 ? 4 : 6;
    while (l.length) partes.push(l.splice(0, n).join("\n"));
    return partes;
  });
}
const slidesObj = (l) => slidesDe(l.letra).map((texto) => ({ texto }));

// Tira linhas só de acordes (cifra), espaços sobrando e excesso de linhas em branco.
const ACORDE = /^[A-G][#b]?(?:m|maj|min|dim|aug|sus|add|M)?\d*(?:\([^)]*\))?(?:\/[A-G][#b]?)?$/;
const ehCifra = (linha) => {
  const t = linha.trim().split(/\s+/).filter(Boolean);
  return t.length > 0 && t.every((x) => ACORDE.test(x) || /^[|%x–-]+$/.test(x)) && (t.length > 1 || /[#/\d]|m$|maj|sus|dim|aug/.test(t[0]));
};
const arrumar = (letra) => (letra || "").replace(/\r/g, "").split("\n").map((l) => l.replace(/\s+$/, "")).filter((l) => !ehCifra(l)).join("\n").replace(/\n{3,}/g, "\n\n").trim();

// ---------- lista ----------
const usadoEm = (l) => l.usadoEm?.toMillis?.() || 0;
const sub = (l) => [l.artista, l.categoria, l.tom && `tom ${l.tom}`].filter(Boolean).join(" · ");
const tela = (nome) => ["lista", "ver", "editar", "importar"].forEach((t) => ($("l-" + t).hidden = t !== nome));
const marcarUso = (l) => l.id && updateDoc(doc(col, l.id), { usadoEm: serverTimestamp() }).catch(() => {});
const projetar = (l, idx = 0) => { marcarUso(l); return mudar({ titulo: l.titulo, slides: slidesObj(l), idx, oculto: false }); };
const falhou = () => alert("Não foi possível salvar. Verifique a conexão e sua permissão.");

function filtros() {
  const cats = [...new Set(lista.map((l) => l.categoria).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const fs = [["todos", "Todos"], ["fav", "★ Favoritos"], ["recentes", "Recentes"], ...cats.map((c) => ["cat:" + c, c])];
  if (!fs.some(([k]) => k === filtro)) filtro = "todos";
  $("filtros").replaceChildren(...fs.map(([k, nome]) => el("button", { className: "chip-btn", textContent: nome, onclick: () => { filtro = k; filtros(); desenhar(); } , ariaPressed: String(k === filtro) })));
  $("catLista").replaceChildren(...[...new Set([...CATEGORIAS, ...cats])].map((c) => el("option", { value: c })));
}

function desenhar() {
  const q = limpar($("busca").value);
  let achados = lista.filter((l) => (!q || limpar(`${l.titulo} ${l.artista} ${l.categoria} ${l.letra}`).includes(q))
    && (filtro === "todos" || (filtro === "fav" ? l.favorito : filtro === "recentes" ? usadoEm(l) : l.categoria === filtro.slice(4))));
  achados = filtro === "recentes" ? achados.sort((a, b) => usadoEm(b) - usadoEm(a)).slice(0, 25) : achados.sort((a, b) => a.titulo.localeCompare(b.titulo, "pt-BR"));
  $("contaLista").textContent = lista.length ? `${achados.length} de ${lista.length} louvores` : "";
  if (!achados.length) return $("louvores").replaceChildren(el("p", { className: "vazio", textContent: lista.length ? "Nada encontrado." : "Nenhum louvor ainda. Toque em + Novo ou importe uma lista." }));
  let ult = "";
  $("louvores").replaceChildren(...achados.flatMap((l) => {
    const ini = limpar(l.titulo)[0]?.toUpperCase() || "#", cab = filtro !== "recentes" && ini !== ult ? [el("div", { className: "letra", textContent: (ult = ini) })] : [];
    const linha = el("div", { className: "linha" });
    linha.append(
      el("button", { className: "item", onclick: () => ver(l) }, `${l.favorito ? "★ " : ""}${l.titulo}`, ...(sub(l) ? [el("br"), el("small", { textContent: sub(l) })] : [])),
      el("button", { className: "vai", textContent: "▶", ariaLabel: `Projetar ${l.titulo}`, onclick: () => projetar(l) }));
    return [...cab, linha];
  }));
}

// ---------- ver ----------
let vivo = {};
const marcarAoVivo = () => [...$("vSlides").children].forEach((b, i) => b.setAttribute("aria-current", !!aberto && vivo.titulo === aberto.titulo && vivo.idx === i && !vivo.oculto));
document.addEventListener("telao", (e) => { vivo = e.detail; marcarAoVivo(); });

function ver(l) {
  aberto = l;
  $("tocarVideo").hidden = !lerVideo(l.video);
  $("vNome").textContent = l.titulo; $("vMeta").textContent = sub(l); $("vMeta").hidden = !sub(l);
  $("favorito").textContent = l.favorito ? "★ Favorito" : "☆ Favoritar";
  $("vSlides").replaceChildren(...slidesObj(l).map((s, idx) => el("button", { className: "item", textContent: s.texto, onclick: () => projetar(l, idx) })));
  marcarAoVivo(); tela("ver");
}

// ---------- editar ----------
function editar(l) {
  editando = l?.id || null;
  for (const [campo, id] of Object.entries(CAMPOS)) $(id).value = l?.[campo] || "";
  $("excluir").hidden = !editando; contar(); tela("editar");
}
function contar() {
  const s = slidesDe($("lLetra").value);
  $("conta").textContent = s.length ? `Vai virar ${s.length} slide${s.length > 1 ? "s" : ""}. Linha em branco separa cada um.` : "Linha em branco separa cada slide.";
  $("prevSlides").replaceChildren(...s.map((t, i) => el("div", { className: "prev" }, el("b", { textContent: i + 1 }), el("span", { textContent: t }))));
}
$("lLetra").oninput = contar;
$("arrumar").onclick = () => { $("lLetra").value = arrumar($("lLetra").value); contar(); alert("Letra arrumada: cifras e espaços sobrando removidos."); };
$("salvar").onclick = async () => {
  const l = Object.fromEntries(Object.entries(CAMPOS).map(([c, id]) => [c, $(id).value.trim()]));
  if (!l.titulo || !l.letra) return alert("Preencha o nome e a letra.");
  if (l.video && !lerVideo(l.video)) return alert("Link de vídeo não reconhecido. Use YouTube ou .mp4 direto.");
  if (lista.some((x) => x.id !== editando && chave(x) === chave(l))) return alert("Esse louvor já está cadastrado.");
  try {
    const id = editando || (await addDoc(col, { ...l, criadoEm: serverTimestamp() })).id;
    if (editando) await updateDoc(doc(col, id), l);
    ver({ ...aberto, favorito: editando ? aberto?.favorito : false, ...l, id });
  } catch { falhou(); }
};
$("excluir").onclick = async () => {
  if (!(await confirmarExclusao(`Excluir "${$("lNome").value}"?`))) return;
  try { await deleteDoc(doc(col, editando)); tela("lista"); } catch { falhou(); }
};
$("novoLouvor").onclick = () => editar(null);
$("editar").onclick = () => editar(aberto);
$("cancelar").onclick = () => (aberto && editando ? ver(aberto) : tela("lista"));
$("fechar").onclick = () => tela("lista");
$("favorito").onclick = () => { updateDoc(doc(col, aberto.id), { favorito: !aberto.favorito }).catch(falhou); ver({ ...aberto, favorito: !aberto.favorito }); };
$("somarLouvor").onclick = () => somar({ titulo: aberto.titulo, slides: slidesObj(aberto) });
$("tocarVideo").onclick = () => mudar({ titulo: aberto.titulo, slides: [{ video: lerVideo(aberto.video) }], idx: 0, oculto: false });
$("projetar").onclick = () => projetar(aberto);
$("procurar").onclick = () => window.open("https://www.google.com/search?q=" + encodeURIComponent(`letra ${$("lNome").value} ${$("lArtista").value}`), "_blank");
$("novo").onclick = () => ["titulo", "letra", "imagem", "categoria", "video"].forEach((id) => ($(id).value = ""));

// ---------- importar ----------
function lerCSV(t) {
  const sep = t.split("\n")[0].includes(";") ? ";" : ",", linhas = [[""]];
  let aspas = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i], l = linhas.at(-1);
    if (c === '"') { if (aspas && t[i + 1] === '"') { l[l.length - 1] += '"'; i++; } else aspas = !aspas; }
    else if (!aspas && c === sep) l.push("");
    else if (!aspas && c === "\n") linhas.push([""]);
    else l[l.length - 1] += c;
  }
  const cab = linhas.shift().map(limpar), pega = (l, ...nomes) => (l[cab.findIndex((c) => nomes.includes(c))] || "").trim();
  return linhas.map((l) => ({ titulo: pega(l, "titulo", "nome", "musica", "louvor"), artista: pega(l, "artista", "cantor", "banda"), categoria: pega(l, "categoria", "tipo"), tom: pega(l, "tom"), video: pega(l, "video", "clipe"), letra: pega(l, "letra") }));
}
// Bloco de texto: 1ª linha é o título; "Artista:", "Tom:", "Categoria:" viram campos; cifras somem.
function lerBloco(bloco) {
  const linhas = bloco.replace(/\r/g, "").split("\n"), s = { titulo: "", artista: "", categoria: "", tom: "", video: "", letra: "" };
  while (linhas.length && !linhas[0].trim()) linhas.shift();
  s.titulo = (linhas.shift() || "").replace(/^#+\s*/, "").trim();
  let corpo = [], meta = true;
  for (const l of linhas) {
    const m = meta && l.match(/^\s*(artista|cantor|autor|banda|tom|categoria|tipo|video|clipe)\s*[:=]\s*(.+)$/i);
    if (m) { const k = limpar(m[1]); s[{ cantor: "artista", autor: "artista", banda: "artista", tipo: "categoria", clipe: "video" }[k] || k] = m[2].trim(); }
    else { if (l.trim()) meta = false; corpo.push(l); }
  }
  if (!s.artista && /\s[-–]\s/.test(s.titulo)) { const [a, ...r] = s.titulo.split(/\s[-–]\s/); if (r.length === 1 && r[0].length < 40) { s.titulo = a.trim(); s.artista = r[0].trim(); } }
  s.letra = arrumar(corpo.join("\n"));
  return s;
}
const lerTXT = (t) => t.split(/^\s*(?:-{3,}|={3,}|\*{3,}|#{3,})\s*$/m).filter((b) => b.trim()).map(lerBloco);

let previa = [];
async function lerEntradas() {
  const textos = [];
  for (const f of $("arquivo").files) { const t = (await f.text()).replace(/^\uFEFF/, "").replace(/\r/g, ""); textos.push(/\.csv$/i.test(f.name) ? lerCSV(t) : lerTXT(t)); }
  if ($("impTexto").value.trim()) textos.push(lerTXT($("impTexto").value));
  const cat = $("impCat").value.trim(), vistos = new Set();
  previa = textos.flat().filter((l) => l.titulo && l.letra).map((l) => {
    const existe = lista.find((x) => chave(x) === chave(l)), dup = vistos.has(chave(l));
    vistos.add(chave(l));
    return { ...l, categoria: l.categoria || cat, existe, ignorar: dup, marcado: !existe && !dup };
  });
}
function mostrarPrevia() {
  $("impLista").replaceChildren(...previa.map((l) => {
    const ck = el("input", { type: "checkbox", checked: l.marcado, disabled: l.ignorar, onchange: () => { l.marcado = ck.checked; resumo(); } });
    return el("label", { className: "imp" }, ck, el("span", {}, el("b", { textContent: l.titulo }), el("small", { textContent: [l.artista, `${slidesDe(l.letra).length} slide${slidesDe(l.letra).length === 1 ? "" : "s"}`, l.existe ? "já existe" : l.ignorar ? "repetido no arquivo" : ""].filter(Boolean).join(" · ") })));
  }));
  if (!previa.length) $("impLista").replaceChildren(el("p", { className: "vazio", textContent: "Não encontrei louvores. Confira se há título na primeira linha e separe com ---." }));
  $("impAtualizarBox").hidden = !previa.some((l) => l.existe);
  resumo();
}
const resumo = () => {
  const n = previa.filter((l) => l.marcado || (l.existe && !l.ignorar && $("impAtualizar").checked)).length;
  $("impConfirmar").hidden = !previa.length; $("impConfirmar").disabled = !n; $("impConfirmar").textContent = n ? `Importar ${n} louvor${n > 1 ? "es" : ""}` : "Nada marcado";
};
$("impAtualizar").onchange = resumo;
$("impLer").onclick = async () => { await lerEntradas(); mostrarPrevia(); };
$("arquivo").onchange = async () => { await lerEntradas(); mostrarPrevia(); };
$("impConfirmar").onclick = async () => {
  const novos = previa.filter((l) => l.marcado), atual = $("impAtualizar").checked ? previa.filter((l) => l.existe && !l.ignorar) : [];
  const dados = ({ titulo, artista, categoria, tom, video, letra }) => ({ titulo, artista, categoria, tom, video, letra });
  try {
    await Promise.all([...novos.map((l) => addDoc(col, { ...dados(l), criadoEm: serverTimestamp() })), ...atual.map((l) => updateDoc(doc(col, l.existe.id), dados(l)))]);
    alert(`Pronto: ${novos.length} novo${novos.length === 1 ? "" : "s"}${atual.length ? ` e ${atual.length} atualizado${atual.length === 1 ? "" : "s"}` : ""}.`);
    previa = []; $("impLista").replaceChildren(); $("impTexto").value = ""; $("arquivo").value = ""; resumo(); tela("lista");
  } catch { falhou(); }
};
$("abrirImportar").onclick = () => { previa = []; mostrarPrevia(); $("impConfirmar").hidden = true; tela("importar"); };
$("fecharImp").onclick = () => tela("lista");
$("exportar").onclick = () => {
  const q = (v) => `"${(v || "").replace(/"/g, '""')}"`;
  const csv = ["titulo,artista,categoria,tom,video,letra", ...lista.map((l) => [l.titulo, l.artista, l.categoria, l.tom, l.video, l.letra].map(q).join(","))].join("\r\n");
  const a = el("a", { href: URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv" })), download: "louvores.csv" });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};

$("busca").oninput = desenhar;
onAuthStateChanged(auth, (u) => {
  if (!u) return;
  onSnapshot(col, (snap) => {
    lista = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
    if (aberto) aberto = lista.find((x) => x.id === aberto.id) || aberto;
    filtros(); desenhar();
  }, () => ($("louvores").textContent = "Sem permissão. Publique as regras do Firestore."));
});
