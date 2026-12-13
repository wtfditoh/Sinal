import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { collection, doc, addDoc, deleteDoc, onSnapshot, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { uploadImagemSinal } from "./imgbb-upload.js";
import { mudar, lerVideo, PAINEIS } from "./controle.js";
import { somar } from "./playlists.js";

const $ = (id) => document.getElementById(id);
const col = collection(db, "telaoMidia");
const el = (tag, props) => Object.assign(document.createElement(tag), props);
let lista = [];

function usar(m) {
  $("novo").click(); // sai da edição de um louvor
  $("titulo").value = m.nome;
  $("letra").value = m.texto || "";
  $("imagem").value = m.url || "";
  $("video").value = m.video || "";
  $("form-aviso").open = true;
  $("titulo").scrollIntoView({ behavior: "smooth", block: "center" });
}

function desenhar() {
  const cats = [...new Set(lista.map((m) => m.categoria).filter(Boolean))].sort(), cat = $("catMidia").value;
  $("catMidia").replaceChildren(new Option("Todos", ""), ...cats.map((c) => new Option(c, c)));
  $("catMidia").value = cats.includes(cat) ? cat : "";
  const q = $("buscaMidia").value.trim().toLowerCase();
  const vistos = lista.filter((m) => (!$("catMidia").value || m.categoria === $("catMidia").value) && (!q || `${m.nome} ${m.categoria} ${m.texto}`.toLowerCase().includes(q)));
  if (!vistos.length) return $("midias").replaceChildren(el("p", { className: "sub", textContent: lista.length ? "Nada encontrado." : "Nada salvo ainda. Imagens e vídeos que você projeta ficam aqui." }));
  $("midias").replaceChildren(...vistos.map((m) => {
    const linha = el("div", { className: "linha" });
    linha.append(
      el("button", { className: "item", textContent: `${m.nome}${m.categoria ? `\n${m.categoria}` : ""}`, onclick: () => usar(m) }),
      el("button", { className: "vai", textContent: "▶", ariaLabel: "Projetar", onclick: () => mudar({ titulo: m.nome, slides: [...(lerVideo(m.video) ? [{ video: lerVideo(m.video) }] : []), ...(m.url ? [{ imagem: m.url }] : []), ...(m.texto || "").split(/\n\s*\n/).filter(Boolean).map((texto) => ({ texto }))], idx: 0, oculto: false }) }),
      ...(m.url ? [el("button", { textContent: "Fundo", onclick: () => mudar({ fundo: m.url, desfoque: false, cor: "#ffffff" }) })] : []),
      el("button", { textContent: "✕", ariaLabel: "Excluir", onclick: () => confirm(`Excluir "${m.nome}"?`) && deleteDoc(doc(col, m.id)).catch(() => alert("Não foi possível excluir.")) }),
    );
    return linha;
  }));
}

$("buscaMidia").oninput = $("catMidia").onchange = desenhar;
$("arquivo-img").onchange = async (e) => {
  const arquivo = e.target.files[0];
  if (!arquivo) return;
  $("envio").textContent = "Enviando imagem…";
  try {
    $("imagem").value = (await uploadImagemSinal(arquivo)).data.url;
    $("envio").textContent = "Imagem enviada. Salve na biblioteca ou mande ao telão.";
  } catch (err) { $("envio").textContent = err.message; }
  e.target.value = "";
};

$("salvarMidia").onclick = async () => {
  const nome = $("titulo").value.trim(), texto = $("letra").value.trim(), url = $("imagem").value.trim(), video = $("video").value.trim();
  if (video && !lerVideo(video)) return alert("Link de vídeo não reconhecido.");
  if (!nome || (!texto && !video && !url.startsWith("https://"))) return alert("Preencha o título e um texto ou imagem.");
  try {
    await addDoc(col, { nome, texto, url, video, categoria: $("categoria").value.trim(), criadoEm: serverTimestamp() });
    $("envio").textContent = "Salvo na biblioteca.";
  } catch { alert("Não foi possível salvar."); }
};

document.querySelectorAll("[data-painel]").forEach((b) => (b.onclick = () => {
  const item = { titulo: PAINEIS[b.dataset.painel], slides: [{ painel: b.dataset.painel }] };
  "somar" in b.dataset ? somar(item) : mudar({ ...item, idx: 0, oculto: false });
}));
$("qrCanto").onchange = (e) => mudar({ qrCanto: e.target.checked });
$("semFundo").onclick = () => mudar({ fundo: "" });
$("escala").onchange = (e) => mudar({ escala: Number(e.target.value) });
$("transicao").onchange = (e) => mudar({ transicao: e.target.value });
$("alinhar").onchange = (e) => mudar({ alinhar: e.target.value });

onAuthStateChanged(auth, (u) => {
  if (!u) return;
  onSnapshot(col, (s) => {
    lista = s.docs.map((d) => ({ ...d.data(), id: d.id })).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
    desenhar();
  });
  onSnapshot(doc(db, "telao", "estado"), (s) => {
    $("qrCanto").checked = !!s.data()?.qrCanto;
    $("escala").value = s.data()?.escala || 1;
    $("transicao").value = s.data()?.transicao || "";
    $("alinhar").value = s.data()?.alinhar || "center";
  });
});
