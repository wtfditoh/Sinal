// Painéis prontos do telão: boas-vindas, convite (QR), cultos e eventos.
import { desenharQR } from "./qr.js";
import { DIAS, diaIdx, horaMin, fmtHora } from "./publica.js";

export const LINK = location.origin + "/agenda.html";
const MESES = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];
const mk = (tag, cls, txt, ...filhos) => { const e = Object.assign(document.createElement(tag), { className: cls || "", textContent: txt || "" }); e.append(...filhos); return e; };
const seguro = (u) => typeof u === "string" && u.startsWith("https://");
// Cada filho entra em cascata (--i).
const cascata = (...nos) => (nos.forEach((n, i) => n.style.setProperty("--i", i)), nos);
const topo = (nome, titulo, sub) => mk("div", "pn-cab", "", mk("span", "pn-pill", nome || "Bem-vindo"), mk("h1", "", titulo), ...(sub ? [mk("p", "", sub)] : []));

function bemvindo(pub) {
  const v = pub.p.versiculo || {};
  return cascata(mk("span", "pn-pill", "Que bom ter você aqui"), mk("h1", "grande", pub.nome ? `Bem-vindo à ${pub.nome}` : "Seja bem-vindo!"),
    ...(pub.p.boasVindas ? [mk("p", "lead", pub.p.boasVindas)] : [mk("p", "lead", "Venha como você é. Aqui tem lugar pra você.")]),
    ...(v.texto ? [mk("blockquote", "pn-verso", "", mk("q", "", v.texto), mk("cite", "", v.ref || ""))] : []));
}

function convite(pub) {
  const cv = document.createElement("canvas"), q = mk("div", "pn-qr", "", mk("i"), cv);
  desenharQR(cv, LINK, 560);
  const passos = ["Abra a câmera do celular", "Aponte para o QR code", "Toque no link que aparecer"].map((t, i) => mk("li", "", "", mk("b", "", String(i + 1)), t));
  const txt = mk("div", "pn-txt", "", ...cascata(mk("span", "pn-pill", "Primeira vez por aqui?"), mk("h1", "grande", "Tudo da nossa igreja na palma da sua mão"),
    mk("p", "lead", "Cultos, eventos e como chegar. É só escanear:"), mk("ol", "pn-passos", "", ...passos), mk("div", "pn-url", LINK.replace(/^https?:\/\//, ""))));
  const lado = mk("div", "pn-lado", "", q, mk("small", "", "Aponte a câmera aqui"));
  return [mk("div", "pn-convite", "", txt, lado)];
}

function cultos(pub, slide) {
  const hoje = new Date().getDay();
  const itens = (slide?.itens || pub.p.cultos || []).map((c) => ({ ...c, d: diaIdx(c.dia || "") })).sort((a, b) => (a.d < 0) - (b.d < 0) || ((a.d - hoje + 7) % 7) - ((b.d - hoje + 7) % 7) || horaMin(a.hora)[0] - horaMin(b.hora)[0]).slice(0, 6);
  const cards = itens.map((c, i) => mk("div", "pn-culto c" + (i % 4) + (c.d === hoje ? " hoje" : ""), "",
    mk("span", "dia", c.d >= 0 ? DIAS[c.d] + (c.d > 0 && c.d < 6 ? "-feira" : "") : ""), mk("b", "hora", fmtHora(c.hora)), mk("div", "nome", c.nome), ...(c.detalhes ? [mk("small", "", c.detalhes)] : []), ...(c.d === hoje ? [mk("em", "", "HOJE")] : [])));
  cards.forEach((c, i) => c.style.setProperty("--i", i + 2));
  return [topo(pub.nome, "Nossos cultos", "Esteja com a gente durante a semana"), mk("div", "pn-grade n" + Math.min(cards.length, 6), "", ...cards)];
}

function eventos(pub) {
  const base = new Date(); base.setHours(0, 0, 0, 0);
  const prox = (pub.ev || []).map((e) => ({ ...e, q: e.data?.toDate?.() })).filter((e) => e.q >= base).sort((a, b) => a.q - b.q).slice(0, 3);
  const cards = prox.map((e, i) => {
    const falta = Math.round((e.q - base) / 864e5), img = seguro(e.banner);
    const data = mk("div", "pn-data", "", mk("b", "", String(e.q.getDate())), mk("small", "", MESES[e.q.getMonth()]));
    const foto = mk("div", "foto" + (img ? "" : " sem c" + (i % 3)), "", ...(img ? [] : [mk("b", "", String(e.q.getDate())), mk("small", "", MESES[e.q.getMonth()])]), ...(img ? [data] : []),
      ...(falta < 15 ? [mk("em", "", falta === 0 ? "HOJE" : falta === 1 ? "AMANHÃ" : `EM ${falta} DIAS`)] : []));
    if (img) foto.style.backgroundImage = `url(${JSON.stringify(e.banner)})`;
    const meta = [e.q.toLocaleDateString("pt-BR", { weekday: "long" }), e.horario, e.local].filter(Boolean).join(" · ");
    const c = mk("div", "pn-evento", "", foto, mk("div", "corpo", "", mk("div", "nome", e.nome || "Evento"), mk("small", "", meta)));
    c.style.setProperty("--i", i + 2); return c;
  });
  const lista = cards.length ? mk("div", "pn-evs n" + cards.length, "", ...cards) : mk("p", "lead", "Novidades em breve. Fique de olho!");
  return [topo(pub.nome, "Próximos eventos", "Reserve a data e venha com a família"), lista];
}

export function montarPainel(tipo, pub, slide) {
  const box = mk("div", "pn tela-" + tipo);
  const partes = { bemvindo, convite, cultos, semana: cultos, eventos }[tipo]?.(pub, slide) || [];
  box.append(...partes);
  return box;
}
