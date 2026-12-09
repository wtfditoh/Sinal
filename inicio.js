import { db } from "./firebase-config.js";
import { exigirLogin, sair } from "./auth.js";
import { initPerfil } from "./perfil.js";
import { aplicarModoVisitante } from "./visitante.js";
import { carregarItensChecklist } from "./checklist-padrao.js";
import { botoesStatusHTML, ligarBotoesStatus, statusDe, definirStatus } from "./escala-status.js";
import { registrarAtividade } from "./atividade.js";
import {
  collection, query, where, orderBy, limit, onSnapshot, Timestamp, getDocs, updateDoc, doc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const DIAS = ["dom","seg","ter","qua","qui","sex","sáb"];
const esc = (t) => { const d = document.createElement("div"); d.textContent = t ?? ""; return d.innerHTML; };
const norm = (t) => (t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
const MESES = ["jan","fev","mar","abr","mai","jun","jul","ago","set","out","nov","dez"];
const fmt = (d) => `${DIAS[d.getDay()]}, ${String(d.getDate()).padStart(2,"0")}/${String(d.getMonth()+1).padStart(2,"0")}`;

document.getElementById("logoutBtn").addEventListener("click", sair);

// "Joao Pedro" casa com escala de "Joao", "João Pedro" ou "Pedro"? Casa com nome completo ou primeiro nome.
function ehMinha(pessoa, nomeUsuario) {
  const p = norm(pessoa), u = norm(nomeUsuario);
  if (!p || !u) return false;
  return p === u || p.split(/\s+/)[0] === u.split(/\s+/)[0] && p.split(/\s+/).length === 1;
}

exigirLogin((usuario) => {
  initPerfil(usuario);
  aplicarModoVisitante(usuario);
  const hora = new Date().getHours();
  const saud = hora < 12 ? "Bom dia" : hora < 18 ? "Boa tarde" : "Boa noite";
  document.getElementById("saudacao").textContent = `Olá, ${(usuario.nome || "").split(" ")[0]}`;
  ritmo(usuario);
  proximoCulto();
  escalas(usuario);
});

function proximoCulto() {
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  onSnapshot(query(collection(db, "cultos"), where("data", ">=", Timestamp.fromDate(hoje)), orderBy("data", "asc"), limit(1)), async (snap) => {
    const box = document.getElementById("proximoCultoBox");
    if (snap.empty) { box.style.display = "none"; document.getElementById("blocoChecklist").style.display = "none"; return; }
    const docSnap = snap.docs[0], c = docSnap.data(), d = c.data.toDate();
    const diff = Math.round((new Date(d).setHours(0,0,0,0) - hoje) / 86400000);
    document.getElementById("proximoCultoContagem").textContent = diff === 0 ? "HOJE" : diff === 1 ? "AMANHÃ" : `EM ${diff} DIAS`;
    box.classList.toggle("hoje", diff === 0);
    document.getElementById("proximoCultoTexto").textContent = c.tipo || "Culto";
    document.getElementById("proximoCultoSub").textContent = fmt(d) + (c.tema ? ` · ${c.tema}` : "");
    box.style.display = "block";

    const itens = await carregarItensChecklist();
    const feitos = itens.filter((i) => (c.checklistCulto || {})[i.id]).length;
    document.getElementById("ckResumo").textContent = `${feitos}/${itens.length}`;
    document.getElementById("ckBarraInicio").style.width = `${Math.round((feitos / itens.length) * 100)}%`;
    document.getElementById("ckLink").href = `checklist.html?id=${docSnap.id}`;
    document.getElementById("blocoChecklist").style.display = "block";
  });
}

// ---- Substituto sugerido: quem já fez essa função (últimos 90 dias) e está livre no dia ----
let historico = [];
async function carregarHistorico() {
  try {
    const ini = new Date(Date.now() - 90 * 86400000);
    const snap = await getDocs(query(collection(db, "escalas"), where("data", ">=", Timestamp.fromDate(ini)), orderBy("data", "asc")));
    historico = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (e) { console.warn("Sem histórico pra sugerir substituto:", e); }
}
function sugestoes(rec, todas) {
  const dia = (e) => e.data.toDate().toDateString();
  const ocupados = new Set(todas.filter((e) => dia(e) === dia(rec) && e.id !== rec.id && statusDe(e) !== "recusado").map((e) => norm(e.pessoa)));
  const cont = new Map();
  historico
    .filter((h) => norm(h.funcao) === norm(rec.funcao) && norm(h.pessoa) !== norm(rec.pessoa))
    .forEach((h) => { const k = norm(h.pessoa); if (!cont.has(k)) cont.set(k, { nome: h.pessoa, n: 0 }); cont.get(k).n++; });
  return [...cont.entries()].filter(([k]) => !ocupados.has(k)).sort((a, b) => b[1].n - a[1].n).slice(0, 3).map(([, v]) => v.nome);
}

function escalas(usuario) {
  if (usuario.papel === "admin") carregarHistorico();
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  const q = query(collection(db, "escalas"), where("data", ">=", Timestamp.fromDate(hoje)), orderBy("data", "asc"), limit(150));
  onSnapshot(q, (snap) => {
    const todas = snap.docs.map((s) => ({ id: s.id, ...s.data() }));
    const limite = Date.now() + 30 * 86400000;
    const proximas = todas.filter((e) => e.data.toMillis() <= limite);
    const achar = (id) => todas.find((e) => e.id === id);

    // Minhas escalas
    const minhas = proximas.filter((e) => ehMinha(e.pessoa, usuario.nome));
    const caixa = document.getElementById("listaMinhas");
    caixa.innerHTML = minhas.length ? minhas.map((e) => { const d = e.data.toDate(); return `
      <div class="esc-item">
        <div class="esc-data"><small>${DIAS[d.getDay()].toUpperCase()}</small><b>${String(d.getDate()).padStart(2,"0")}</b><small>${MESES[d.getMonth()].toUpperCase()}</small></div>
        <div class="grow"><div class="esc-titulo">${esc(e.funcao)}</div><div class="esc-sub">${fmt(d)}</div><div class="esc-acoes">${botoesStatusHTML(e)}</div></div>
      </div>`; }).join("") : '<div class="x-vazio">Você não está escalado nos próximos 30 dias.</div>';
    // Destaque (como no Action): primeira escala minha ainda sem resposta
    const pend = minhas.find((e) => statusDe(e) === "pendente");
    const hero = document.getElementById("heroEscala");
    hero.hidden = !pend;
    document.getElementById("proximoCultoBox").classList.toggle("destaque", !pend);
    if (pend) {
      document.getElementById("heFuncao").textContent = pend.funcao || "Escala";
      document.getElementById("heSub").textContent = fmt(pend.data.toDate());
      document.getElementById("heConfirmar").onclick = () => definirStatus(usuario, pend, "confirmado");
      document.getElementById("heRecusar").onclick = () => definirStatus(usuario, pend, "recusado");
    }
    ligarBotoesStatus(caixa, usuario, achar);

    // Atenção (só admin): recusas e vagas sem resposta nos próximos 7 dias
    if (usuario.papel !== "admin") return;
    const semana = Date.now() + 7 * 86400000;
    const recusas = proximas.filter((e) => statusDe(e) === "recusado");
    const pendentes = proximas.filter((e) => statusDe(e) === "pendente" && e.data.toMillis() <= semana);
    const linhas = [
      ...recusas.map((e) => {
        const sug = sugestoes(e, todas);
        return `<div class="x-linha" style="align-items:flex-start;"><div class="grow">✕ <b>${esc(e.pessoa)}</b> não pode — ${esc(e.funcao)} (${fmt(e.data.toDate())})${e.motivoRecusa ? `<div style="font-size:12px; color:var(--dim);">${esc(e.motivoRecusa)}</div>` : ""}
          <div style="font-size:12px; color:var(--dim); margin-top:6px;">${sug.length ? "Quem pode cobrir:" : "Sem sugestão — escolha alguém na Escala."}</div>
          <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:6px;">${sug.map((n) => `<button class="btn" data-trocar="${e.id}" data-por="${esc(n)}">${esc(n)}</button>`).join("")}</div>
        </div></div>`;
      }),
      ...(pendentes.length ? [`<div class="x-linha"><div class="grow">⏳ ${pendentes.length} escalado(s) ainda sem confirmar nos próximos 7 dias</div></div>`] : [])
    ];
    const boxAtencao = document.getElementById("listaAtencao");
    boxAtencao.innerHTML = linhas.join("");
    boxAtencao.querySelectorAll("[data-trocar]").forEach((b) => b.addEventListener("click", async () => {
      const item = achar(b.dataset.trocar);
      if (!item) return;
      if (!confirm(`Trocar ${item.pessoa} por ${b.dataset.por} em ${item.funcao}?`)) return;
      await updateDoc(doc(db, "escalas", item.id), {
        pessoa: b.dataset.por, trocadoDe: item.pessoa,
        status: "pendente", confirmado: false, confirmadoEm: null, motivoRecusa: null,
        atualizadoEm: serverTimestamp()
      });
      registrarAtividade(usuario, `trocou ${item.pessoa} por ${b.dataset.por} em ${item.funcao}`);
    }));
    document.getElementById("blocoAtencao").style.display = linhas.length ? "block" : "none";
  }, (e) => console.error("Erro nas escalas:", e));
}

// ---- Seu ritmo: últimas escalas passadas e como foi cada uma ----
async function ritmo(usuario) {
  try {
    const agora = Date.now();
    const snap = await getDocs(query(collection(db, "escalas"), where("data", ">=", Timestamp.fromDate(new Date(agora - 60 * 86400000))), orderBy("data", "asc")));
    const passadas = snap.docs.map((s) => ({ id: s.id, ...s.data() })).filter((e) => e.data.toMillis() < agora && ehMinha(e.pessoa, usuario.nome)).slice(-8);
    if (!passadas.length) return;
    const serviu = passadas.filter((e) => statusDe(e) === "confirmado").length;
    document.getElementById("ritmoTxt").textContent = `serviu ${serviu} ${serviu === 1 ? "vez" : "vezes"}`;
    document.getElementById("ritmoLista").innerHTML = passadas.map((e) => { const d = e.data.toDate(), st = statusDe(e); return `<div class="rt ${st}"><b>${d.getDate()}</b><small>${MESES[d.getMonth()]}</small><i></i></div>`; }).join("");
    document.getElementById("ritmoBox").hidden = false;
  } catch (e) { console.warn("Sem dados de ritmo:", e); }
}
