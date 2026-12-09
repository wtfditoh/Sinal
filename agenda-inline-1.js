
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore, collection, query, orderBy, onSnapshot, doc, getDoc, Timestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

const MESES_ABREV = ["JAN","FEV","MAR","ABR","MAI","JUN","JUL","AGO","SET","OUT","NOV","DEZ"];
const DIAS_COMPLETO = ["Domingo","Segunda","Terça","Quarta","Quinta","Sexta","Sábado"];

function escapeHtml(t) {
  if (!t) return "";
  const d = document.createElement("div");
  d.textContent = t;
  return d.innerHTML;
}

// Config da igreja
async function carregarConfig() {
  try {
    const snap = await getDoc(doc(db, "configuracoes", "app"));
    if (snap.exists()) {
      const c = snap.data();
      if (c.nomeIgreja) document.getElementById("nomeIgreja").textContent = c.nomeIgreja;

      // Instagram — procura na string de links (ex: "Instagram: instagram.com/nome")
      if (c.links) {
        const match = c.links.match(/instagram\.com\/([a-zA-Z0-9_.]+)/i);
        if (match) {
          const handle = match[1];
          document.getElementById("instaLink").href = `https://instagram.com/${handle}`;
          document.getElementById("instaTexto").textContent = `@${handle}`;
        }
      }
    }
  } catch(e) {}
}
carregarConfig();

// Agenda
const hoje0h = new Date(); hoje0h.setHours(0,0,0,0);

const qAgenda = query(
  collection(db, "agenda"),
  orderBy("data", "asc")
);

onSnapshot(qAgenda, (snap) => {
  const container = document.getElementById("listaAgenda");

  // Filtra só do dia de hoje pra frente
  const itens = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((item) => {
      if (!item.data) return false;
      const d = item.data.toDate();
      return d >= hoje0h;
    });

  if (itens.length === 0) {
    container.innerHTML = `<div class="vazio">Nenhum evento cadastrado por enquanto.</div>`;
    return;
  }

  container.innerHTML = itens.map((item, i) => {
    const dt = item.data.toDate();
    const alvo = new Date(dt); alvo.setHours(0,0,0,0);
    const diffDias = Math.round((alvo - hoje0h) / 86400000);
    const ehHoje = diffDias === 0;
    const ehBreve = diffDias > 0 && diffDias <= 3;
    const ehEvento = item.tipo === "evento";

    const dia = String(dt.getDate()).padStart(2,"0");
    const mes = MESES_ABREV[dt.getMonth()];
    const diaSemana = DIAS_COMPLETO[dt.getDay()];

    return `
      <div class="item-card ${ehHoje ? "destaque" : ""}" style="animation-delay:${i*0.05}s">
        <div class="item-badge ${ehHoje ? "hoje" : ehBreve ? "breve" : ""} ${ehEvento ? "evento" : ""}">
          <div class="item-badge-dia">${dia}</div>
          <div class="item-badge-mes">${mes}</div>
        </div>
        <div class="item-corpo">
          ${ehEvento ? `<div class="item-tag evento">Evento especial</div>` : ""}
          <div class="item-titulo">${escapeHtml(item.titulo)}</div>
          ${item.descricao ? `<div class="item-sub">${escapeHtml(item.descricao)}</div>` : ""}
          <div class="item-meta">
            ${item.horario ? `<span>🕐 ${escapeHtml(item.horario)}</span>` : ""}
            ${item.local ? `<span>📍 ${escapeHtml(item.local)}</span>` : ""}
            ${item.pregador ? `<span>🎤 ${escapeHtml(item.pregador)}</span>` : ""}
          </div>
          ${item.banner ? `<img class="item-banner" src="${escapeHtml(item.banner)}" alt="${escapeHtml(item.titulo)}" loading="lazy">` : ""}
        </div>
        ${!ehEvento ? `<div class="item-dia-semana ${ehHoje ? "hoje" : "normal"}">${ehHoje ? "HOJE" : diaSemana}</div>` : ""}
      </div>
    `;
  }).join("");
});

