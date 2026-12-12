import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { collection, doc, addDoc, updateDoc, deleteDoc, onSnapshot, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { mudar, lerVideo } from "./controle.js";
import { somar } from "./playlists.js";

const $ = (id) => document.getElementById(id);
const col = collection(db, "louvores");
const limpar = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
const chave = (l) => limpar(l.titulo) + "|" + limpar(l.artista || "");
let lista = [], editando = null, aberto = null;

const el = (tag, props) => Object.assign(document.createElement(tag), props);
const CAMPOS = { titulo: "lNome", artista: "lArtista", video: "lVideo", letra: "lLetra" };

// Cada parágrafo vira um slide; parágrafo longo é dividido de 4 em 4 linhas.
function slidesDe(letra) {
  return letra.replace(/\r/g, "").split(/\n\s*\n/).flatMap((bloco) => {
    const l = bloco.split("\n").map((x) => x.trim()).filter((x) => x && !/^(\[.*\]|refr[aã]o:?)$/i.test(x));
    const partes = [];
    const n = l.length > 6 ? 4 : 6;
    while (l.length) partes.push(l.splice(0, n).join("\n"));
    return partes;
  });
}

let vivo = {};
const marcarAoVivo = () => [...$("vSlides").children].forEach((b, i) => b.setAttribute("aria-current", !!aberto && vivo.titulo === aberto.titulo && vivo.idx === i && !vivo.oculto));
document.addEventListener("telao", (e) => { vivo = e.detail; marcarAoVivo(); });
const tela = (nome) => ["lista", "ver", "editar"].forEach((t) => ($("l-" + t).hidden = t !== nome));
const nomeDe = (l) => l.titulo + (l.artista ? ` · ${l.artista}` : "");

function desenhar() {
  const q = limpar($("busca").value);
  const achados = lista.filter((l) => limpar(`${l.titulo} ${l.artista || ""} ${l.letra}`).includes(q))
    .sort((a, b) => !!b.favorito - !!a.favorito || a.titulo.localeCompare(b.titulo, "pt-BR"));
  $("louvores").replaceChildren(...achados.map((l) => {
    const linha = el("div", { className: "linha" });
    linha.append(
      el("button", { className: "item", textContent: `${l.favorito ? "★ " : ""}${l.titulo}${l.artista ? "\n" + l.artista : ""}`, onclick: () => ver(l) }),
      el("button", { className: "vai", textContent: "▶", ariaLabel: `Projetar ${l.titulo}`, onclick: () => mudar({ titulo: l.titulo, slides: slidesDe(l.letra).map((texto) => ({ texto })), idx: 0, oculto: false }) }),
    );
    return linha;
  }));
  if (!achados.length) $("louvores").textContent = "Nenhum louvor. Toque em Novo louvor.";
}

function ver(l) {
  aberto = l;
  $("tocarVideo").hidden = !lerVideo(l.video);
  $("vNome").textContent = nomeDe(l);
  $("favorito").textContent = l.favorito ? "★ Favorito" : "☆ Favoritar";
  const slides = slidesDe(l.letra).map((texto) => ({ texto }));
  marcarAoVivo();
  $("vSlides").replaceChildren(...slides.map((s, idx) => el("button", { className: "item", textContent: s.texto, onclick: () => mudar({ titulo: l.titulo, slides, idx, oculto: false }) })));
  marcarAoVivo();
  tela("ver");
}

function editar(l) {
  editando = l?.id || null;
  for (const [campo, id] of Object.entries(CAMPOS)) $(id).value = l?.[campo] || "";
  $("excluir").hidden = !editando;
  contar();
  tela("editar");
}
const contar = () => ($("conta").textContent = `Vai virar ${slidesDe($("lLetra").value).length} slide(s). Linha em branco separa.`);
$("lLetra").oninput = contar;

const falhou = () => alert("Não foi possível salvar. Verifique a conexão e sua permissão.");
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
  if (!confirm("Excluir este louvor?")) return;
  try { await deleteDoc(doc(col, editando)); tela("lista"); } catch { falhou(); }
};
$("novoLouvor").onclick = () => editar(null);
$("editar").onclick = () => editar(aberto);
$("cancelar").onclick = $("fechar").onclick = () => tela("lista");
$("favorito").onclick = () => {
  updateDoc(doc(col, aberto.id), { favorito: !aberto.favorito }).catch(falhou);
  ver({ ...aberto, favorito: !aberto.favorito });
};
$("somarLouvor").onclick = () => somar({ titulo: aberto.titulo, slides: slidesDe(aberto.letra).map((texto) => ({ texto })) });
$("tocarVideo").onclick = () => mudar({ titulo: aberto.titulo, slides: [{ video: lerVideo(aberto.video) }], idx: 0, oculto: false });
$("projetar").onclick = () => mudar({ titulo: aberto.titulo, slides: slidesDe(aberto.letra).map((texto) => ({ texto })), idx: 0, oculto: false });
$("procurar").onclick = () => window.open("https://www.google.com/search?q=" + encodeURIComponent(`letra ${$("lNome").value} ${$("lArtista").value}`), "_blank");

// Limpa o formulário dos avisos.
$("novo").onclick = () => ["titulo", "letra", "imagem", "categoria", "video"].forEach((id) => ($(id).value = ""));

// CSV com cabeçalho; aceita vírgula ou ponto e vírgula e letra com várias linhas entre aspas.
function lerCSV(t) {
  const sep = t.split("\n")[0].includes(";") ? ";" : ",";
  const linhas = [[""]];
  let aspas = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i], l = linhas.at(-1);
    if (c === '"') {
      if (aspas && t[i + 1] === '"') { l[l.length - 1] += '"'; i++; } else aspas = !aspas;
    } else if (!aspas && c === sep) l.push("");
    else if (!aspas && c === "\n") linhas.push([""]);
    else l[l.length - 1] += c;
  }
  const cab = linhas.shift().map(limpar);
  return linhas.map((l) => Object.fromEntries(["titulo", "artista", "compositor", "categoria", "letra"].map((c) => [c, (l[cab.indexOf(c)] || "").trim()])));
}
const lerTXT = (t) => t.split(/^\s*---\s*$/m).map((bloco) => {
  const [titulo, ...resto] = bloco.trim().split("\n");
  return { titulo: titulo.trim(), artista: "", compositor: "", categoria: "", letra: resto.join("\n").trim() };
});

// TXT: primeira linha é o título; uma linha com --- separa os louvores.
$("arquivo").onchange = async (e) => {
  const arquivo = e.target.files[0];
  if (!arquivo) return;
  const vistos = new Set(lista.map(chave));
  const texto = (await arquivo.text()).replace(/^\uFEFF/, "").replace(/\r/g, "");
  const novos = (/\.csv$/i.test(arquivo.name) ? lerCSV(texto) : lerTXT(texto))
    .filter((l) => l.titulo && l.letra && !vistos.has(chave(l)) && vistos.add(chave(l)));
  e.target.value = "";
  if (!novos.length) return alert("Nenhum louvor novo no arquivo.");
  if (!confirm(`Importar ${novos.length} louvor(es)?\n\n${novos.map((l) => l.titulo).join("\n")}`)) return;
  try { await Promise.all(novos.map((l) => addDoc(col, { ...l, criadoEm: serverTimestamp() }))); } catch { falhou(); }
};

$("busca").oninput = desenhar;
onAuthStateChanged(auth, (u) => {
  if (!u) return;
  onSnapshot(col, (snap) => {
    lista = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
    desenhar();
  }, () => ($("louvores").textContent = "Sem permissão. Publique as regras do Firestore."));
});
