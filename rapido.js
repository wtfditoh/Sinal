// Ações rápidas da aba Mídia: imagem, vídeo, texto e ajuste de culto, tudo em poucos toques.
import { db } from "./firebase-config.js";
import { collection, doc, addDoc, setDoc, onSnapshot, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { uploadImagemSinal } from "./imgbb-upload.js";
import { mudar, lerVideo } from "./controle.js";
import { somar } from "./playlists.js";
import { normalizar, DIAS, PRESETS } from "./publica.js";

const $ = (id) => document.getElementById(id);
const el = (tag, props, ...filhos) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos); return e; };
const biblioteca = collection(db, "telaoMidia");
const guardados = new Set();
onSnapshot(biblioteca, (s) => { guardados.clear(); s.docs.forEach((d) => guardados.add(d.data().video || d.data().url)); }, () => {});

// Abre um painel por vez; tocar de novo fecha.
const PAINEIS = ["q-video", "q-texto", "q-culto", "q-pregacao"];
document.querySelectorAll("[data-q]").forEach((b) => (b.onclick = () => {
  const alvo = $("q-" + b.dataset.q), abrir = alvo.hidden;
  PAINEIS.forEach((p) => ($(p).hidden = true));
  document.querySelectorAll("[data-q]").forEach((x) => x.setAttribute("aria-pressed", false));
  alvo.hidden = !abrir; b.setAttribute("aria-pressed", abrir);
  if (abrir) { alvo.scrollIntoView({ behavior: "smooth", block: "nearest" }); alvo.querySelector("input,textarea")?.focus(); }
}));
const fechar = () => { PAINEIS.forEach((p) => ($(p).hidden = true)); document.querySelectorAll("[data-q]").forEach((x) => x.setAttribute("aria-pressed", false)); };
const guardar = (dados) => addDoc(biblioteca, { texto: "", url: "", video: "", categoria: "", ...dados, criadoEm: serverTimestamp() }).catch(() => {});

// Imagem: escolheu no celular, já vai pro telão (e fica guardada nos Salvos).
$("q-imagem").onchange = async (e) => {
  const arq = e.target.files[0];
  if (!arq) return;
  alert("Enviando imagem…");
  try {
    const url = (await uploadImagemSinal(arq)).data.url, nome = arq.name.replace(/\.[^.]+$/, "") || "Imagem";
    await mudar({ titulo: nome, slides: [{ imagem: url }], idx: 0, oculto: false });
    if (!guardados.has(url)) guardar({ nome, url, categoria: "Imagens" });
    alert("No telão! Ela ficou guardada em Salvos.");
  } catch (err) { alert(err.message || "Não foi possível enviar a imagem."); }
  e.target.value = "";
};

$("qvProj").onclick = async () => {
  const video = lerVideo($("qvLink").value);
  if (!video) return alert("Link não reconhecido. Use um link do YouTube ou um .mp4 direto.");
  const nome = $("qvNome").value.trim() || (video.tipo === "yt" ? "Vídeo do YouTube" : "Vídeo");
  await mudar({ titulo: nome, slides: [{ video }], idx: 0, oculto: false });
  const chave = video.tipo === "yt" ? $("qvLink").value.trim() : video.url;
  if (!guardados.has(chave)) guardar({ nome, video: chave, categoria: "Vídeos" });
  $("qvLink").value = $("qvNome").value = ""; fechar();
};

$("qtProj").onclick = async () => {
  const slides = $("qtTexto").value.split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean).map((texto) => ({ texto }));
  if (!slides.length) return alert("Digite o texto.");
  await mudar({ titulo: "Aviso", slides, idx: 0, oculto: false });
  $("qtTexto").value = ""; fechar();
};

// "O culto é outro": ajusta a lista aqui e projeta na hora, sem mexer na página pública.
let linhas = [], mexeu = false;
onSnapshot(doc(db, "configuracoes", "publica"), (s) => { if (!mexeu) { linhas = normalizar(s.data() || {}).cultos.map((c) => ({ ...c })); desenhar(); } }, () => {});
const marcar = () => (mexeu = true);
const OPCOES = [...DIAS.map((d, i) => [d, [i]]), ...PRESETS];
const igual = (x, y) => JSON.stringify([...x].sort((a, b) => a - b)) === JSON.stringify([...y].sort((a, b) => a - b));
function desenhar() {
  $("qcRows").replaceChildren(...linhas.map((c, i) => {
    c.dias ||= [];
    const achou = OPCOES.find(([, ds]) => igual(ds, c.dias));
    const dia = el("select", { ariaLabel: "Dia" }, ...OPCOES.map(([n]) => el("option", { value: n, textContent: n })), ...(achou ? [] : [el("option", { value: "Outros", textContent: "Vários dias", selected: true })]));
    dia.value = achou ? achou[0] : "Outros";
    const hora = el("input", { type: "time", value: c.hora || "", ariaLabel: "Horário" });
    const nome = el("input", { value: c.nome || "", placeholder: "Nome do culto", ariaLabel: "Nome" });
    dia.onchange = () => { const o = OPCOES.find(([n]) => n === dia.value); if (o) c.dias = [...o[1]]; marcar(); }; hora.oninput = () => { c.hora = hora.value; marcar(); }; nome.oninput = () => { c.nome = nome.value; marcar(); };
    return el("div", { className: "rr" }, dia, hora, nome, el("button", { type: "button", className: "x", textContent: "✕", ariaLabel: "Remover", onclick: () => { linhas.splice(i, 1); marcar(); desenhar(); } }));
  }));
}
$("qcAdd").onclick = () => { linhas.push({ dias: [0], hora: "18:00", nome: "", detalhes: "" }); marcar(); desenhar(); $("qcRows").lastElementChild.querySelector("input[placeholder]").focus(); };
const item = () => ({ titulo: "Cultos da semana", slides: [{ painel: "semana", itens: linhas.filter((c) => c.nome.trim()) }] });
$("qcProj").onclick = async () => { if (!item().slides[0].itens.length) return alert("Coloque pelo menos um culto."); await mudar({ ...item(), idx: 0, oculto: false }); alert("No telão!"); };
$("qcSomar").onclick = () => somar(item());
$("qcSalvar").onclick = async () => {
  try { await setDoc(doc(db, "configuracoes", "publica"), { cultos: item().slides[0].itens }, { merge: true }); mexeu = false; alert("Página pública atualizada."); }
  catch { alert("Só administradores podem mudar a página pública."); }
};

$("qpProj").onclick = async () => {
  await mudar({ titulo: "Pregação", slides: [{ painel: "pregacao", tema: $("qpTema").value, pregador: $("qpQuem").value, texto: $("qpTexto").value }], idx: 0, oculto: false });
  fechar();
};
