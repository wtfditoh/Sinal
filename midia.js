import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { collection, doc, addDoc, deleteDoc, onSnapshot, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { uploadImagemSinal } from "./imgbb-upload.js";
import { mudar } from "./controle.js";

const $ = (id) => document.getElementById(id);
const col = collection(db, "telaoMidia");
const el = (tag, props) => Object.assign(document.createElement(tag), props);
let lista = [];

function usar(m) {
  $("novo").click(); // sai da edição de um louvor
  $("titulo").value = m.nome;
  $("letra").value = m.texto || "";
  $("imagem").value = m.url || "";
  $("form-aviso").open = true;
  $("titulo").scrollIntoView({ behavior: "smooth", block: "center" });
}

function desenhar() {
  $("midias").replaceChildren(...lista.map((m) => {
    const linha = el("div", { className: "linha" });
    linha.append(
      el("button", { className: "item", textContent: `${m.nome}${m.categoria ? `\n${m.categoria}` : ""}`, onclick: () => usar(m) }),
      el("button", { className: "vai", textContent: "▶", ariaLabel: "Projetar", onclick: () => mudar({ titulo: m.nome, slides: [...(m.url ? [{ imagem: m.url }] : []), ...(m.texto || "").split(/\n\s*\n/).filter(Boolean).map((texto) => ({ texto }))], idx: 0, oculto: false }) }),
      ...(m.url ? [el("button", { textContent: "Fundo", onclick: () => mudar({ fundo: m.url, desfoque: false, cor: "#ffffff" }) })] : []),
      el("button", { textContent: "✕", ariaLabel: "Excluir", onclick: () => confirm(`Excluir "${m.nome}"?`) && deleteDoc(doc(col, m.id)).catch(() => alert("Não foi possível excluir.")) }),
    );
    return linha;
  }));
}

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
  const nome = $("titulo").value.trim(), texto = $("letra").value.trim(), url = $("imagem").value.trim();
  if (!nome || (!texto && !url.startsWith("https://"))) return alert("Preencha o título e um texto ou imagem.");
  try {
    await addDoc(col, { nome, texto, url, categoria: $("categoria").value.trim(), criadoEm: serverTimestamp() });
    $("envio").textContent = "Salvo na biblioteca.";
  } catch { alert("Não foi possível salvar."); }
};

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
    $("escala").value = s.data()?.escala || 1;
    $("transicao").value = s.data()?.transicao || "";
    $("alinhar").value = s.data()?.alinhar || "center";
  });
});
