// Membros (com aniversários) e fotos dos cultos no app do líder.
import { db, collection, query, where, orderBy, getDocs, addDoc, updateDoc, deleteDoc, doc, serverTimestamp, onSnapshot, $, esc, zap, toast, abrirSheet } from "./dep.js";
import { baixarImagem } from "./baixar.js";

export function ouvirMembros(dep, receber) {
  return onSnapshot(query(collection(db, "membrosDept"), where("dep", "==", dep)), (s) => receber(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => receber([]));
}
function faltam(m) {
  const h = new Date(); h.setHours(0, 0, 0, 0);
  let d = new Date(h.getFullYear(), m.mes - 1, m.dia);
  if (d < h) d = new Date(h.getFullYear() + 1, m.mes - 1, m.dia);
  return Math.round((d - h) / 86400000);
}
const quandoFaz = (n) => (n === 0 ? "Hoje" : n === 1 ? "Amanhã" : `Em ${n} dias`);
const dm = (m) => `${String(m.dia).padStart(2, "0")}/${String(m.mes).padStart(2, "0")}`;
const linha = (m, botao) => `<div class="leader-library-row"><span>🎂</span><div><b>${esc(m.nome)}</b><small>${dm(m)} · ${quandoFaz(faltam(m))}</small></div>${botao}</div>`;

export function cardAniversarios(membros) {
  const prox = membros.filter((m) => faltam(m) <= 14).sort((a, b) => faltam(a) - faltam(b));
  return prox.length ? `<section class="dp-card leader-panel"><h2>Aniversários chegando</h2><div>${prox.map((m) => linha(m, `<button type="button" class="leader-download-button" data-parabens="${esc(m.id)}">Parabéns</button>`)).join("")}</div></section>` : "";
}
export function painelMembros(membros) {
  const lista = [...membros].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  return `<section class="dp-card leader-panel"><div class="leader-panel-head"><h2>Membros (${lista.length})</h2><button type="button" class="leader-text-button" data-membro="novo">＋ Adicionar</button></div>${lista.length ? `<div>${lista.map((m) => linha(m, `<button type="button" class="leader-download-button" data-membro="${esc(m.id)}">Editar</button>`)).join("")}</div>` : `<div class="leader-soft-empty">Cadastre os membros para lembrar dos aniversários.</div>`}</section>`;
}
export function parabens(m) {
  zap(`A paz do Senhor, ${m.nome.split(" ")[0]}! 🎉 Feliz aniversário! Que Deus te abençoe muito.`, m.whatsapp || "");
}
export function editarMembro(m, dep, uid) {
  const s = abrirSheet({ titulo: m ? "Editar membro" : "Novo membro", html: `<form class="dp-card">
    <label class="dp-campo"><span>Nome</span><input name="nome" required minlength="2" maxlength="60" value="${esc(m?.nome || "")}"></label>
    <div class="dp-dois"><label class="dp-campo"><span>Dia</span><input name="dia" type="number" inputmode="numeric" min="1" max="31" required value="${m?.dia || ""}"></label><label class="dp-campo"><span>Mês</span><input name="mes" type="number" inputmode="numeric" min="1" max="12" required value="${m?.mes || ""}"></label></div>
    <label class="dp-campo"><span>WhatsApp (opcional)</span><input name="whatsapp" inputmode="tel" maxlength="20" value="${esc(m?.whatsapp || "")}"></label>
    <p class="dp-erro" hidden></p><button class="dp-btn">Salvar</button>${m ? `<button type="button" class="dp-btn perigo" style="margin-top:8px">Remover</button>` : ""}</form>` });
  const f = $("form", s.el), erro = $(".dp-erro", s.el);
  const falhou = (t) => { erro.textContent = t; erro.hidden = false; };
  f.onsubmit = async (e) => {
    e.preventDefault();
    const dados = { nome: f.elements.namedItem("nome").value.trim(), dia: +f.dia.value, mes: +f.mes.value, whatsapp: f.whatsapp.value.trim() };
    if (dados.nome.length < 2 || new Date(2024, dados.mes - 1, dados.dia).getDate() !== dados.dia) return falhou("Confira o nome e a data de aniversário.");
    try {
      if (m) await updateDoc(doc(db, "membrosDept", m.id), dados);
      else await addDoc(collection(db, "membrosDept"), { ...dados, dep, autorUid: uid, criadoEm: serverTimestamp() });
      s.fechar(); toast("Membro salvo.");
    } catch { falhou("Não foi possível salvar. Confira a internet e as permissões."); }
  };
  $(".perigo", s.el)?.addEventListener("click", async () => {
    if (!confirm(`Remover ${m.nome}?`)) return;
    try { await deleteDoc(doc(db, "membrosDept", m.id)); s.fechar(); } catch { falhou("Não foi possível remover."); }
  });
}

export async function abrirFotos(culto) {
  const s = abrirSheet({ titulo: `Fotos · ${culto.tipo || "Culto"}`, html: `<div class="dp-card">Carregando…</div>` });
  try {
    const snap = await getDocs(query(collection(db, "cultos", culto.id, "fotos"), orderBy("criadoEm", "desc")));
    const fotos = [...snap.docs.map((d) => d.data()), ...[culto.fotoPregador, culto.fotoLouvor].filter(Boolean).map((url) => ({ url }))].filter((f) => /^https:\/\//.test(f.url || ""));
    s.corpo.innerHTML = fotos.length ? `<div class="lid-fotos">${fotos.map((f, i) => `<figure><a href="${esc(f.url)}" target="_blank" rel="noopener"><img src="${esc(f.thumb || f.url)}" alt="Foto ${i + 1}" loading="lazy"></a><button type="button" class="leader-download-button" data-i="${i}">Baixar</button></figure>`).join("")}</div>` : `<div class="leader-soft-empty">A Mídia ainda não enviou fotos deste culto.</div>`;
    s.corpo.onclick = (e) => { const b = e.target.closest("[data-i]"); if (b) baixarImagem(fotos[b.dataset.i].url, `foto-${+b.dataset.i + 1}`, b); };
  } catch { s.corpo.innerHTML = `<div class="leader-soft-empty">Não foi possível carregar as fotos.</div>`; }
}
