import { db } from "./firebase-config.js";
import { exigirLogin, sair } from "./auth.js";
import { initPerfil } from "./perfil.js";
import { aplicarModoVisitante } from "./visitante.js";
import { iniciarMenuMais } from "./menu-mais.js";
import { baixarImagem } from "./baixar.js";
import {
  collection, query, orderBy, onSnapshot, doc, getDoc, getDocs
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const MESES_ABREV = ["jan","fev","mar","abr","mai","jun","jul","ago","set","out","nov","dez"];
const DIAS_ABREV = ["dom","seg","ter","qua","qui","sex","sáb"];

function escapeHtml(texto) {
  if (!texto) return "";
  const div = document.createElement("div");
  div.textContent = texto;
  return div.innerHTML;
}

iniciarMenuMais();

exigirLogin((usuario) => {
  initPerfil(usuario);
  aplicarModoVisitante(usuario);
  carregarEventos();
});

document.getElementById("logoutBtn").addEventListener("click", sair);

function formatarData(timestamp) {
  if (!timestamp) return "";
  const d = timestamp.toDate();
  return `${DIAS_ABREV[d.getDay()]}, ${String(d.getDate()).padStart(2,"0")} de ${MESES_ABREV[d.getMonth()]}`;
}

function diasRestantes(timestamp) {
  if (!timestamp) return null;
  const hoje = new Date(); hoje.setHours(0,0,0,0);
  const alvo = timestamp.toDate(); alvo.setHours(0,0,0,0);
  return Math.round((alvo - hoje) / (1000 * 60 * 60 * 24));
}

function carregarEventos() {
  const q = query(collection(db, "eventos"), orderBy("data", "asc"));
  onSnapshot(q, (snapshot) => {
    const container = document.getElementById("listaEventos");
    const empty = document.getElementById("emptyState");

    // Só mostra eventos de hoje pra frente (eventos passados somem sozinhos)
    const hoje = new Date(); hoje.setHours(0,0,0,0);
    const eventos = snapshot.docs.filter((d) => {
      const dt = d.data().data?.toDate();
      return dt && dt >= hoje;
    });

    if (eventos.length === 0) {
      container.innerHTML = "";
      empty.style.display = "block";
      return;
    }
    empty.style.display = "none";

    container.innerHTML = eventos.map((docSnap, index) => {
      const e = docSnap.data();
      const dias = diasRestantes(e.data);
      const label = dias === 0 ? "🔴 hoje" : dias === 1 ? "amanhã" : `em ${dias} dias`;

      return `
        <div class="cartaz-card" style="animation-delay:${index * 0.04}s; flex-direction:column;">
          ${e.banner ? `
            <div class="cartaz-thumb carregando" style="width:100%; height:150px; border-radius:10px; margin-bottom:12px;">
              <img src="${escapeHtml(e.banner)}" alt="" style="width:100%; height:100%; object-fit:cover;">
            </div>
          ` : ""}
          <div class="cartaz-body" style="width:100%;">
            <div class="cartaz-titulo">${escapeHtml(e.nome)}</div>
            <div class="cartaz-lembrete">📅 ${formatarData(e.data)}${e.horario ? " às " + escapeHtml(e.horario) : ""} · ${label}</div>
            ${e.local ? `<div style="font-size:12.5px; color:var(--text-dim); margin-top:4px;">📍 ${escapeHtml(e.local)}</div>` : ""}
            ${e.descricao ? `<div style="font-size:13px; color:var(--text-dim); margin-top:8px; line-height:1.5;">${escapeHtml(e.descricao)}</div>` : ""}
            ${e.inscricoesAbertas ? `
              <div class="ev-insc">
                <span class="ev-insc-cont" data-cont="${docSnap.id}" data-vagas="${e.vagas || ""}">Inscrições abertas</span>
                <div class="ev-insc-acoes">
                  <button class="btn btn-icone" data-copiar="${docSnap.id}" type="button">Copiar link</button>
                  <button class="btn btn-icone" data-lista="${docSnap.id}" data-nome="${escapeHtml(e.nome)}" type="button" style="display:none;">Ver inscritos</button>
                </div>
                <div class="ev-lista" id="lista-${docSnap.id}" style="display:none;"></div>
              </div>` : ""}
            ${e.banner ? `
              <div class="cartaz-actions">
                <button class="btn btn-icone" data-baixar="${escapeHtml(e.banner)}" data-nome="${escapeHtml(e.nome)}" title="Baixar banner">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>
                </button>
              </div>
            ` : ""}
          </div>
        </div>
      `;
    }).join("");

    ativarInscricoes(container);
    container.querySelectorAll("[data-baixar]").forEach((btn) => {
      btn.addEventListener("click", () => baixarImagem(btn.dataset.baixar, btn.dataset.nome, btn));
    });
  });
}

function ativarInscricoes(container) {
  container.querySelectorAll("[data-cont]").forEach(async (el) => {
    const id = el.dataset.cont;
    try {
      const snap = await getDoc(doc(db, "eventos", id, "contagem", "total"));
      const n = snap.exists() ? snap.data().n : 0;
      const vagas = Number(el.dataset.vagas) || 0;
      el.textContent = vagas ? `${n} de ${vagas} vagas preenchidas` : `${n} pessoa${n === 1 ? "" : "s"} inscrita${n === 1 ? "" : "s"}`;
    } catch { /* sem contador ainda */ }
    // Só admin consegue ler a lista; para os outros o botão continua escondido.
    try {
      await getDocs(collection(db, "eventos", id, "inscricoes"));
      const b = container.querySelector(`[data-lista="${id}"]`);
      if (b) b.style.display = "";
    } catch { /* sem permissão */ }
  });
  container.querySelectorAll("[data-copiar]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const url = `${location.origin}${location.pathname.replace(/[^/]*$/, "")}inscricao.html?e=${btn.dataset.copiar}`;
      try { await navigator.clipboard.writeText(url); btn.textContent = "Link copiado ✓"; }
      catch { window.prompt("Copie o link:", url); }
      setTimeout(() => { btn.textContent = "Copiar link"; }, 2000);
    });
  });
  container.querySelectorAll("[data-lista]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const box = document.getElementById("lista-" + btn.dataset.lista);
      if (box.style.display !== "none") { box.style.display = "none"; return; }
      const snap = await getDocs(collection(db, "eventos", btn.dataset.lista, "inscricoes"));
      const itens = snap.docs.map((d) => d.data()).sort((a, b) => (a.nome || "").localeCompare(b.nome || ""));
      box.innerHTML = itens.length ? itens.map((i) => {
        const tel = String(i.telefone || "").replace(/\D/g, "");
        const total = 1 + (i.acompanhantes || 0);
        return `<div class="ev-pessoa"><div><b>${escapeHtml(i.nome)}</b><small>${total > 1 ? "+" + (total - 1) + " acompanhante(s)" : "sozinho(a)"}${i.ingresso ? " · " + escapeHtml(i.ingresso) : ""}${i.status ? " · " + escapeHtml(i.status) : ""}${i.obs ? " · " + escapeHtml(i.obs) : ""}</small></div><a href="https://wa.me/55${tel}" target="_blank" rel="noopener">WhatsApp</a></div>`;
      }).join("") : '<div class="ev-pessoa"><small>Ninguém se inscreveu ainda.</small></div>';
      box.style.display = "block";
    });
  });
}
