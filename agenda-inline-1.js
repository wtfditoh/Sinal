import { db } from "./firebase-config.js";
import { collection, doc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $ = (id) => document.getElementById(id);
const el = (tag, props, ...filhos) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos); return e; };
const linhas = (t) => (t || "").split("\n").map((l) => l.trim()).filter(Boolean);
const botao = (texto, href, classe = "btn") => el("a", { className: classe, textContent: texto, href, rel: "noopener" });
const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sab"];
const DIAS_LONGOS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const semDia = (t) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const tile = (dia, mes) => el("div", { className: "esc-data" }, el("b", { textContent: dia }), el("small", { textContent: mes }));

onSnapshot(doc(db, "configuracoes", "app"), (s) => {
  const nome = s.data()?.nomeIgreja;
  if (nome) $("nomeIgreja").textContent = document.title = nome;
});

onSnapshot(doc(db, "configuracoes", "publica"), (s) => {
  const p = s.data() || {};
  $("boasVindas").textContent = p.boasVindas || "";
  const preencher = (id, secao, itens) => { $(id).replaceChildren(...itens); $(secao).hidden = !itens.length; };
  preencher("avisos", "secAvisos", linhas(p.avisos).map((a) => el("div", { className: "aviso", textContent: a })));

  // formato: Dia | Horário | Nome | Detalhes
  const hoje = new Date();
  const cultos = linhas(p.semana).map((l) => {
    const [dia, hora, nome, ...resto] = l.split("|").map((x) => x.trim());
    const d = DIAS.indexOf(semDia(dia || "").slice(0, 3));
    const h = (hora || "").match(/(\d{1,2})\s*(?:[:h]\s*(\d{2})?)?/);
    return { d, hora, nome: nome || dia, resto: resto.join(" · "), h: h ? +h[1] : 0, m: h?.[2] ? +h[2] : 0 };
  });
  for (const c of cultos) {
    const q = new Date(hoje); q.setHours(c.h, c.m, 0, 0);
    let falta = (c.d - hoje.getDay() + 7) % 7;
    if (c.d >= 0 && falta === 0 && q < hoje) falta = 7;
    q.setDate(q.getDate() + falta); c.quando = c.d >= 0 ? q : null; c.falta = falta;
  }
  const ordem = cultos.filter((c) => c.quando).sort((a, b) => a.quando - b.quando);
  preencher("semana", "secSemana", [...ordem, ...cultos.filter((c) => !c.quando)].map((c) => {
    const hojeTag = c.quando && c.falta === 0;
    return el("div", { className: "dia" + (hojeTag ? " hoje" : "") },
      tile(c.d >= 0 ? DIAS[c.d].toUpperCase().replace("SAB", "SÁB") : "•", c.d >= 0 ? c.hora || "" : ""),
      el("div", { className: "grow" }, el("b", { textContent: c.nome }), el("small", { textContent: [c.d >= 0 ? DIAS_LONGOS[c.d] : "", c.hora, c.resto].filter(Boolean).join(" · ") })),
      ...(hojeTag ? [el("span", { className: "hoje-tag", textContent: "Hoje" })] : []));
  }));
  const prox = ordem[0];
  $("proximo").hidden = !prox;
  if (prox) {
    $("proxNome").textContent = prox.nome;
    $("proxQuando").textContent = (prox.falta === 0 ? "Hoje" : prox.falta === 1 ? "Amanhã" : `${DIAS_LONGOS[prox.d][0].toUpperCase()}${DIAS_LONGOS[prox.d].slice(1)}${prox.d > 0 && prox.d < 6 ? "-feira" : ""}`) + (prox.hora ? `, ${prox.hora}` : "");
  }

  const acoes = [];
  if (p.endereco) acoes.push(botao("Como chegar", "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(p.endereco)));
  const visita = [];
  if (p.endereco) visita.push(el("div", { className: "visita-linha" }, el("b", { textContent: p.endereco }), botao("Abrir no mapa", "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(p.endereco))));
  for (const l of linhas(p.links)) {
    const [nome, url] = l.split("|").map((x) => x.trim());
    if (url?.startsWith("https://")) { visita.push(el("div", { className: "visita-linha" }, el("b", { textContent: nome }), botao("Abrir", url))); if (acoes.length < 3) acoes.push(botao(nome, url)); }
  }
  $("acoes").replaceChildren(...acoes);
  preencher("visita", "secVisita", visita);
});

// Junta os eventos do SINAL com os itens da agenda, sem repetir.
const fontes = { eventos: [], agenda: [] };
function desenhar() {
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  const vistos = new Set();
  const itens = [...fontes.eventos, ...fontes.agenda]
    .map((e) => ({ ...e, quando: e.data?.toDate?.(), nomeFinal: e.nome || e.titulo || "Evento" }))
    .filter((e) => e.quando >= hoje)
    .sort((a, b) => a.quando - b.quando)
    .filter((e) => { const k = e.nomeFinal.toLowerCase() + e.quando.toDateString(); return !vistos.has(k) && vistos.add(k); });
  $("eventos").replaceChildren(...itens.map((e) => {
    const detalhe = [e.horario, e.local].filter(Boolean).join(" · ");
    const corpo = el("div", { className: "ev-corpo" }, tile(e.quando.getDate(), MESES[e.quando.getMonth()].toUpperCase()),
      el("div", {}, el("h3", { textContent: e.nomeFinal }),
        ...[detalhe, e.descricao].filter(Boolean).map((t) => el("p", { textContent: t })),
        ...(e.inscricoesAbertas ? [botao("Fazer inscrição", `inscricao.html?e=${encodeURIComponent(e.id)}`, "btn btn-primary")] : [])));
    return el("article", { className: "ev" }, ...(e.banner?.startsWith("https://") ? [el("img", { src: e.banner, alt: e.nomeFinal, loading: "lazy" })] : []), corpo);
  }));
  if (!itens.length) $("eventos").replaceChildren(el("div", { className: "empty-state", textContent: "Nenhum evento marcado por enquanto. Volte em breve!" }));
}
for (const nome of Object.keys(fontes)) {
  onSnapshot(collection(db, nome), (s) => { fontes[nome] = s.docs.map((d) => ({ ...d.data(), id: d.id })); desenhar(); });
}
