import { db } from "./firebase-config.js";
import { exigirLogin, sair } from "./auth.js";
import { initPerfil } from "./perfil.js";
import { aplicarModoVisitante } from "./visitante.js";
import { registrarAtividade } from "./atividade.js";
import { carregarItensChecklist } from "./checklist-padrao.js";
import { doc, onSnapshot, updateDoc, deleteField } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const DIAS = ["domingo","segunda","terça","quarta","quinta","sexta","sábado"];
const cultoId = new URLSearchParams(location.search).get("id");
let usuario = null, itens = [], culto = null;

const esc = (t) => { const d = document.createElement("div"); d.textContent = t ?? ""; return d.innerHTML; };
document.getElementById("logoutBtn").addEventListener("click", sair);

exigirLogin(async (u) => {
  usuario = u;
  initPerfil(u);
  aplicarModoVisitante(u);
  if (!cultoId) { document.getElementById("ckLista").innerHTML = '<div class="x-vazio">Culto não encontrado.</div>'; return; }
  itens = await carregarItensChecklist();
  onSnapshot(doc(db, "cultos", cultoId), (snap) => {
    if (!snap.exists()) { document.getElementById("ckLista").innerHTML = '<div class="x-vazio">Culto não encontrado.</div>'; return; }
    culto = snap.data();
    render();
  });
});

function render() {
  const marcados = culto.checklistCulto || {};
  const d = culto.data?.toDate?.();
  document.getElementById("ckData").textContent = d
    ? `${DIAS[d.getDay()]}, ${String(d.getDate()).padStart(2,"0")}/${String(d.getMonth()+1).padStart(2,"0")}` : "";
  document.getElementById("ckNome").textContent = culto.tipo || "Culto";

  const feitos = itens.filter((i) => marcados[i.id]).length;
  document.getElementById("ckBarra").style.width = `${Math.round((feitos / itens.length) * 100)}%`;
  document.getElementById("ckProgresso").textContent = `${feitos} de ${itens.length} feitos`;

  const lista = document.getElementById("ckLista");
  lista.innerHTML = itens.map((i) => {
    const m = marcados[i.id];
    const hora = m?.em ? new Date(m.em).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "";
    return `<div class="x-check ${m ? "feito" : ""}" data-id="${esc(i.id)}">
      <div class="x-caixa">${m ? "✓" : ""}</div>
      <div class="x-texto" style="flex:1;">${esc(i.texto)}${m && (m.por || hora) ? `<small>${esc(m.por || "")}${m.por && hora ? " · " : ""}${hora}</small>` : ""}</div>
    </div>`;
  }).join("");

  if (usuario.papel === "visitante") return;
  lista.querySelectorAll(".x-check").forEach((el) => {
    el.addEventListener("click", async () => {
      const id = el.dataset.id;
      const item = itens.find((i) => i.id === id);
      const jaFeito = !!(culto.checklistCulto || {})[id];
      await updateDoc(doc(db, "cultos", cultoId), {
        [`checklistCulto.${id}`]: jaFeito ? deleteField() : { por: usuario.nome, em: Date.now() }
      });
      if (!jaFeito) {
        registrarAtividade(usuario, `✅ ${item.texto} (${culto.tipo || "culto"})`);
      }
    });
  });
}
