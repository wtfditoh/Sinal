import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { collection, doc, addDoc, updateDoc, deleteDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { mudar, montar, ligarAvanco } from "./controle.js";
import { confirmarExclusao } from "./confirm.js";

const $ = (id) => document.getElementById(id);
const col = collection(db, "playlists");
const el = (tag, props, ...filhos) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos); return e; };
let salvas = [], itens = [], aberta = null, pos = -1, vivo = {}, sujo = false;

const titulo = (it) => (it.titulo || it.slides?.[0]?.texto || "Sem título").split(" | ")[0];
const tipo = (it) => { const s = it.slides?.[0] || {}; return s.painel ? "Tela pronta" : s.video ? "Vídeo" : s.imagem ? "Imagem" : /\d+:\d+/.test(it.titulo || "") ? "Bíblia" : "Texto ou louvor"; };
const marcar = () => { sujo = true; desenhar(); };
// Qual item do roteiro está no ar agora.
const noAr = () => (itens[pos] && itens[pos].titulo === vivo.titulo ? pos : itens.findIndex((it) => it.titulo === vivo.titulo));

function desenhar() {
  const atual = noAr();
  $("contaSeq").textContent = itens.length || "";
  $("itens").replaceChildren(...(itens.length ? itens.map((item, i) => {
    const tocar = () => { pos = i; mudar({ ...item, idx: 0, oculto: false }); };
    const mover = (d) => () => { const j = i + d; [itens[i], itens[j]] = [itens[j], itens[i]]; if (pos === i) pos = j; marcar(); };
    return el("div", { className: "rot" + (i === atual ? " atual" : "") },
      el("b", { className: "num", textContent: i + 1 }),
      el("button", { className: "rot-t", onclick: tocar }, el("span", { textContent: titulo(item) }), el("small", { textContent: `${tipo(item)} · ${item.slides?.length || 0} slide${item.slides?.length === 1 ? "" : "s"}${i === atual ? " · no telão" : ""}` })),
      el("button", { className: "vai", textContent: "▶", ariaLabel: "Projetar", onclick: tocar }),
      el("div", { className: "rot-mov" },
        el("button", { textContent: "↑", ariaLabel: "Subir", disabled: !i, onclick: mover(-1) }),
        el("button", { textContent: "↓", ariaLabel: "Descer", disabled: i === itens.length - 1, onclick: mover(1) })),
      el("button", { className: "rot-x", textContent: "✕", ariaLabel: "Tirar do roteiro", onclick: () => { itens.splice(i, 1); marcar(); } }));
  }) : [el("p", { className: "vazio", textContent: "Nada aqui ainda. Nas outras abas, toque em “+ Roteiro” para montar a programação." })]));
  $("duplicar").hidden = !aberta;
  $("salvarSeq").textContent = aberta ? (sujo ? "Salvar mudanças" : "Salvo ✓") : "Salvar roteiro";
}

export function somar(item) {
  if (!item) return;
  itens.push(item); marcar();
  alert(`Adicionado ao roteiro (item ${itens.length}). Veja na aba Roteiro.`);
}
$("adicionar").onclick = () => somar(montar());
$("nomeSeq").oninput = () => { sujo = true; desenhar(); };

// Ao chegar no último slide do item, "Próximo" segue para o próximo item do roteiro.
ligarAvanco((n) => {
  const p = noAr(), alvo = itens[p + (n > 0 ? 1 : -1)];
  if (p < 0 || !alvo) return null;
  pos = p + (n > 0 ? 1 : -1);
  return { ...alvo, idx: n > 0 ? 0 : Math.max(0, (alvo.slides?.length || 1) - 1), oculto: false };
});
document.addEventListener("telao", (e) => { vivo = e.detail || {}; desenhar(); });

async function salvar(comoNova) {
  const nome = $("nomeSeq").value.trim();
  if (!nome || !itens.length) return alert("Dê um nome e adicione pelo menos um item.");
  try {
    if (aberta && !comoNova) await updateDoc(doc(col, aberta), { nome, itens });
    else aberta = (await addDoc(col, { nome, itens })).id;
    sujo = false; desenhar(); desenharSalvos();
    alert("Roteiro salvo.");
  } catch { alert("Não foi possível salvar. Verifique a conexão e sua permissão."); }
}
$("salvarSeq").onclick = () => salvar(false);
$("duplicar").onclick = () => { $("nomeSeq").value += " (cópia)"; salvar(true); };

function abrir(id) {
  const s = salvas.find((x) => x.id === id);
  aberta = s?.id || null; itens = s ? s.itens.map((i) => ({ ...i })) : []; pos = -1; sujo = false;
  $("nomeSeq").value = s?.nome || "";
  desenhar(); desenharSalvos();
  if (s) window.scrollTo({ top: 0 });
}
$("novoSeq").onclick = async () => {
  if (itens.length && sujo && !(await confirmarExclusao("Há mudanças sem salvar. Começar um roteiro novo mesmo assim?", "Roteiro novo"))) return;
  abrir("");
};

function desenharSalvos() {
  $("salvos").replaceChildren(...(salvas.length ? salvas.map((s) => el("div", { className: "linha" },
    el("button", { className: "item", ariaCurrent: s.id === aberta, onclick: () => abrir(s.id) }, s.nome, el("br"), el("small", { textContent: `${s.itens?.length || 0} itens${s.id === aberta ? " · aberto" : ""}` })),
    el("button", { textContent: "✕", ariaLabel: "Excluir roteiro", onclick: async () => {
      if (!(await confirmarExclusao(`Excluir o roteiro "${s.nome}"? Isso não pode ser desfeito.`))) return;
      try { await deleteDoc(doc(col, s.id)); if (aberta === s.id) abrir(""); } catch { alert("Não foi possível excluir."); }
    } }))) : [el("p", { className: "vazio", textContent: "Nenhum roteiro salvo. Monte a lista acima e toque em Salvar." })]));
}

onAuthStateChanged(auth, (u) => {
  if (!u) return;
  onSnapshot(col, (snap) => {
    salvas = snap.docs.map((d) => ({ ...d.data(), id: d.id })).sort((a, b) => (a.nome || "").localeCompare(b.nome || "", "pt"));
    if (aberta && !salvas.some((s) => s.id === aberta)) aberta = null;
    desenharSalvos(); desenhar();
  });
});
desenhar();
