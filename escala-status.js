// Confirmação de escala: pendente → confirmado ("eu vou") ou recusado ("não posso").
// Mantém o campo antigo `confirmado` (true/false) pra métricas e imagem continuarem funcionando.
import { db } from "./firebase-config.js";
import { doc, updateDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { registrarAtividade } from "./atividade.js";

const CHECK = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';

export function statusDe(item) {
  return item.status || (item.confirmado ? "confirmado" : "pendente");
}

export function botoesStatusHTML(item) {
  const st = statusDe(item);
  if (st === "confirmado") {
    return `<button class="escala-presenca confirmado" data-status-acao="pendente" data-id="${item.id}" title="Toque pra desfazer">${CHECK} confirmado</button>`;
  }
  if (st === "recusado") {
    const motivo = item.motivoRecusa ? ` title="${String(item.motivoRecusa).replace(/"/g, "&quot;")}"` : "";
    return `<button class="escala-presenca recusado" data-status-acao="pendente" data-id="${item.id}"${motivo}>✕ não posso</button>`;
  }
  return `<span class="x-status-par">
    <button class="escala-presenca" data-status-acao="confirmado" data-id="${item.id}">confirmo</button>
    <button class="escala-presenca nao" data-status-acao="recusado" data-id="${item.id}">não posso</button>
  </span>`;
}

export async function definirStatus(usuario, item, novo) {
  let motivo = null;
  if (novo === "recusado") {
    motivo = window.prompt("Não vai poder? Conta o motivo rapidinho (opcional):", "");
    if (motivo === null) return; // cancelou
  }
  await updateDoc(doc(db, "escalas", item.id), {
    status: novo,
    confirmado: novo === "confirmado",
    confirmadoEm: novo === "confirmado" ? serverTimestamp() : null,
    motivoRecusa: novo === "recusado" ? (motivo.trim() || null) : null,
    respondidoPor: usuario?.nome || null,
    atualizadoEm: serverTimestamp()
  });
  if (novo === "confirmado") registrarAtividade(usuario, `confirmou ${item.funcao} (${item.pessoa})`);
  if (novo === "recusado") registrarAtividade(usuario, `⚠️ não pode ${item.funcao} (${item.pessoa})${motivo ? " — " + motivo.trim() : ""}`);
}

export function ligarBotoesStatus(container, usuario, achar) {
  container.querySelectorAll("[data-status-acao]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const item = achar(btn.dataset.id);
      if (item) definirStatus(usuario, item, btn.dataset.statusAcao);
    });
  });
}
