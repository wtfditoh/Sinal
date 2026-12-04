// Editor do checklist de culto (Admin → Configurações). Salva em configuracoes/checklist.
import { db } from "./firebase-config.js";
import { CHECKLIST_PADRAO, carregarItensChecklist } from "./checklist-padrao.js";
import { doc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const lista = document.getElementById("ckAdminLista");
const novo = document.getElementById("ckAdminNovo");
const msg = document.getElementById("ckAdminMsg");
let itens = [];

const esc = (t) => { const d = document.createElement("div"); d.textContent = t ?? ""; return d.innerHTML; };
const estiloBtn = "background:var(--card2,#1B1F2A); border:1px solid var(--border,#2E3444); color:inherit; border-radius:8px; padding:6px 10px; cursor:pointer;";

function render() {
  lista.innerHTML = itens.map((it, i) => `
    <div style="display:flex; gap:6px; align-items:center; margin-bottom:8px;">
      <input data-i="${i}" class="ck-txt" value="${esc(it.texto).replace(/"/g, "&quot;")}" maxlength="60"
        style="flex:1; background:var(--card2,#1B1F2A); border:1px solid var(--border,#2E3444); color:inherit; border-radius:8px; padding:10px;">
      <button type="button" data-up="${i}" style="${estiloBtn}" ${i === 0 ? "disabled" : ""}>↑</button>
      <button type="button" data-down="${i}" style="${estiloBtn}" ${i === itens.length - 1 ? "disabled" : ""}>↓</button>
      <button type="button" data-del="${i}" style="${estiloBtn} color:#FF5C5C;">✕</button>
    </div>`).join("") || '<div style="opacity:.6; font-size:13px;">Nenhum item. Adicione abaixo.</div>';

  lista.querySelectorAll(".ck-txt").forEach((el) => el.addEventListener("input", () => { itens[el.dataset.i].texto = el.value; }));
  lista.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", () => { itens.splice(+b.dataset.del, 1); render(); }));
  lista.querySelectorAll("[data-up]").forEach((b) => b.addEventListener("click", () => { const i = +b.dataset.up; [itens[i-1], itens[i]] = [itens[i], itens[i-1]]; render(); }));
  lista.querySelectorAll("[data-down]").forEach((b) => b.addEventListener("click", () => { const i = +b.dataset.down; [itens[i+1], itens[i]] = [itens[i], itens[i+1]]; render(); }));
}

function aviso(t) { msg.textContent = t; setTimeout(() => (msg.textContent = ""), 3000); }

document.getElementById("ckAdminAdd").addEventListener("click", () => {
  const t = novo.value.trim();
  if (!t) return;
  itens.push({ id: "i" + Date.now().toString(36), texto: t });
  novo.value = "";
  render();
});
novo.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); document.getElementById("ckAdminAdd").click(); } });

document.getElementById("ckAdminSalvar").addEventListener("click", async () => {
  const limpos = itens.map((i) => ({ id: i.id, texto: i.texto.trim() })).filter((i) => i.texto);
  if (!limpos.length) { aviso("Deixe pelo menos 1 item."); return; }
  try {
    await setDoc(doc(db, "configuracoes", "checklist"), { itens: limpos, atualizadoEm: serverTimestamp() });
    itens = limpos; render(); aviso("✓ Checklist salvo");
  } catch (e) { console.error(e); aviso("Erro ao salvar (só admin pode)."); }
});

document.getElementById("ckAdminPadrao").addEventListener("click", () => {
  itens = CHECKLIST_PADRAO.map((i) => ({ ...i })); render(); aviso("Padrão carregado — clique em Salvar.");
});

carregarItensChecklist().then((l) => { itens = l.map((i) => ({ ...i })); render(); });
