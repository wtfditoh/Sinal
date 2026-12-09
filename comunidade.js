import { db } from "./firebase-config.js";
import { exigirLogin, sair } from "./auth.js";
import { initPerfil } from "./perfil.js";
import { aplicarModoVisitante } from "./visitante.js";
import { confirmarExclusao } from "./confirm.js";
import { registrarAtividade } from "./atividade.js";
import { iniciarFeedAtividades } from "./feed.js";
import {
  collection, query, orderBy, onSnapshot, limit,
  addDoc, updateDoc, deleteDoc, doc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// Comunidade da equipe: Atividade, Mural e Pedidos de ajuda interna.
// (Movido do dashboard — mesma lógica, agora na aba Equipe.)
let usuarioAtual = null;

function escapeHtml(texto) {
  if (!texto) return "";
  const div = document.createElement("div");
  div.textContent = texto;
  return div.innerHTML;
}

document.getElementById("logoutBtn").addEventListener("click", sair);

// ---------- Abas ----------
const ABAS = { atividade: "painelAtividade", mural: "painelMural", ajuda: "painelAjuda" };
function abrirAba(nome) {
  Object.entries(ABAS).forEach(([k, painel]) => {
    document.getElementById(painel).style.display = k === nome ? "block" : "none";
    document.getElementById("tab" + k[0].toUpperCase() + k.slice(1)).classList.toggle("active", k === nome);
  });
}
Object.keys(ABAS).forEach((k) =>
  document.getElementById("tab" + k[0].toUpperCase() + k.slice(1)).addEventListener("click", () => abrirAba(k)));
const inicial = location.hash.replace("#", "");
if (ABAS[inicial]) abrirAba(inicial);

exigirLogin((usuario) => {
  usuarioAtual = usuario;
  initPerfil(usuario);
  aplicarModoVisitante(usuario);
  iniciarFeedAtividades("listaFeed");
  carregarMural();
  carregarPedidos();
});

// ---------- Pedidos de ajuda interna ----------
let pedidosCache = new Map();
const listaPedidos = document.getElementById("listaPedidos");

function carregarPedidos() {
  const q = query(collection(db, "pedidos"), orderBy("criadoEm", "desc"));
  onSnapshot(q, (snapshot) => {
    pedidosCache.clear();
    listaPedidos.innerHTML = "";
    let abertosCount = 0;

    if (snapshot.empty) {
      listaPedidos.innerHTML = `<p style="color:var(--text-faint); font-size:13px;">Nenhum pedido no momento.</p>`;
    }

    snapshot.docs.forEach((docSnap) => {
      const p = docSnap.data();
      const id = docSnap.id;
      pedidosCache.set(id, p);
      if (p.status === "aberto") abertosCount++;

      const statusLabel = {
        aberto: "aberto",
        andamento: `com ${p.assumidoPorNome || "alguém"}`,
        feito: p.enviado ? "concluído e enviado" : "feito, falta enviar"
      };

      const item = document.createElement("div");
      item.className = "solicitacao-item";
      item.style.alignItems = "flex-start";
      item.innerHTML = `
        <div class="solicitacao-info">
          <div class="solicitacao-titulo">${escapeHtml(p.titulo)}</div>
          ${p.descricao ? `<div style="font-size:12px; color:var(--text-dim); margin-top:2px;">${escapeHtml(p.descricao)}</div>` : ""}
          ${p.solicitante ? `<div style="font-size:11px; color:var(--text-faint); margin-top:2px;">pedido por ${escapeHtml(p.solicitante)}</div>` : ""}
          <div class="solicitacao-status ${p.status === "feito" ? "aplicado" : p.status === "andamento" ? "respondido" : "aguardando"}" style="margin-top:4px;">
            ${statusLabel[p.status] || p.status}
          </div>
        </div>
      `;

      const acoes = document.createElement("div");
      acoes.style.display = "flex";
      acoes.style.flexDirection = "column";
      acoes.style.gap = "6px";

      if (p.status === "aberto") {
        acoes.innerHTML += `<button class="btn btn-mark" data-id="${id}" data-acao="assumir"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg> Assumir</button>`;
      }
      if (p.status === "andamento") {
        acoes.innerHTML += `<button class="btn btn-mark" data-id="${id}" data-acao="feito"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg> Feito</button>`;
      }
      if (p.status === "feito" && !p.enviado) {
        acoes.innerHTML += `<button class="btn btn-primary" data-id="${id}" data-acao="enviado">📨 Marcar enviado</button>`;
      }
      acoes.innerHTML += `<button class="btn btn-excluir" data-id="${id}" data-acao="excluir" title="Excluir"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg></button>`;

      item.appendChild(acoes);
      listaPedidos.appendChild(item);
    });

    const b = document.getElementById("badgeAjuda");
    b.textContent = abertosCount; b.style.display = abertosCount ? "inline-block" : "none";

    listaPedidos.querySelectorAll("button[data-acao]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.id;
        const acao = btn.dataset.acao;
        if (acao === "assumir") assumirPedido(id);
        else if (acao === "feito") marcarPedidoFeito(id);
        else if (acao === "enviado") marcarPedidoEnviado(id);
        else if (acao === "excluir") excluirPedido(id);
      });
    });
  });
}

async function assumirPedido(id) {
  await updateDoc(doc(db, "pedidos", id), {
    status: "andamento",
    assumidoPor: usuarioAtual.uid,
    assumidoPorNome: usuarioAtual.nome,
    atualizadoEm: serverTimestamp()
  });
  registrarAtividade(usuarioAtual, `assumiu o pedido "${pedidosCache.get(id)?.titulo || ""}"`);
}

async function marcarPedidoFeito(id) {
  await updateDoc(doc(db, "pedidos", id), {
    status: "feito",
    feitoEm: serverTimestamp(),
    atualizadoEm: serverTimestamp()
  });
  registrarAtividade(usuarioAtual, `concluiu o pedido "${pedidosCache.get(id)?.titulo || ""}" ✅`);
}

async function marcarPedidoEnviado(id) {
  await updateDoc(doc(db, "pedidos", id), {
    enviado: true,
    enviadoPor: usuarioAtual.nome,
    atualizadoEm: serverTimestamp()
  });
}

async function excluirPedido(id) {
  const confirmar = await confirmarExclusao("Excluir esse pedido?");
  if (!confirmar) return;
  await deleteDoc(doc(db, "pedidos", id));
}

// ---------- Modal: novo pedido ----------
const pedidoModalOverlay = document.getElementById("pedidoModalOverlay");
const pedidoForm = document.getElementById("pedidoForm");

document.getElementById("novoPedidoBtn").addEventListener("click", () => {
  pedidoForm.reset();
  pedidoModalOverlay.classList.add("active");
});
document.getElementById("pedidoCancelBtn").addEventListener("click", () => {
  pedidoModalOverlay.classList.remove("active");
});
pedidoModalOverlay.addEventListener("click", (e) => {
  if (e.target === pedidoModalOverlay) pedidoModalOverlay.classList.remove("active");
});

pedidoForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  await addDoc(collection(db, "pedidos"), {
    titulo: document.getElementById("pdTitulo").value,
    descricao: document.getElementById("pdDescricao").value,
    solicitante: document.getElementById("pdSolicitante").value,
    status: "aberto",
    assumidoPor: null,
    assumidoPorNome: null,
    enviado: false,
    criadoPor: usuarioAtual.uid,
    criadoEm: serverTimestamp(),
    atualizadoEm: serverTimestamp()
  });
  pedidoForm.reset();
  pedidoModalOverlay.classList.remove("active");
});

// ---------- Mural da equipe ----------

function tempoRelativoMural(timestamp) {
  if (!timestamp) return "agora";
  const diffMin = Math.round((Date.now() - timestamp.toDate().getTime()) / 60000);
  if (diffMin < 1) return "agora mesmo";
  if (diffMin < 60) return `há ${diffMin} min`;
  const diffHoras = Math.round(diffMin / 60);
  if (diffHoras < 24) return `há ${diffHoras}h`;
  return `há ${Math.round(diffHoras / 24)}d`;
}

function carregarMural() {
  const q = query(collection(db, "mural"), orderBy("criadoEm", "desc"), limit(20));
  onSnapshot(q, (snapshot) => {
    const container = document.getElementById("listaMural");
    if (snapshot.empty) {
      container.innerHTML = `<p style="color:var(--text-faint); font-size:13px;">Nenhum recado ainda. Seja o primeiro!</p>`;
      return;
    }
    container.innerHTML = snapshot.docs.map((docSnap) => {
      const m = docSnap.data();
      const ehAviso = m.tipo === "aviso";
      return `
        <div class="mural-item ${ehAviso ? "mural-aviso" : ""}">
          ${ehAviso ? `<div class="mural-aviso-selo">📢 AVISO OFICIAL${m.categoria ? " · " + escapeHtml(m.categoria) : ""}</div>` : ""}
          ${ehAviso && m.titulo ? `<div class="mural-aviso-titulo">${escapeHtml(m.titulo)}</div>` : ""}
          <div class="mural-texto">${escapeHtml(m.texto)}</div>
          <div class="mural-meta">
            <span>${escapeHtml(m.autor)} · ${tempoRelativoMural(m.criadoEm)}</span>
            <button class="mural-del" data-id="${docSnap.id}">remover</button>
          </div>
        </div>
      `;
    }).join("");

    container.querySelectorAll(".mural-del").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const confirmar = await confirmarExclusao("Remover esse recado do mural?");
        if (!confirmar) return;
        await deleteDoc(doc(db, "mural", btn.dataset.id));
      });
    });
  });
}

document.getElementById("muralForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const input = document.getElementById("muralInput");
  const texto = input.value.trim();
  if (!texto) return;

  await addDoc(collection(db, "mural"), {
    texto,
    autor: usuarioAtual.nome,
    criadoPor: usuarioAtual.uid,
    criadoEm: serverTimestamp()
  });

  input.value = "";
});

