import { corDeImg } from "./cor-capa.js";
import { db } from "./firebase-config.js";
import { exigirLogin, sair } from "./auth.js";
import { initPerfil } from "./perfil.js";
import { aplicarModoVisitante } from "./visitante.js";
import { iniciarMenuMais } from "./menu-mais.js";
import { baixarImagem } from "./baixar.js";
import {
  collection, query, orderBy, onSnapshot, doc, getDoc, getDocs
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

let eventosEmTela = [];
const snapshotEventoPorId = id => eventosEmTela.find(e => e.id === id);
const MESES_ABREV = ["jan","fev","mar","abr","mai","jun","jul","ago","set","out","nov","dez"];
const DIAS_ABREV = ["dom","seg","ter","qua","qui","sex","sáb"];

function escapeHtml(texto) {
  if (!texto) return "";
  const div = document.createElement("div");
  div.textContent = texto;
  return div.innerHTML.replace(/"/g, "&quot;").replace(/'/g, "&#39;");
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
      const dados=d.data();
      if(dados.modo==="cantina") return dados.inscricoesAbertas !== false;
      const dt = dados.data?.toDate();
      return dt && dt >= hoje;
    });

    eventosEmTela = eventos.map(d => ({id:d.id,...d.data()}));
    if (eventos.length === 0) {
      container.innerHTML = "";
      empty.style.display = "block";
      return;
    }
    empty.style.display = "none";

    container.innerHTML = eventos.map((docSnap, index) => {
      const e = docSnap.data();
      const id = docSnap.id;
      const cantina = e.modo === "cantina";
      const dias = diasRestantes(e.data);
      const label = cantina ? "Pedidos abertos" : dias === 0 ? "Hoje" : dias === 1 ? "Amanhã" : `Em ${dias} dias`;
      const d = e.data.toDate();
      const meta = [e.horario ? "🕖 " + escapeHtml(e.horario) : "", e.local ? "📍 " + escapeHtml(e.local) : ""].filter(Boolean).join(" · ");
      return `
        <article class="ev-card colorido" data-ev="${id}" ${e.corCapa ? "data-cor=\"1\"" : ""} style="animation-delay:${index * 0.05}s;--ev-h:${e.corCapa ? e.corCapa.h : corPorNome(e.nome)};--ev-s:${e.corCapa ? e.corCapa.s : 62}%">
          ${e.banner ? `<div class="ev-banner"><img src="${escapeHtml(e.banner)}" alt="" loading="lazy"></div>` : ""}
          <div class="ev-corpo">
            <div class="ev-topo">
              ${cantina ? '<div class="esc-data ev-cantina-icon"><span>🥟</span><small>CANTINA</small></div>' : `<div class="esc-data"><small>${DIAS_ABREV[d.getDay()].toUpperCase()}</small><b>${String(d.getDate()).padStart(2, "0")}</b><small>${MESES_ABREV[d.getMonth()].toUpperCase()}</small></div>`}
              <div class="grow">
                <span class="ev-chip ${dias === 0 ? "hoje" : ""}">${label}</span>
                <h2 class="ev-nome">${escapeHtml(e.nome)}</h2>
                ${cantina ? '<p class="ev-meta">🥟 Cardápio e reservas pelo SINAL</p>' : meta ? `<p class="ev-meta">${meta}</p>` : ""}
              </div>
            </div>
            ${e.descricao ? `<p class="ev-desc">${escapeHtml(e.descricao)}</p>` : cantina ? '<p class="ev-desc">Escolha seus produtos, monte sua sacola e faça seu pedido de forma simples.</p>' : ""}
            ${e.inscricoesAbertas ? `
              <div class="ev-insc">
                <div class="ev-insc-topo">${cantina ? '<span class="ev-insc-cont">Pedidos abertos · escolha seus produtos</span>' : `<span class="ev-insc-cont" data-cont="${id}" data-vagas="${e.vagas || ""}">Inscrições abertas</span>`}</div>
                ${e.vagas ? `<span class="x-barra"><span data-barra="${id}"></span></span>` : ""}
                <a class="btn btn-primary ev-participar" href="inscricao.html?e=${id}">${cantina ? "Ver cardápio e pedir" : "Quero participar"}</a>
                <div class="ev-insc-acoes">
                  <button class="btn" data-copiar="${id}" type="button">Copiar link</button>
                  <button class="btn" data-compartilhar="${id}" data-nome="${escapeHtml(e.nome)}" type="button">WhatsApp</button>
                  <button class="btn" data-lista="${id}" data-nome="${escapeHtml(e.nome)}" type="button" style="display:none;">${cantina ? "Ver pedidos" : "Ver inscritos"}</button>
                  ${e.banner ? `<button class="btn" data-baixar="${escapeHtml(e.banner)}" data-nome="${escapeHtml(e.nome)}" type="button">Baixar banner</button>` : ""}
                </div>
                <div class="ev-lista" id="lista-${id}" style="display:none;"></div>
              </div>` : `<div class="ev-insc-acoes"><button class="btn" data-copiar="${id}" type="button">Copiar link</button><button class="btn" data-compartilhar="${id}" data-nome="${escapeHtml(e.nome)}" type="button">WhatsApp</button>${e.banner ? `<button class="btn" data-baixar="${escapeHtml(e.banner)}" data-nome="${escapeHtml(e.nome)}" type="button">Baixar banner</button>` : ""}</div>`}
          </div>
        </article>`;
    }).join("");

    ativarInscricoes(container);
    colorirCards(container);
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
      const bar = container.querySelector(`[data-barra="${id}"]`); if (bar && vagas) bar.style.width = Math.min(100, (n / vagas) * 100) + "%";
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
      const url = `${location.origin}/evento/${encodeURIComponent(btn.dataset.copiar)}`;
      try { await navigator.clipboard.writeText(url); btn.textContent = "Link copiado ✓"; }
      catch { window.prompt("Copie o link:", url); }
      setTimeout(() => { btn.textContent = "Copiar link"; }, 2000);
    });
  });
  container.querySelectorAll("[data-compartilhar]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const url = `${location.origin}/evento/${encodeURIComponent(btn.dataset.compartilhar)}`;
      const evento = snapshotEventoPorId(btn.dataset.compartilhar);
      const texto = evento?.modo === "cantina" ? `🥟 *${btn.dataset.nome}*\n\nTem coisa gostosa te esperando! 😋\nConfira o cardápio, escolha seus produtos e faça sua reserva:\n${url}\n\nCompartilhe com a família! ✨` : `🎉 *${btn.dataset.nome}*\n\nConfira as informações e faça sua inscrição:\n${url}`;
      window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, "_blank", "noopener");
    });
  });
  container.querySelectorAll("[data-lista]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const box = document.getElementById("lista-" + btn.dataset.lista);
      if (box.style.display !== "none") { box.style.display = "none"; return; }
      const snap = await getDocs(collection(db, "eventos", btn.dataset.lista, "inscricoes"));
      const info=snapshotEventoPorId(btn.dataset.lista);
      const itens = snap.docs.map((d) => d.data()).filter(i=>info?.modo==="cantina"||i.permiteEntrada!==false).sort((a, b) => (a.nome || "").localeCompare(b.nome || ""));
      box.innerHTML = itens.length ? itens.map((i) => {
        const tel = String(i.telefone || "").replace(/\D/g, "").replace(/^55/,"");
        const total = 1 + (i.acompanhantes || 0);
        const resumo=(i.itensEntregas||[]).map(x=>`${x.quantidade}x ${x.nome}${x.variacao?" · "+x.variacao:""}`).join(", ");
        const detalhe=info?.modo==="cantina"?`${resumo||"Pedido"} · ${i.status||"aguardando pagamento"}`:`${total > 1 ? "+" + (total - 1) + " acompanhante(s)" : "sozinho(a)"}${i.ingresso ? " · " + escapeHtml(i.ingresso) : ""}${i.status ? " · " + escapeHtml(i.status) : ""}${i.obs ? " · " + escapeHtml(i.obs) : ""}`;
        return `<div class="ev-pessoa"><div><b>${escapeHtml(i.nome)}</b><small>${escapeHtml(detalhe)}</small></div>${tel?`<a href="https://wa.me/55${tel}" target="_blank" rel="noopener">WhatsApp</a>`:""}</div>`;
      }).join("") : '<div class="ev-pessoa"><small>Nenhum pedido ou inscrição ainda.</small></div>';
      box.style.display = "block";
    });
  });
}

// ---------- Cores do card tiradas da capa (ou do nome, se não tiver capa) ----------
function corPorNome(nome) {
  let h = 0;
  for (const ch of String(nome || "")) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

function colorirCards(container) {
  container.querySelectorAll(".ev-card.colorido").forEach((card) => {
    const img = card.querySelector(".ev-banner img");
    if (!img || card.dataset.cor) return; // cor já veio salva junto com o evento
    // recarrega com CORS liberado só para ler as cores; o <img> visível não muda
    const leitor = new Image(); leitor.crossOrigin = "anonymous";
    leitor.onload = () => { try { const cor = corDeImg(leitor); if (cor) { card.style.setProperty("--ev-h", cor.h); card.style.setProperty("--ev-s", cor.s + "%"); } } catch {} };
    leitor.src = img.currentSrc || img.src;
  });
}
