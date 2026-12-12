import { db } from "./firebase-config.js";
import { collection, doc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $ = (id) => document.getElementById(id);
const el = (tag, props, ...filhos) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos); return e; };
const linhas = (t) => (t || "").split("\n").map((l) => l.trim()).filter(Boolean);
const partes = (l) => l.split("|").map((x) => x.trim());
const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sab"];
const DIAS_LONGOS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const semAcento = (t) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

// Ícones fixos (texto nosso, nunca do usuário).
const ICONES = {
  pin: '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
  chat: '<path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 8.5 8.5 0 0 1-3.8-.9L3 21l1.9-5.2A8.4 8.4 0 1 1 21 11.5z"/>',
  link: '<path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/>',
  cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  check: '<path d="M5 12l5 5L20 7"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0"/>',
  heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z"/>',
};
const ico = (nome) => { const s = el("span"); s.innerHTML = `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICONES[nome]}</svg>`; return s.firstChild; };
const botao = (texto, href, classe = "btn", icone) => el("a", { className: classe, href, rel: "noopener", target: href.startsWith("http") ? "_blank" : "" }, ...(icone ? [ico(icone), " "] : []), texto);
const acao = (texto, icone, onclick, classe = "btn") => el("button", { className: classe, type: "button", onclick }, ico(icone), " ", texto);
const tile = (a, b) => el("div", { className: "esc-data" }, el("b", { textContent: a }), el("small", { textContent: b }));
const maps = (q) => "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(q);

let tToast;
const aviso = (m) => { $("toast").textContent = m; $("toast").hidden = false; clearTimeout(tToast); tToast = setTimeout(() => ($("toast").hidden = true), 2500); };
const copiar = async (texto, msg) => { try { await navigator.clipboard.writeText(texto); aviso(msg); } catch { aviso("Não foi possível copiar."); } };

let nomeIgreja = "Nossa igreja";
onSnapshot(doc(db, "configuracoes", "app"), (s) => {
  const nome = s.data()?.nomeIgreja;
  if (nome) { nomeIgreja = nome; $("nomeIgreja").textContent = $("rodapeNome").textContent = document.title = nome; }
});
$("compartilhar").append(ico("share"), " Compartilhar esta página");
$("compartilhar").onclick = () => navigator.share
  ? navigator.share({ title: nomeIgreja, text: `Confira a programação de ${nomeIgreja}`, url: location.href }).catch(() => {})
  : copiar(location.href, "Link copiado!");

function atalhos() {
  const ids = [["cultos", "Cultos"], ["eventos-sec", "Eventos"], ["primeira", "Primeira vez"], ["ministerios", "Ministérios"], ["contato", "Contato"]];
  const vis = ids.filter(([id]) => !$(id).hidden);
  $("atalhos").replaceChildren(...vis.map(([id, nome]) => el("a", { href: "#" + id, textContent: nome })));
  $("atalhos").hidden = vis.length < 2;
}

onSnapshot(doc(db, "configuracoes", "publica"), (s) => {
  const p = s.data() || {};
  $("boasVindas").textContent = p.boasVindas || "";
  $("hero").classList.toggle("com-capa", !!p.capa?.startsWith("https://"));
  if (p.capa?.startsWith("https://")) $("hero").style.setProperty("--capa", `url(${JSON.stringify(p.capa)})`);
  const [vt, vr] = partes(p.versiculo || "");
  $("versiculo").hidden = !vt; $("vTexto").textContent = vt || ""; $("vRef").textContent = vr || "";
  const preencher = (id, secao, itens) => { $(id).replaceChildren(...itens); $(secao).hidden = !itens.length; };

  preencher("avisos", "secAvisos", linhas(p.avisos).map((a) => el("div", { className: "aviso" }, ico("bell"), a)));

  // Dia | Horário | Nome | Detalhes
  const agora = new Date();
  const cultos = linhas(p.semana).map((l) => {
    const [dia, hora, nome, ...resto] = partes(l);
    const d = DIAS.indexOf(semAcento(dia || "").slice(0, 3));
    const h = (hora || "").match(/(\d{1,2})\s*(?:[:h]\s*(\d{2})?)?/);
    const c = { d, hora, nome: nome || dia, resto: resto.join(" · "), h: h ? +h[1] : 0, m: h?.[2] ? +h[2] : 0, quando: null, falta: 0 };
    if (d >= 0) {
      const q = new Date(agora); q.setHours(c.h, c.m, 0, 0);
      c.falta = (d - agora.getDay() + 7) % 7;
      if (c.falta === 0 && q < agora) c.falta = 7;
      q.setDate(q.getDate() + c.falta); c.quando = q;
    }
    return c;
  });
  const ordem = cultos.filter((c) => c.quando).sort((a, b) => a.quando - b.quando);
  preencher("semana", "cultos", [...ordem, ...cultos.filter((c) => !c.quando)].map((c) => el("div", { className: "dia" + (c.quando && c.falta === 0 ? " hoje" : "") },
    tile(c.d >= 0 ? DIAS[c.d].toUpperCase().replace("SAB", "SÁB") : "•", c.hora || ""),
    el("div", { className: "grow" }, el("b", { textContent: c.nome }), el("small", { textContent: [c.d >= 0 ? DIAS_LONGOS[c.d] : "", c.hora, c.resto].filter(Boolean).join(" · ") })),
    ...(c.quando && c.falta === 0 ? [el("span", { className: "tag", textContent: "Hoje" })] : []))));
  const prox = ordem[0];
  $("proximo").hidden = !prox;
  if (prox) {
    $("proxNome").textContent = prox.nome;
    const dia = DIAS_LONGOS[prox.d];
    $("proxQuando").textContent = (prox.falta === 0 ? "Hoje" : prox.falta === 1 ? "Amanhã" : dia[0].toUpperCase() + dia.slice(1) + (prox.d > 0 && prox.d < 6 ? "-feira" : "")) + (prox.hora ? `, ${prox.hora}` : "");
  }

  // Título | Texto
  preencher("visitante", "primeira", linhas(p.visitante).map((l) => { const [t, ...r] = partes(l); return el("div", { className: "cartao" }, el("span", { className: "bola" }, ico("check")), el("div", {}, el("b", { textContent: t }), ...(r.length ? [el("p", { textContent: r.join(" | ") })] : []))); }));
  // Nome | Descrição | Quando
  preencher("minist", "ministerios", linhas(p.ministerios).map((l) => { const [n, d, q] = partes(l); return el("div", { className: "min" }, el("b", { textContent: n }), el("p", { textContent: d || "" }), ...(q ? [el("span", { className: "tag", textContent: q })] : [])); }));

  const acoes = [], contato = [];
  const zap = (p.whatsapp || "").replace(/\D/g, "");
  if (zap.length >= 10) {
    const href = `https://wa.me/${zap.length <= 11 ? "55" + zap : zap}?text=${encodeURIComponent("Olá! Vim pela página da igreja.")}`;
    acoes.push(botao("Chamar no WhatsApp", href, "btn", "chat"));
    contato.push(el("div", { className: "linha-v" }, ico("chat"), el("b", { textContent: "Fale conosco pelo WhatsApp" }), botao("Conversar", href, "btn wa")));
  }
  if (p.endereco) {
    acoes.unshift(botao("Como chegar", maps(p.endereco), "btn", "pin"));
    contato.unshift(el("div", { className: "linha-v" }, ico("pin"), el("b", { textContent: p.endereco }), botao("Abrir no mapa", maps(p.endereco))));
  }
  for (const l of linhas(p.links)) {
    const [nome, url] = partes(l);
    if (url?.startsWith("https://")) { contato.push(el("div", { className: "linha-v" }, ico("link"), el("b", { textContent: nome }), botao("Abrir", url))); if (acoes.length < 3) acoes.push(botao(nome, url)); }
  }
  $("acoes").replaceChildren(...acoes);
  preencher("visita", "contato", contato);
  const [chave, desc] = linhas(p.pix);
  preencher("pix", "secPix", chave ? [el("div", { className: "linha-v" }, ico("heart"), el("div", { style: "flex:1;min-width:160px" }, el("b", { textContent: desc || "Dízimos e ofertas (Pix)" }), el("div", { className: "pixc", textContent: chave })), acao("Copiar chave", "copy", () => copiar(chave, "Chave Pix copiada!")))] : []);
  atalhos();
});

function ics(e) {
  const d = e.quando, p2 = (n) => String(n).padStart(2, "0");
  const h = (e.horario || "").match(/(\d{1,2})\s*(?:[:h]\s*(\d{2})?)?/);
  const dia = `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}`;
  const fim = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
  const quando = h
    ? [`DTSTART:${dia}T${p2(h[1])}${p2(h[2] || 0)}00`, `DTEND:${dia}T${p2(Math.min(23, +h[1] + 2))}${p2(h[2] || 0)}00`]
    : [`DTSTART;VALUE=DATE:${dia}`, `DTEND;VALUE=DATE:${fim.getFullYear()}${p2(fim.getMonth() + 1)}${p2(fim.getDate())}`];
  const lim = (t) => (t || "").replace(/[\n,;]/g, " ");
  const txt = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//SINAL//PT", "BEGIN:VEVENT", `UID:${e.id}@sinal`, ...quando, `SUMMARY:${lim(e.nomeFinal)}`, `LOCATION:${lim(e.local)}`, `DESCRIPTION:${lim(e.descricao)}`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const a = el("a", { href: URL.createObjectURL(new Blob([txt], { type: "text/calendar" })), download: "evento.ics" });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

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
    const falta = Math.round((e.quando - hoje) / 864e5);
    const tag = el("span", { className: "tag", textContent: falta === 0 ? "Hoje" : falta === 1 ? "Amanhã" : falta < 15 ? `em ${falta} dias` : "" });
    const capa = e.banner?.startsWith("https://") ? [el("div", { className: "ev-capa" }, el("img", { src: e.banner, alt: e.nomeFinal, loading: "lazy" }), ...(tag.textContent ? [tag] : []))] : [];
    const meta = [e.horario, e.local].filter(Boolean).join(" · ");
    return el("article", { className: "ev" }, ...capa, el("div", { className: "ev-corpo" }, tile(e.quando.getDate(), MESES[e.quando.getMonth()].toUpperCase()),
      el("div", { style: "min-width:0" }, el("h3", { textContent: e.nomeFinal }), ...(!capa.length && tag.textContent ? [tag] : []),
        ...[e.quando.toLocaleDateString("pt-BR", { weekday: "long" }) + (meta ? " · " + meta : ""), e.descricao].filter(Boolean).map((t) => el("p", { textContent: t })),
        el("div", { className: "ev-btns" },
          ...(e.inscricoesAbertas ? [botao("Fazer inscrição", `inscricao.html?e=${encodeURIComponent(e.id)}`, "btn btn-primary")] : []),
          acao("Salvar na agenda", "cal", () => ics(e)),
          ...(e.local ? [botao("Como chegar", maps(e.local), "btn", "pin")] : [])))));
  }));
  if (!itens.length) $("eventos").replaceChildren(el("div", { className: "empty-state", textContent: "Nenhum evento marcado por enquanto. Volte em breve!" }));
}
for (const nome of Object.keys(fontes)) {
  onSnapshot(collection(db, nome), (s) => { fontes[nome] = s.docs.map((d) => ({ ...d.data(), id: d.id })); desenhar(); });
}
