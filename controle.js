import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  doc,
  getDoc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  collection,
  addDoc,
  query,
  orderBy,
  limit,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { aplicarFundoPronto, pararAnimacaoFundo } from "./fundos-animados.js";

const $ = (id) => document.getElementById(id);
const ref = doc(db, "telao", "estado");
const hist = collection(db, "telaoHistorico");
let atual = { v: 0, slides: [], idx: 0 };
let uid;
let fila = Promise.resolve();

const botao = (texto, onclick) =>
  Object.assign(document.createElement("button"), {
    className: "item",
    textContent: texto,
    onclick,
  });

// Avisos sem travar a tela durante o culto.
let tToast;
window.alert = (m) => { $("toast").textContent = m; $("toast").hidden = false; clearTimeout(tToast); tToast = setTimeout(() => ($("toast").hidden = true), 3500); };

const nome = (s) => s?.texto || (s?.imagem ? "Imagem" : "");

function desenharPrevia(slide, oculto) {
  const box = $("previa");
  const fundo = $("previa-fundo");
  const palco = $("previa-palco");
  const texto = $("previa-texto");
  const img = $("previa-img");
  const rodape = $("previa-rodape");

  box.classList.toggle("oculto", !!oculto);
  box.style.color = atual.cor || "#ffffff";
  palco.style.textAlign = atual.alinhar || "center";
  palco.style.justifyContent = "center";

  texto.replaceChildren();
  const span = document.createElement("span");
  span.textContent = slide?.texto || "";
  span.style.background = (slide?.texto && atual.caixa) || "transparent";
  texto.append(span);

  img.hidden = !slide?.imagem;
  if (slide?.imagem) img.src = slide.imagem;
  else img.removeAttribute("src");

  const [refTitulo, direitos] = (slide && !atual.semRef ? atual.titulo || "" : "").split(" | ");
  rodape.textContent = [refTitulo, direitos].filter(Boolean).join(" · ");

  let px = box.clientHeight * 0.11 * (atual.escala || 1);
  texto.style.fontSize = px + "px";
  while (palco.scrollHeight > palco.clientHeight && px > 6) texto.style.fontSize = --px + "px";

  const f = oculto ? "" : atual.fundo || "";
  const chave = f + !!atual.desfoque;
  if (box.dataset.fundo !== chave) {
    box.dataset.fundo = chave;
    pararAnimacaoFundo(fundo);
    fundo.className = "";
    fundo.style.backgroundImage = "";
    fundo.replaceChildren();

    if (f.startsWith("p:")) {
      aplicarFundoPronto(fundo, f.slice(2));
    } else if (/^https:\/\/.+\.(mp4|webm)(\?|$)/i.test(f)) {
      const video = Object.assign(document.createElement("video"), {
        src: f,
        autoplay: true,
        muted: true,
        loop: true,
        playsInline: true,
      });
      fundo.append(video);
    } else if (f.startsWith("https://")) {
      fundo.className = atual.desfoque ? "foto desfoque" : "foto";
      fundo.style.backgroundImage = `linear-gradient(#0008,#0008), url(${JSON.stringify(f)})`;
    }
  }
}

function desenhar() {
  const { slides = [], idx = 0, oculto, titulo } = atual;
  $("agora").textContent = slides.length
    ? `${idx + 1}/${slides.length} · ${titulo?.split(" | ")[0] || "Sem título"}${oculto ? " (tela preta)" : ""}`
    : "Nada em exibição";

  $("slides").replaceChildren(
    ...slides.map((s, i) => {
      const b = botao(nome(s), () => mudar({ idx: i, oculto: false }));
      b.setAttribute("aria-current", i === idx);
      return b;
    })
  );

  const s = oculto ? null : slides[idx];
  desenharPrevia(s, oculto);
  $("prox").textContent = slides[idx + 1] ? "A seguir: " + nome(slides[idx + 1]) : "";
  const ativo = $("slides").children[idx];
  if (ativo) $("slides").scrollLeft = ativo.offsetLeft - $("slides").offsetLeft - 40;
  document.dispatchEvent(new CustomEvent("telao", { detail: atual }));
  $("preto").setAttribute("aria-pressed", !!oculto);
  $("preto").textContent = oculto ? "Retomar" : "Tela preta";
  $("prox").textContent = slides[idx + 1] ? "A seguir: " + nome(slides[idx + 1]) : "";
}

export function mudar(dados) {
  return (fila = fila.then(() => gravar(typeof dados === "function" ? dados() : dados)));
}

async function gravar(dados) {
  if (!dados) return false;
  try {
    const novo = await runTransaction(db, async (t) => {
      const snap = await t.get(ref);
      const d = snap.exists() ? snap.data() : { v: 0 };
      const vAtual = typeof d.v === "number" ? d.v : 0;
      if (typeof atual.v === "number" && atual.v > 0 && vAtual !== atual.v) {
        throw new Error("conflito");
      }
      const n = { ...d, ...dados, v: vAtual + 1, por: uid, em: serverTimestamp() };
      t.set(ref, n);
      return n;
    });
    atual = novo;
    desenhar();
    if (dados.slides) {
      addDoc(hist, {
        titulo: dados.titulo || "",
        slides: dados.slides,
        em: serverTimestamp(),
      }).catch((err) => console.warn("Histórico não gravado:", err));
    }
    return true;
  } catch (e) {
    console.error("Erro ao gravar no telão:", e);
    alert(
      e.message === "conflito"
        ? "Outro operador acabou de mudar o telão. Confira e tente de novo."
        : "Não foi possível enviar. Verifique a conexão e sua permissão."
    );
    return false;
  }
}

const passo = (n) =>
  mudar(() => {
    const i = (atual.idx || 0) + n;
    return i >= 0 && i < (atual.slides?.length || 0) ? { idx: i, oculto: false } : null;
  });

$("expandir").onclick = () => {
  const aberto = $("topo").classList.toggle("aberto");
  $("slides").hidden = !aberto;
  $("expandir").setAttribute("aria-expanded", aberto);
  desenhar();
};
new ResizeObserver(() => desenhar()).observe($("previa"));

$("ant").onclick = () => passo(-1);
$("seg").onclick = () => passo(1);
$("preto").onclick = () => mudar({ oculto: !atual.oculto });

addEventListener("keydown", (e) => {
  if (e.target.matches("input,textarea,select")) return;
  if (e.key === "ArrowRight") passo(1);
  if (e.key === "ArrowLeft") passo(-1);
});

export function montar() {
  const titulo = $("titulo").value.trim();
  const url = $("imagem").value.trim();
  if (url && !url.startsWith("https://")) {
    alert("O link da imagem precisa começar com https://");
    return null;
  }
  const slides = $("letra").value
    .split(/\n\s*\n/)
    .map((t) => t.trim())
    .filter(Boolean)
    .map((texto) => ({ texto }));
  if (url) slides.unshift({ imagem: url });
  if (!slides.length) {
    alert("Escreva um texto ou informe uma imagem.");
    return null;
  }
  return { titulo, slides };
}

$("enviar").onclick = async () => {
  const item = montar();
  if (!item) return;
  const { titulo, slides } = item;
  await mudar({ titulo, slides, idx: 0, oculto: false });
};

let inscritoTelao = false;
let inscritoHist = false;

function iniciarListeners() {
  if (!inscritoTelao) {
    inscritoTelao = true;
    $("status").textContent = "A ligar ao telão…";
    onSnapshot(
      ref,
      { includeMetadataChanges: true },
      (snap) => {
        atual = snap.exists() ? snap.data() : { v: 0, slides: [], idx: 0 };
        $("status").textContent = snap.metadata.fromCache ? "Sem conexão" : "Conectado";
        $("status").toggleAttribute("data-off", snap.metadata.fromCache);
        desenhar();
      },
      (err) => {
        console.error("Erro no listener do telão:", err);
        $("status").textContent = "Sem permissão ou erro de ligação ao telão.";
      }
    );
  }

  if (!inscritoHist) {
    inscritoHist = true;
    onSnapshot(
      query(hist, orderBy("em", "desc"), limit(20)),
      (snap) => {
        $("hist").replaceChildren(
          ...snap.docs.map((d) => {
            const { titulo, slides } = d.data();
            return botao(titulo || nome(slides?.[0]), () =>
              mudar({ titulo, slides, idx: 0, oculto: false })
            );
          })
        );
      },
      (err) => console.warn("Listener do histórico bloqueado:", err)
    );
  }
}

onAuthStateChanged(auth, async (u) => {
  if (!u) return location.replace("index.html");
  uid = u.uid;
  $("status").textContent = "A verificar permissão…";
  try {
    const userSnap = await getDoc(doc(db, "usuarios", uid));
    const p = userSnap.data();
    if (!p || p.bloqueado || p.papel === "visitante") {
      return location.replace("inicio.html");
    }
    iniciarListeners();
  } catch (err) {
    console.error("Falha ao verificar utilizador:", err);
    $("status").textContent = "Erro ao verificar permissão de acesso.";
  }
});
