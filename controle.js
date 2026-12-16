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
  deleteDoc,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { confirmarExclusao } from "./confirm.js";
import { aplicarFundoPronto, pararAnimacaoFundo } from "./fundos-animados.js";
import { aplicarFundoTema, pararFundoTema, corComTema } from "./temas.js";

const $ = (id) => document.getElementById(id);
const REFS = { vivo: doc(db, "telao", "estado"), ensaio: doc(db, "telao", "ensaio") };
let ref = REFS.vivo, ensaio = false, cancelaTelao = null;
const hist = collection(db, "telaoHistorico");
let atual = { v: 0, slides: [], idx: 0 };
let uid;
let fila = Promise.resolve();
let docsHist = [];

const botao = (texto, onclick) =>
  Object.assign(document.createElement("button"), {
    className: "item",
    textContent: texto,
    onclick,
  });

// Avisos sem travar a tela durante o culto.
let tToast;
window.alert = (m) => { $("toast").textContent = m; $("toast").hidden = false; clearTimeout(tToast); tToast = setTimeout(() => ($("toast").hidden = true), 3500); };

const ESPERAS = { aurora: "Tela de espera", relogio: "Relógio", verso: "Versículo", antes: "Antes do culto", preto: "" };
const PAINEIS = { antes: "Antes do culto", pregacao: "Pregação", obrigado: "Encerramento", bemvindo: "Boas-vindas", convite: "Convite aos visitantes", semana: "Cultos da semana", eventos: "Próximos eventos" };
const nome = (s) => s?.texto || (s?.imagem ? "Imagem" : s?.video ? "▶ Vídeo" : PAINEIS[s?.painel] || "");

// Aceita link do YouTube (watch, youtu.be, shorts, embed, live) ou arquivo .mp4/.webm direto.
export { PAINEIS };
export function lerVideo(url) {
  url = (url || "").trim();
  const yt = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})/);
  if (yt) return { tipo: "yt", id: yt[1] };
  if (/^https:\/\/.+\.(mp4|webm)(\?|$)/i.test(url)) return { tipo: "mp4", url };
  return null;
}

function desenharPrevia(slide, oculto) {
  const box = $("previa");
  const fundo = $("previa-fundo");
  const palco = $("previa-palco");
  const texto = $("previa-texto");
  const img = $("previa-img");
  const rodape = $("previa-rodape");

  box.classList.toggle("oculto", !!oculto);
  box.style.color = corComTema(atual.fundo, atual.cor);
  palco.style.textAlign = atual.alinhar || "center";
  palco.style.justifyContent = "center";

  texto.replaceChildren();
  const span = document.createElement("span");
  span.textContent = slide?.texto || (slide?.video?.tipo === "mp4" ? "▶ Vídeo" : PAINEIS[slide?.painel] || "");
  span.style.background = (slide?.texto && atual.caixa) || "transparent";
  texto.append(span);

  $("previa").classList.toggle("so-img", !!slide?.imagem && !slide?.texto);
  const capa = slide?.imagem || (slide?.video?.tipo === "yt" ? `https://i.ytimg.com/vi/${slide.video.id}/hqdefault.jpg` : "");
  img.hidden = !capa;
  if (capa) img.src = capa;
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
    pararFundoTema(fundo);
    pararAnimacaoFundo(fundo);
    fundo.className = "";
    fundo.style.backgroundImage = "";
    fundo.replaceChildren();

    if (f.startsWith("t:")) {
      aplicarFundoTema(fundo, f.slice(2));
    } else if (f.startsWith("p:")) {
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
    ? `${idx + 1}/${slides.length} · ${titulo?.split(" | ")[0] || "Sem título"}${oculto ? " (em espera)" : ""}`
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
  const vs = slides[idx]?.video;
  $("videoctl").hidden = !vs;
  $("vPlay").textContent = atual.video?.play ? "⏸ Pausar" : "▶ Tocar";
  $("vMudo").textContent = atual.video?.mudo ? "🔇" : "🔊";
  $("vVol").value = atual.video?.vol ?? 100;
  const ativo = $("slides").children[idx];
  if (ativo) $("slides").scrollLeft = ativo.offsetLeft - $("slides").offsetLeft - 40;
  document.dispatchEvent(new CustomEvent("telao", { detail: atual }));
  $("preto").setAttribute("aria-pressed", !!oculto);
  $("preto").textContent = oculto ? "Voltar ao culto" : "Espera";
  $("esperactl").hidden = !oculto;
  document.querySelectorAll("[data-espera]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.espera === (atual.espera || "aurora")));
  if (oculto) $("previa-texto").textContent = ESPERAS[atual.espera || "aurora"];
  $("prox").textContent = slides[idx + 1] ? "A seguir: " + nome(slides[idx + 1]) : "";
}

export function mudar(dados) {
  return (fila = fila.then(() => gravar(typeof dados === "function" ? dados() : dados)));
}

// Texto muito longo vira vários slides, em vez de letras minúsculas no telão.
function dividirLongo(s, max = 240) {
  const t = s?.texto || "";
  if (t.length <= max || s.imagem || s.video || s.painel) return [s];
  const frases = t.match(/[^.!?;:]+[.!?;:]*\s*/g) || [t];
  const n = Math.ceil(t.length / max), alvo = t.length / n, partes = [""];
  for (const f of frases) {
    if (partes.at(-1) && partes.at(-1).length + f.length > alvo * 1.25 && partes.length < n) partes.push("");
    partes[partes.length - 1] += f;
  }
  return partes.map((p) => p.trim()).filter(Boolean).map((texto) => ({ ...s, texto }));
}

async function gravar(dados) {
  if (!dados) return false;
  if (dados.slides) dados = { ...dados, slides: dados.slides.flatMap((s) => dividirLongo(s)) };
  try {
    const novo = await runTransaction(db, async (t) => {
      const snap = await t.get(ref);
      const d = snap.exists() ? snap.data() : { v: 0 };
      const vAtual = typeof d.v === "number" ? d.v : 0;
      if (typeof atual.v === "number" && atual.v > 0 && vAtual !== atual.v) {
        throw new Error("conflito");
      }
      const n = { ...d, ...dados, v: vAtual + 1, por: uid, em: serverTimestamp() };
      // Trocar de slide sempre deixa o vídeo pausado (o telão não sai tocando sozinho).
      if (("idx" in dados || dados.slides) && !dados.video) n.video = { ...(d.video || {}), play: false };
      t.set(ref, n);
      return n;
    });
    atual = novo;
    desenhar();
    if (dados.slides && !ensaio) {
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

// O roteiro registra aqui como pular para o item seguinte/anterior.
let avanco = null;
export const ligarAvanco = (f) => (avanco = f);
const passo = (n) =>
  mudar(() => {
    const i = (atual.idx || 0) + n;
    if (i >= 0 && i < (atual.slides?.length || 0)) return { idx: i, oculto: false };
    return avanco?.(n) || null;
  });

const vid = (f) => mudar(() => ({ video: { ...(atual.video || {}), ...f(atual.video || {}) } }));
$("vPlay").onclick = () => vid((v) => ({ play: !v.play }));
$("vReinicia").onclick = () => vid(() => ({ play: true, rev: Date.now() }));
document.querySelectorAll("[data-seek]").forEach((b) => (b.onclick = () => vid(() => ({ seek: { d: +b.dataset.seek, n: Date.now() } }))));
$("vMudo").onclick = () => vid((v) => ({ mudo: !v.mudo }));
$("vVol").onchange = (e) => vid(() => ({ vol: +e.target.value }));

$("expandir").onclick = () => {
  const aberto = $("topo").classList.toggle("aberto");
  $("slides").hidden = !aberto;
  $("expandir").setAttribute("aria-expanded", aberto);
  desenhar();
};
new ResizeObserver(() => desenhar()).observe($("previa"));

$("ant").onclick = () => passo(-1);
$("seg").onclick = () => passo(1);
document.querySelectorAll("[data-espera]").forEach((b) => (b.onclick = () => mudar({ espera: b.dataset.espera })));
$("preto").onclick = () => mudar({ oculto: !atual.oculto });

addEventListener("keydown", (e) => {
  if (e.target.matches("input,textarea,select")) return;
  if (e.key === "ArrowRight") passo(1);
  if (e.key === "ArrowLeft") passo(-1);
});

export function montar() {
  const titulo = $("titulo").value.trim();
  const url = $("imagem").value.trim();
  const linkVideo = $("video").value.trim();
  const video = lerVideo(linkVideo);
  if (linkVideo && !video) {
    alert("Link de vídeo não reconhecido. Use YouTube ou um arquivo .mp4 direto.");
    return null;
  }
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
  if (video) slides.unshift({ video });
  if (!slides.length) {
    alert("Escreva um texto, informe uma imagem ou um vídeo.");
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

let inscritoHist = false;

function ligarTelao() {
  cancelaTelao?.();
  $("status").textContent = "A ligar ao telão…";
  cancelaTelao = onSnapshot(
    ref,
    { includeMetadataChanges: true },
    (snap) => {
      atual = snap.exists() ? snap.data() : { v: 0, slides: [], idx: 0 };
      $("status").textContent = snap.metadata.fromCache ? "Sem conexão" : ensaio ? "Ensaio" : "Conectado";
      $("status").toggleAttribute("data-off", snap.metadata.fromCache);
      desenhar();
    },
    (err) => {
      console.error("Erro no listener do telão:", err);
      $("status").textContent = "Sem permissão ou erro de ligação ao telão.";
    }
  );
}

// Modo ensaio: tudo funciona igual, mas vai para um telão de teste. O telão ao vivo não muda.
function modoEnsaio(ligado) {
  ensaio = ligado;
  ref = ligado ? REFS.ensaio : REFS.vivo;
  atual = { v: 0, slides: [], idx: 0 };
  document.body.classList.toggle("em-ensaio", ligado);
  $("ensaioBanner").hidden = !ligado;
  $("ensaio").setAttribute("aria-pressed", ligado);
  document.querySelector("#expandir .chip").textContent = ligado ? "No ensaio" : "No telão";
  $("abrirTelao").href = ligado ? "telao.html?ensaio=1" : "telao.html";
  $("abrirTelao").textContent = ligado ? "Telão de ensaio" : "Abrir telão";
  ligarTelao();
}
$("ensaio").onclick = () => modoEnsaio(!ensaio);
$("sairEnsaio").onclick = () => modoEnsaio(false);

function iniciarListeners() {
  ligarTelao();

  if (!inscritoHist) {
    inscritoHist = true;
    onSnapshot(
      query(hist, orderBy("em", "desc"), limit(20)),
      (snap) => {
        docsHist = snap.docs;
        $("limparHist").hidden = !docsHist.length;
        $("hist").replaceChildren(
          ...(docsHist.length ? docsHist.map((d) => {
            const { titulo, slides } = d.data();
            const linha = Object.assign(document.createElement("div"), { className: "linha" });
            linha.append(
              botao(titulo?.split(" | ")[0] || nome(slides?.[0]) || "Sem título", () => mudar({ titulo, slides, idx: 0, oculto: false })),
              Object.assign(document.createElement("button"), { textContent: "✕", ariaLabel: "Apagar do histórico", onclick: () => deleteDoc(d.ref).catch(() => alert("Não foi possível apagar.")) })
            );
            return linha;
          }) : [Object.assign(document.createElement("p"), { className: "sub", textContent: "Nada projetado ainda." })])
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
    // Cargos do SINAL: só administrador opera o telão. Visitante vai para a página pública;
    // membro sem autorização volta para o início. (As regras do Firestore também bloqueiam.)
    if (!p || p.bloqueado) return location.replace("index.html");
    if (p.papel === "visitante") return location.replace("visitante.html");
    if (p.papel !== "admin") return location.replace("inicio.html");
    iniciarListeners();
  } catch (err) {
    console.error("Falha ao verificar utilizador:", err);
    $("status").textContent = "Erro ao verificar permissão de acesso.";
  }
});

$("limparHist").onclick = async () => {
  if (!(await confirmarExclusao("Apagar todo o histórico de projeções?", "Limpar histórico"))) return;
  await Promise.all(docsHist.map((d) => deleteDoc(d.ref))).catch(() => alert("Não foi possível apagar tudo."));
};

// Sem internet: avisa e volta sozinho.
const rede = () => { $("offline").hidden = navigator.onLine; };
addEventListener("online", rede); addEventListener("offline", rede); rede();
