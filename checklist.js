import { db } from "./firebase-config.js";
import { exigirLogin, sair } from "./auth.js";
import { initPerfil } from "./perfil.js";
import { aplicarModoVisitante } from "./visitante.js";
import { registrarAtividade } from "./atividade.js";
import { carregarItensChecklist } from "./checklist-padrao.js";
import { doc, onSnapshot, updateDoc, deleteField } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const DIAS = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
const cultoId = new URLSearchParams(location.search).get("id");
let usuario = null, itens = [], culto = null;

const el = (id) => document.getElementById(id);
const esc = (valor) => {
  const d = document.createElement("div");
  d.textContent = valor ?? "";
  return d.innerHTML;
};
const checkIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>';

el("logoutBtn").addEventListener("click", sair);

exigirLogin(async (u) => {
  usuario = u;
  initPerfil(u);
  aplicarModoVisitante(u);

  if (!cultoId) {
    mostrarEstado("Culto não encontrado", "Volte para a lista de cultos e abra o checklist de um culto.");
    return;
  }

  try {
    itens = await carregarItensChecklist();
    onSnapshot(doc(db, "cultos", cultoId), (snap) => {
      if (!snap.exists()) {
        mostrarEstado("Culto não encontrado", "Este culto pode ter sido removido ou o link não é mais válido.");
        return;
      }
      culto = snap.data();
      render();
    }, (erro) => {
      console.error("Erro ao acompanhar checklist:", erro);
      mostrarEstado("Não foi possível carregar", "Confira sua conexão e tente abrir o checklist novamente.");
    });
  } catch (erro) {
    console.error("Erro ao carregar itens do checklist:", erro);
    mostrarEstado("Não foi possível carregar", "Tente novamente em instantes.");
  }
});

function mostrarEstado(titulo, descricao) {
  el("ckLista").innerHTML = `<div class="ck-empty"><span class="ck-empty-icon" aria-hidden="true">!</span><strong>${esc(titulo)}</strong><span>${esc(descricao)}</span></div>`;
}

function render() {
  const marcados = culto.checklistCulto || {};
  const data = culto.data?.toDate?.();
  el("ckData").textContent = data
    ? `${DIAS[data.getDay()]}, ${String(data.getDate()).padStart(2, "0")}/${String(data.getMonth() + 1).padStart(2, "0")}/${data.getFullYear()}`
    : "Data não informada";
  el("ckNome").textContent = culto.tipo || "Culto";

  const total = itens.length;
  const feitos = itens.filter((item) => Boolean(marcados[item.id])).length;
  const percentual = total ? Math.round((feitos / total) * 100) : 0;
  const concluido = total > 0 && feitos === total;

  el("ckBarra").style.width = `${percentual}%`;
  el("ckProgresso").textContent = total ? `${feitos} de ${total} etapas concluídas` : "Nenhum item cadastrado";
  el("ckPercentual").textContent = `${percentual}%`;
  el("ckProgressbar").setAttribute("aria-valuenow", String(percentual));
  el("ckStatus").textContent = concluido ? "Concluído" : "Em andamento";
  el("ckStatus").classList.toggle("concluido", concluido);
  el("ckDica").textContent = concluido
    ? "Tudo pronto! Obrigado por servir e cuidar de cada detalhe."
    : "Marque cada etapa conforme ela for concluída.";
  el("ckContagem").textContent = `${total} ${total === 1 ? "item" : "itens"}`;

  const lista = el("ckLista");
  if (!total) {
    lista.innerHTML = '<div class="ck-empty"><span class="ck-empty-icon" aria-hidden="true">✓</span><strong>Nenhum preparativo cadastrado</strong><span>A administração pode adicionar itens nas configurações do checklist.</span></div>';
    return;
  }

  const visitante = usuario?.papel === "visitante";
  lista.innerHTML = itens.map((item) => {
    const marca = marcados[item.id];
    const hora = marca?.em ? new Date(marca.em).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "";
    const meta = marca ? `${marca.por ? `Concluído por ${esc(marca.por)}` : "Concluído"}${hora ? ` · ${hora}` : ""}` : "Pendente";
    return `<button class="ck-item ${marca ? "feito" : ""}" type="button" data-id="${esc(item.id)}" aria-pressed="${Boolean(marca)}" ${visitante ? "disabled" : ""}>
      <span class="ck-check">${marca ? checkIcon : ""}</span>
      <span class="ck-item-text">${esc(item.texto)}<small class="ck-item-meta">${meta}</small></span>
      <span class="ck-item-arrow" aria-hidden="true">${marca ? "✓" : "›"}</span>
    </button>`;
  }).join("");

  if (visitante) return;
  lista.querySelectorAll(".ck-item").forEach((botao) => {
    botao.addEventListener("click", async () => {
      const id = botao.dataset.id;
      const item = itens.find((i) => i.id === id);
      if (!item || botao.disabled) return;
      botao.disabled = true;
      const jaFeito = Boolean((culto.checklistCulto || {})[id]);
      try {
        await updateDoc(doc(db, "cultos", cultoId), {
          [`checklistCulto.${id}`]: jaFeito ? deleteField() : { por: usuario.nome, em: Date.now() }
        });
        if (!jaFeito) registrarAtividade(usuario, `✅ ${item.texto} (${culto.tipo || "culto"})`);
      } catch (erro) {
        console.error("Erro ao atualizar item do checklist:", erro);
        botao.disabled = false;
        alert("Não foi possível atualizar este item. Confira sua conexão e tente novamente.");
      }
    });
  });
}
