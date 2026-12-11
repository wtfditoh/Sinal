import { db } from "./firebase-config.js";
import { collection, doc, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $ = (id) => document.getElementById(id);
const linhas = (t) => (t || "").split("\n").map((l) => l.trim()).filter(Boolean);
const link = (texto, href) => Object.assign(document.createElement("a"), { textContent: texto, href, rel: "noopener" });

function cartao(titulo, detalhe, imagem, ...links) {
  const a = document.createElement("article");
  a.append(Object.assign(document.createElement("strong"), { textContent: titulo }));
  if (detalhe) a.append(Object.assign(document.createElement("p"), { textContent: detalhe }));
  if (imagem?.startsWith("https://")) a.append(Object.assign(document.createElement("img"), { src: imagem, alt: titulo, loading: "lazy" }));
  a.append(...links);
  return a;
}

onSnapshot(doc(db, "configuracoes", "app"), (s) => {
  if (s.data()?.nomeIgreja) $("nomeIgreja").textContent = document.title = s.data().nomeIgreja;
});

onSnapshot(doc(db, "configuracoes", "publica"), (s) => {
  const p = s.data() || {};
  $("boasVindas").textContent = p.boasVindas || "";
  const preencher = (id, secao, itens) => { $(id).replaceChildren(...itens); $(secao).hidden = !itens.length; };
  preencher("avisos", "secAvisos", linhas(p.avisos).map((a) => cartao(a)));
  // formato: Dia | Horário | Nome | Detalhes
  preencher("semana", "secSemana", linhas(p.semana).map((l) => {
    const [dia, hora, nome, ...resto] = l.split("|").map((x) => x.trim());
    return cartao(nome || dia, [nome && dia, hora, ...resto].filter(Boolean).join(", "));
  }));
  const visita = [];
  if (p.endereco) visita.push(cartao(p.endereco, "", "", link("Abrir no mapa", "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(p.endereco))));
  for (const l of linhas(p.links)) {
    const [nome, url] = l.split("|").map((x) => x.trim());
    if (url?.startsWith("https://")) visita.push(cartao("", "", "", link(nome, url)));
  }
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
    .filter((e) => {
      const k = e.nomeFinal.toLowerCase() + e.quando.toDateString();
      return !vistos.has(k) && vistos.add(k);
    });
  $("eventos").replaceChildren(...itens.map((e) => cartao(
    e.nomeFinal,
    [e.quando.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" }), e.horario, e.local, e.descricao].filter(Boolean).join("\n"),
    e.banner,
    ...(e.inscricoesAbertas ? [link("Fazer inscrição", `inscricao.html?e=${encodeURIComponent(e.id)}`)] : []),
  )));
  if (!itens.length) $("eventos").textContent = "Nenhum evento marcado por enquanto.";
}
for (const nome of Object.keys(fontes)) {
  onSnapshot(collection(db, nome), (s) => {
    fontes[nome] = s.docs.map((d) => ({ ...d.data(), id: d.id }));
    desenhar();
  });
}
