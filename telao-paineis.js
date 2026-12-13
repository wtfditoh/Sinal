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

// Próximo culto da lista (já considera se hoje ainda vai acontecer).
function proximoCulto(cultos) {
  const agora = new Date(); let melhor = null;
  for (const c of cultos || []) {
    const d = diaIdx(c.dia || ""); if (d < 0) continue;
    const [h, m] = horaMin(c.hora), q = new Date(agora); q.setHours(h, m, 0, 0);
    let falta = (d - agora.getDay() + 7) % 7;
    if (falta === 0 && q < agora) falta = 7;
    q.setDate(q.getDate() + falta);
    if (!melhor || q < melhor.q) melhor = { ...c, q, falta, d };
  }
  return melhor;
}
const quandoTxt = (p) => (p.falta === 0 ? "Hoje" : p.falta === 1 ? "Amanhã" : DIAS[p.d]) + (p.hora ? `, ${fmtHora(p.hora)}` : "");
const p2 = (n) => String(n).padStart(2, "0");
function relogio(box) {
  const h = mk("b", "hora"), d = mk("small"), r = mk("div", "pn-relogio", "", h, d);
  const t = () => {
    if (!box.isConnected && box._ligado) return clearInterval(box._rel);
    const n = new Date(); h.textContent = `${p2(n.getHours())}:${p2(n.getMinutes())}`;
    d.textContent = n.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  };
  t(); box._rel = setInterval(t, 1000); r.dataset.rel = "1";
  return r;
}
function miniQR() {
  const cv = document.createElement("canvas"); desenharQR(cv, LINK, 220);
  return mk("div", "pn-miniqr", "", cv, mk("small", "", "Programação e como chegar"));
}

function bemvindo(pub, slide, box) {
  const v = pub.p.versiculo || {}, prox = proximoCulto(pub.p.cultos);
  const quadro = mk("div", "pn-quadro" + (seguro(pub.p.capa) ? " foto" : ""), "", ...(seguro(pub.p.capa) ? [] : [mk("i", "anel a1"), mk("i", "anel a2"), mk("i", "anel a3")]),
    relogio(box), ...(prox ? [mk("div", "pn-prox", "", mk("small", "", prox.falta === 0 ? "Hoje tem culto" : "Próximo culto"), mk("b", "", prox.nome), mk("span", "", quandoTxt(prox)))] : []), miniQR());
  if (seguro(pub.p.capa)) quadro.style.backgroundImage = `linear-gradient(180deg,rgba(21,12,79,.15),rgba(21,12,79,.7)),url(${JSON.stringify(pub.p.capa)})`;
  const txt = mk("div", "pn-txt", "", ...cascata(mk("span", "pn-pill", "Que bom ter você aqui"), mk("h1", "grande", pub.nome ? `Bem-vindo à ${pub.nome}` : "Seja bem-vindo!"),
    mk("p", "lead", pub.p.boasVindas || "Venha como você é. Aqui tem lugar pra você."),
    ...(v.texto ? [mk("blockquote", "pn-verso", "", mk("q", "", v.texto), mk("cite", "", v.ref || ""))] : [])));
  return [mk("div", "pn-bv", "", txt, quadro)];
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

function pregacao(pub, slide, box) {
  const tema = slide?.tema?.trim(), quem = [slide?.pregador, slide?.texto].map((x) => (x || "").trim()).filter(Boolean);
  return [mk("i", "aurora"), mk("div", "pn-preg", "", ...cascata(mk("span", "pn-pill", "Mensagem de hoje"), mk("h1", "grande", tema || "Ouvindo a Palavra"),
    ...(quem.length ? [mk("p", "lead", quem.join("  ·  "))] : []))), mk("div", "pn-rodapreg", "", mk("span", "", pub.nome || ""), relogio(box))];
}

function obrigado(pub) {
  const prox = proximoCulto(pub.p.cultos);
  return [mk("div", "pn-bv", "", mk("div", "pn-txt", "", ...cascata(mk("span", "pn-pill", "Foi uma alegria ter você aqui"), mk("h1", "grande", "Obrigado por vir! Volte sempre."),
    mk("p", "lead", "Que a paz do Senhor te acompanhe nesta semana."),
    ...(prox ? [mk("div", "pn-prox solto", "", mk("small", "", "Nos vemos em"), mk("b", "", prox.nome), mk("span", "", quandoTxt(prox)))] : []))),
    mk("div", "pn-lado", "", mk("div", "pn-qr", "", mk("i"), (() => { const cv = document.createElement("canvas"); desenharQR(cv, LINK, 520); return cv; })()), mk("small", "", "Veja a programação no celular")))];
}

function avisosCena(pub) {
  return [topo(pub.nome, "Avisos", ""), mk("div", "pn-avisos", "", ...(pub.p.avisos || []).slice(0, 4).map((a, i) => { const e = mk("div", "pn-aviso", a); e.style.setProperty("--i", i + 2); return e; }))];
}
function fotoCena(url, pub) { const f = mk("div", "pn-fotocena"); f.style.backgroundImage = `url(${JSON.stringify(url)})`; return [f, mk("div", "pn-legenda", pub.nome || "")]; }
function versoCena(pub) {
  const v = pub.p.versiculo || {};
  return [mk("div", "pn-pregao-verso", "", ...cascata(mk("span", "pn-pill", "Palavra"), mk("q", "", v.texto), mk("cite", "", v.ref || "")))];
}

// "Antes do culto": gira sozinho entre cenas, com contagem regressiva.
function antes(pub, slide, box) {
  const cenas = [["bemvindo"], ["semana"], ...((pub.ev || []).some((e) => e.data?.toDate?.() >= new Date(new Date().setHours(0, 0, 0, 0))) ? [["eventos"]] : []),
    ...((pub.p.avisos || []).length ? [["avisos"]] : []), ...(pub.p.galeria || []).filter(seguro).slice(0, 4).map((u) => ["foto", u]), ...(pub.p.versiculo?.texto ? [["verso"]] : []), ["convite"]];
  const els = cenas.map(([t, u]) => {
    if (t === "avisos") { const e = mk("div", "pn tela-avisos"); e.append(...avisosCena(pub)); return e; }
    if (t === "foto") { const e = mk("div", "pn tela-foto"); e.append(...fotoCena(u, pub)); return e; }
    if (t === "verso") { const e = mk("div", "pn tela-verso"); e.append(...versoCena(pub)); return e; }
    return montarPainel(t, pub, null);
  });
  els.forEach((e) => e.classList.add("cena"));
  const cont = mk("div", "pn-contagem"), caixa = mk("div", "pn-loop tela-antes", "", ...els, cont);
  let i = 0; els[0].classList.add("on");
  const prox = () => proximoCulto(pub.p.cultos);
  const tick = () => {
    const p = prox(); if (!p) { cont.hidden = true; return; }
    const falta = p.q - new Date();
    cont.hidden = false;
    cont.replaceChildren(mk("small", "", falta < 6 * 36e5 && p.falta === 0 ? "O culto começa em" : "Próximo culto"),
      mk("b", "", falta < 6 * 36e5 && p.falta === 0 ? `${p2(Math.floor(falta / 36e5))}:${p2(Math.floor(falta % 36e5 / 6e4))}:${p2(Math.floor(falta % 6e4 / 1e3))}` : quandoTxt(p)));
  };
  tick();
  const t1 = setInterval(tick, 1000), t2 = setInterval(() => { els[i].classList.remove("on"); i = (i + 1) % els.length; els[i].classList.add("on"); }, 13000);
  caixa._stop = () => { clearInterval(t1); clearInterval(t2); els.forEach((e) => e._stop?.()); };
  return caixa;
}

// Telas de espera (quando o operador pausa o telão): vivas, nunca um buraco preto.
function aurora(pub, slide, box) {
  return [mk("i", "aurora"), mk("div", "pn-espera", "", ...cascata(mk("h1", "grande", pub.nome || "Bem-vindo"), mk("p", "lead", pub.p.boasVindas || "Já voltamos. Fique à vontade."))),
    mk("div", "pn-rodapreg", "", mk("span", "", ""), relogio(box))];
}
function relogioTela(pub, slide, box) {
  const prox = proximoCulto(pub.p.cultos);
  return [mk("i", "aurora"), mk("div", "pn-espera grande-relogio", "", relogio(box), ...(prox ? [mk("p", "lead", `Próximo culto: ${prox.nome} · ${quandoTxt(prox)}`)] : []))];
}
function versoTela(pub, slide, box) {
  return pub.p.versiculo?.texto ? [mk("i", "aurora"), ...versoCena(pub)] : aurora(pub, slide, box);
}

export function montarPainel(tipo, pub, slide) {
  if (tipo === "antes") return antes(pub, slide, null);
  const box = mk("div", "pn tela-" + tipo + (["pregacao", "aurora", "relogio", "verso"].includes(tipo) ? " calmo" : ""));
  const partes = { bemvindo, convite, cultos, semana: cultos, eventos, pregacao, obrigado, aurora, relogio: relogioTela, verso: versoTela }[tipo]?.(pub, slide, box) || [];
  box.append(...partes);
  box._ligado = true;
  box._stop = () => clearInterval(box._rel);
  return box;
}
