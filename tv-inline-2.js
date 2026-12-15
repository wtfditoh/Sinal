
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore, collection, query, where, orderBy, onSnapshot, limit, doc, getDoc, Timestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

const MESES = ["janeiro","fevereiro","março","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
const MESES_ABREV = ["JAN","FEV","MAR","ABR","MAI","JUN","JUL","AGO","SET","OUT","NOV","DEZ"];
const DIAS = ["Domingo","Segunda","Terça","Quarta","Quinta","Sexta","Sábado"];

// Relógio
function atualizarRelogio() {
  const agora = new Date();
  const h = String(agora.getHours()).padStart(2,"0");
  const m = String(agora.getMinutes()).padStart(2,"0");
  document.getElementById("relogioHora").textContent = `${h}:${m}`;
  document.getElementById("relogioData").textContent =
    `${DIAS[agora.getDay()]}, ${agora.getDate()} de ${MESES[agora.getMonth()]}`;
}
atualizarRelogio();
setInterval(atualizarRelogio, 1000);

// Nome da igreja
async function carregarConfig() {
  try {
    const snap = await getDoc(doc(db, "configuracoes", "app"));
    if (snap.exists() && snap.data().nomeIgreja) {
      document.getElementById("nomeIgreja").textContent = snap.data().nomeIgreja;
    }
  } catch(e) {}
}
carregarConfig();

// Próximo culto
function carregarCulto() {
  const agora = Timestamp.fromDate(new Date());
  const q = query(
    collection(db, "cultos"),
    where("data", ">=", agora),
    orderBy("data", "asc"),
    limit(1)
  );

  onSnapshot(q, (snap) => {
    if (snap.empty) {
      document.getElementById("estadoVazio").style.display = "flex";
      return;
    }
    document.getElementById("estadoVazio").style.display = "none";

    const c = snap.docs[0].data();
    const d = c.data.toDate();
    const hoje0h = new Date(); hoje0h.setHours(0,0,0,0);
    const alvo0h = new Date(d); alvo0h.setHours(0,0,0,0);
    const diffDias = Math.round((alvo0h - hoje0h) / 86400000);

    document.getElementById("cultoLabel").textContent =
      diffDias === 0 ? "HOJE" : diffDias === 1 ? "AMANHÃ" : `EM ${diffDias} DIAS`;
    document.getElementById("cultoTipo").textContent = c.tipo || "Culto";

    const temaEl = document.getElementById("cultoTema");
    temaEl.textContent = c.tema || "";
    temaEl.style.display = c.tema ? "block" : "none";

    const versEl = document.getElementById("cultoVersiculo");
    versEl.textContent = c.versiculo ? `"${c.versiculo}"` : "";
    versEl.style.display = c.versiculo ? "block" : "none";

    const foto = c.fotoPregadorUrl || c.fotoPregador || null;
    const fotoEl = document.getElementById("fotoPregador");
    const placeholderEl = document.getElementById("fotoPregadorPlaceholder");

    if (foto) {
      fotoEl.src = foto;
      fotoEl.style.display = "block";
      placeholderEl.style.display = "none";
    } else {
      fotoEl.style.display = "none";
      placeholderEl.style.display = "flex";
    }

    document.getElementById("pregadorNome").textContent = c.pregador || "";
    document.getElementById("pregadorSub").textContent = c.pregador ? "Ministro da Palavra" : "";

    const orb1 = document.getElementById("orb1");
    if (diffDias === 0) orb1.style.background = "var(--red)";
    else if (diffDias <= 2) orb1.style.background = "var(--amber)";
    else orb1.style.background = "var(--purple)";
  });
}
carregarCulto();

// Eventos
function carregarEventos() {
  const agora = Timestamp.fromDate(new Date());
  const q = query(collection(db, "eventos"), where("data", ">=", agora), orderBy("data", "asc"), limit(4));

  onSnapshot(q, (snap) => {
    const lista = document.getElementById("eventosList");

    if (snap.empty) {
      lista.innerHTML = `<div style="color:var(--faint); font-size:18px; padding:20px 0;">Nenhum evento cadastrado por enquanto.</div>`;
      return;
    }

    lista.innerHTML = snap.docs.map((d) => {
      const e = d.data();
      const dt = e.data.toDate();
      return `
        <div class="evento-item">
          <div class="evento-badge">
            <div class="evento-badge-dia">${String(dt.getDate()).padStart(2,"0")}</div>
            <div class="evento-badge-mes">${MESES_ABREV[dt.getMonth()]}</div>
          </div>
          <div class="evento-sep"></div>
          <div class="evento-info">
            <div class="evento-nome">${e.nome || "Evento"}</div>
            <div class="evento-sub">${e.local || ""}</div>
          </div>
          ${e.horario ? `<div class="evento-hora">${e.horario}</div>` : ""}
        </div>
      `;
    }).join("");
  });
}
carregarEventos();

// QR Code (node-qrcode)
function gerarQR() {
  const url = window.location.origin + "/visitante.html";
  document.getElementById("qrUrl").textContent = url;

  const canvas = document.getElementById("qrCanvas");

  const tentar = () => {
    if (typeof QRCode === "undefined") { setTimeout(tentar, 200); return; }
    QRCode.toCanvas(canvas, url, {
      width: 240,
      margin: 2,
      color: { dark: "#08090D", light: "#ffffff" }
    }, (err) => {
      if (err) console.error("QR erro:", err);
    });
  };
  tentar();
}
gerarQR();

// Rotação de slides
const SLIDES = ["slide-culto", "slide-eventos", "slide-qr"];
const DURACAO = 8000;
let slideAtual = 0;

const indicadores = document.getElementById("indicadores");
const barraProgresso = document.getElementById("barraProgresso");

SLIDES.forEach((_, i) => {
  const dot = document.createElement("div");
  dot.className = "indicador" + (i === 0 ? " ativo" : "");
  dot.addEventListener("click", () => irParaSlide(i));
  indicadores.appendChild(dot);
});

function irParaSlide(idx) {
  document.getElementById(SLIDES[slideAtual]).classList.remove("ativo");
  document.querySelectorAll(".indicador")[slideAtual].classList.remove("ativo");

  slideAtual = idx;

  document.getElementById(SLIDES[slideAtual]).classList.add("ativo");
  document.querySelectorAll(".indicador")[slideAtual].classList.add("ativo");

  barraProgresso.style.transition = "none";
  barraProgresso.style.width = "0%";
  setTimeout(() => {
    barraProgresso.style.transition = `width ${DURACAO}ms linear`;
    barraProgresso.style.width = "100%";
  }, 50);
}

function proximoSlide() {
  irParaSlide((slideAtual + 1) % SLIDES.length);
}

irParaSlide(0);
let intervalo = setInterval(proximoSlide, DURACAO);

// Teclas
document.addEventListener("keydown", (e) => {
  if (e.key === "ArrowRight" || e.key === " ") {
    clearInterval(intervalo);
    proximoSlide();
    intervalo = setInterval(proximoSlide, DURACAO);
  }
  if (e.key === "ArrowLeft") {
    clearInterval(intervalo);
    irParaSlide((slideAtual - 1 + SLIDES.length) % SLIDES.length);
    intervalo = setInterval(proximoSlide, DURACAO);
  }
  if (e.key === "f" || e.key === "F") {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else document.documentElement.requestFullscreen?.();
  }
});

// ✅ Fullscreen automático no primeiro clique
document.body.addEventListener("click", () => {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.().catch(() => {});
  }
}, { once: true });

// Ativa orbs
setTimeout(() => {
  document.getElementById("orb1").classList.add("ativo");
  document.getElementById("orb2").classList.add("ativo");
  document.getElementById("orb3").classList.add("ativo");
}, 100);

