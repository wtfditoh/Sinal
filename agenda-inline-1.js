import { db } from "./firebase-config.js";
import { collection, doc, onSnapshot, addDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { normalizar, DIAS, ABREV, diasTxt, proxima, horaMin, fmtHora } from "./publica.js";

document.documentElement.classList.add("js");
const $ = (id) => document.getElementById(id);
const el = (tag, props, ...filhos) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos); return e; };
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];


// Cenas animadas dos departamentos: cada card recebe uma composição própria em Canvas.
const cenasDepartamento = (() => {
  const reduzido = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const paletas = {
    jovens: ["#a855f7", "#ec4899", "#7c3aed"],
    "novo-viver": ["#b7f36b", "#39d98a", "#0d805d"],
    senhoras: ["#ffd0e2", "#f6a6c8", "#d88b57"],
    missoes: ["#8cecff", "#2bb6c9", "#f8d58a"],
    familia: ["#ffe3a0", "#f5a84c", "#fff3cf"],
    criancas: ["#9ce7ff", "#f6a8ff", "#ffe58a"],
    geral: ["#c4b5fd", "#8b5cf6", "#67e8f9"]
  };
  const rand = (a, b) => a + Math.random() * (b - a);
  function criar(card, tema) {
    const canvas = document.createElement("canvas");
    canvas.className = "min-cena";
    canvas.setAttribute("aria-hidden", "true");
    card.prepend(canvas);
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;
    const cores = paletas[tema] || paletas.geral;
    const particulas = Array.from({ length: tema === "senhoras" || tema === "familia" ? 22 : 38 }, () => ({
      x: Math.random(), y: Math.random(), r: rand(1, 3.4), v: rand(.000025, .00011), a: rand(.2, .7), fase: rand(0, 6.28), tipo: Math.random()
    }));
    let w = 0, h = 0, dpr = 1, tempo = 0, ultimo = 0, visivel = false, rafId = 0;
    function tamanho() {
      const rect = card.getBoundingClientRect();
      w = Math.max(1, rect.width); h = Math.max(1, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function brilho(x, y, raio, cor, alpha) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, raio);
      g.addColorStop(0, `${cor}${Math.round(alpha * 255).toString(16).padStart(2, "0")}`);
      g.addColorStop(1, `${cor}00`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, raio, 0, Math.PI * 2); ctx.fill();
    }
    function desenhar(t) {
      if (!visivel || !card.isConnected) return;
      const dt = Math.min(40, t - (ultimo || t)); ultimo = t; tempo += dt;
      ctx.clearRect(0, 0, w, h);
      // Luz volumétrica suave, com deslocamento lento para dar profundidade.
      const lx = w * (.76 + Math.sin(tempo * .00016) * .09), ly = h * (.18 + Math.cos(tempo * .00013) * .08);
      brilho(lx, ly, Math.max(w, h) * .72, cores[0], .18);
      if (tema === "jovens") {
        // Feixes de luz diagonais e partículas de energia.
        ctx.save(); ctx.globalCompositeOperation = "screen";
        for (let i = 0; i < 5; i++) {
          const x = ((i * .29 + tempo * .000018) % 1.5) * w - w * .25;
          const g = ctx.createLinearGradient(x, 0, x + w * .35, h);
          g.addColorStop(0, "#ffffff00"); g.addColorStop(.5, `${cores[i % 3]}22`); g.addColorStop(1, "#ffffff00");
          ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + w * .18, 0); ctx.lineTo(x + w * .52, h); ctx.lineTo(x + w * .34, h); ctx.fill();
        }
        ctx.restore();
      } else if (tema === "novo-viver") {
        // Silhuetas de folhas que balançam como brotos ao vento.
        for (let i = 0; i < 7; i++) {
          const x = w * (.12 + i * .14), y = h * (.92 - (i % 3) * .12), sway = Math.sin(tempo * .0007 + i) * 9;
          ctx.save(); ctx.translate(x, y); ctx.rotate(-.65 + Math.sin(tempo * .0005 + i) * .12);
          ctx.fillStyle = `${cores[i % 3]}22`; ctx.beginPath(); ctx.ellipse(sway, -h * .18, 8 + (i % 3) * 3, h * .15, 0, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = `${cores[i % 3]}55`; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(sway, -h * .16, sway, -h * .3); ctx.stroke(); ctx.restore();
        }
      } else if (tema === "senhoras") {
        // Pétalas delicadas girando lentamente.
        particulas.forEach((p, i) => {
          const x = (p.x * w + Math.sin(tempo * .00022 + p.fase) * 16 + w) % w;
          const y = (p.y * h + tempo * p.v * .22) % (h + 12) - 6;
          ctx.save(); ctx.translate(x, y); ctx.rotate(tempo * .00018 + p.fase);
          ctx.fillStyle = `${cores[i % 3]}88`; ctx.beginPath(); ctx.ellipse(0, 0, p.r * 1.3, p.r * 2.6, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
        });
      } else if (tema === "missoes") {
        // Ondas sobrepostas e horizonte luminoso.
        for (let j = 0; j < 4; j++) {
          const base = h * (.66 + j * .085), amp = 5 + j * 2;
          ctx.beginPath(); ctx.moveTo(0, base);
          for (let x = 0; x <= w + 8; x += 8) ctx.lineTo(x, base + Math.sin(x * .018 + tempo * (.00055 + j * .0001) + j) * amp);
          ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fillStyle = `${cores[j % 3]}${j === 0 ? "20" : "12"}`; ctx.fill();
        }
        const horizon = ctx.createLinearGradient(0, h * .48, 0, h * .78); horizon.addColorStop(0, "#fff0"); horizon.addColorStop(1, `${cores[2]}30`); ctx.fillStyle = horizon; ctx.fillRect(0, h * .45, w, h * .4);
      } else if (tema === "familia") {
        // Luz quente de janela e poeira iluminada.
        ctx.save(); ctx.translate(w * .82, h * .2); ctx.rotate(-.35);
        ctx.fillStyle = "#ffe6a018"; ctx.fillRect(-w * .18, -h * .5, w * .36, h * 1.2);
        ctx.strokeStyle = "#fff0c033"; ctx.lineWidth = 2; ctx.strokeRect(-w * .18, -h * .5, w * .36, h * 1.2); ctx.beginPath(); ctx.moveTo(0, -h * .5); ctx.lineTo(0, h * .7); ctx.moveTo(-w * .18, 0); ctx.lineTo(w * .18, 0); ctx.stroke(); ctx.restore();
      } else if (tema === "criancas") {
        // Pequenas estrelas com brilho pulsante e trilhas curvas.
        for (let i = 0; i < 9; i++) {
          const x = w * ((i * .173 + .08) % 1), y = h * ((i * .271 + .12) % .85), pulse = .45 + .45 * Math.sin(tempo * .0012 + i * 2);
          ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4);
          ctx.strokeStyle = `${cores[i % 3]}${Math.round(pulse * 170).toString(16).padStart(2, "0")}`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-5, 0); ctx.lineTo(5, 0); ctx.moveTo(0, -5); ctx.lineTo(0, 5); ctx.stroke(); ctx.restore();
        }
      } else {
        for (let i = 0; i < 3; i++) brilho(w * (.2 + i * .3), h * (.3 + .12 * Math.sin(tempo * .0003 + i)), 45 + i * 15, cores[i], .16);
      }
      if (tema !== "senhoras") {
        particulas.forEach((p, i) => {
          p.y -= p.v * dt * (tema === "novo-viver" ? .55 : 1);
          if (p.y < -.04) { p.y = 1.04; p.x = Math.random(); }
          const x = p.x * w + Math.sin(tempo * .00035 + p.fase) * 7, y = p.y * h;
          brilho(x, y, p.r * (tema === "criancas" ? 2.5 : 2), cores[i % 3], p.a * (tema === "familia" ? .45 : .7));
        });
      }
      if (!reduzido) rafId = requestAnimationFrame(desenhar);
    }
    tamanho();
    const iniciar = () => { if (visivel) return; visivel = true; ultimo = 0; if (!reduzido) raf = requestAnimationFrame(desenhar); else desenhar(performance.now()); };
    const parar = () => { visivel = false; cancelAnimationFrame(rafId); };
    const obs = new IntersectionObserver((entries) => entries.forEach((entry) => entry.isIntersecting ? iniciar() : parar()), { rootMargin: "80px" });
    obs.observe(card);
    const resize = new ResizeObserver(tamanho); resize.observe(card);
  }
  return { criar };
})();

const ICONES = {
  pin: '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
  chat: '<path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 8.5 8.5 0 0 1-3.8-.9L3 21l1.9-5.2A8.4 8.4 0 1 1 21 11.5z"/>',
  link: '<path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/>',
  cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  check: '<path d="M5 12l5 5L20 7"/>', bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0"/>',
  heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>', smile: '<circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01"/>',
  car: '<path d="M5 17h14M3 17v-5l2-5h14l2 5v5M7 17v2M17 17v2"/>', shirt: '<path d="M8 3L3 6l2 4 3-1v12h8V9l3 1 2-4-5-3a4 4 0 0 1-8 0z"/>',
  coffee: '<path d="M5 8h12v6a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5zM17 10h2a2 2 0 0 1 0 4h-2M8 2v3M12 2v3"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 21a7 7 0 0 1 14 0M16 4.5a3.5 3.5 0 0 1 0 7M22 21a7 7 0 0 0-4-6"/>',
};
const ico = (nome) => { const s = el("span"); s.innerHTML = `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICONES[nome]}</svg>`; return s.firstChild; };
const iconeDe = (t) => { t = t.toLowerCase(); return /crian|infantil|kids|filho/.test(t) ? "smile" : /estacion|carro|local|chegar/.test(t) ? "car" : /dura|hor[aá]rio|quanto|tempo/.test(t) ? "clock" : /roupa|vest/.test(t) ? "shirt" : /caf[eé]|lanche|comida/.test(t) ? "coffee" : /grupo|c[eé]lula|jovens|comunh/.test(t) ? "users" : /acolh|recep|bem/.test(t) ? "heart" : "check"; };
const botao = (texto, href, classe = "btn", icone) => el("a", { className: classe, href, rel: "noopener", target: href.startsWith("http") ? "_blank" : "" }, ...(icone ? [ico(icone), " "] : []), texto);
const acao = (texto, icone, onclick, classe = "btn") => el("button", { className: classe, type: "button", onclick }, ico(icone), " ", texto);
const maps = (q) => "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(q);
const seguro = (u) => typeof u === "string" && u.startsWith("https://");

let tToast;
const aviso = (m) => { $("toast").textContent = m; $("toast").hidden = false; clearTimeout(tToast); tToast = setTimeout(() => ($("toast").hidden = true), 2500); };
const copiar = async (t, msg) => { try { await navigator.clipboard.writeText(t); aviso(msg); } catch { aviso("Não foi possível copiar."); } };

const visto = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && (e.target.classList.add("vis"), visto.unobserve(e.target))), { threshold: 0.08 });
document.querySelectorAll("main section").forEach((s) => { s.classList.add("rev"); visto.observe(s); });

let nomeIgreja = "Nossa igreja", semanaDados = [], diaSel = 0, verTudo = false, proxCulto = null;

const periodo = (h) => (h < 12 ? ["Manhã", "m"] : h < 18 ? ["Tarde", "t"] : ["Noite", "n"]);
const minutos = (c) => { const [h, m] = horaMin(c.hora); return h * 60 + m; };
function desenharSemana() {
  const hoje = new Date(), dias = Array.from({ length: 7 }, (_, i) => (hoje.getDay() + i) % 7);
  $("diasTab").replaceChildren(...dias.map((d, i) => el("button", { type: "button", className: "dia-pill" + (i === diaSel ? " on" : "") + (semanaDados.some((c) => c.dias.includes(d)) ? " tem" : ""), role: "tab", ariaSelected: String(i === diaSel),
    onclick: () => { diaSel = i; verTudo = false; desenharSemana(); } }, el("small", { textContent: i === 0 ? "Hoje" : i === 1 ? "Amanhã" : ABREV[d] }), el("b", { textContent: new Date(+hoje + i * 864e5).getDate() }))));
  const card = (c, d, ehProx) => {
    const [per, cor] = periodo(horaMin(c.hora)[0]);
    return el("article", { className: "culto" },
      el("div", { className: "quando " + cor }, el("small", { textContent: per }), el("b", { textContent: fmtHora(c.hora) || "•" })),
      el("div", { className: "info" }, ...(ehProx ? [el("span", { className: "tag", textContent: "Próximo" })] : []),
        el("h3", { textContent: c.nome }), ...(c.detalhes ? [el("p", { textContent: c.detalhes })] : []),
        ...(c.dias.length > 1 ? [el("span", { className: "tag suave", textContent: diasTxt(c.dias) })] : [])));
  };
  const ehProx = (c, d) => proxCulto && proxCulto.nome === c.nome && proxCulto.hora === c.hora && proxCulto.prox.d === d;
  const doDia = semanaDados.filter((c) => c.dias.includes(dias[diaSel])).sort((a, b) => minutos(a) - minutos(b));
  $("semana").hidden = verTudo;
  $("semana").replaceChildren(...(doDia.length ? doDia.map((c) => card(c, dias[diaSel], ehProx(c, dias[diaSel]))) : [el("div", { className: "vazio-dia", textContent: "Sem cultos neste dia. Veja os outros dias acima." })]));
  $("semanaFull").hidden = !verTudo;
  $("semanaFull").replaceChildren(...dias.flatMap((d, i) => {
    const itens = semanaDados.filter((c) => c.dias.includes(d)).sort((a, b) => minutos(a) - minutos(b));
    return itens.length ? [el("h3", { className: "dia-tit", textContent: i === 0 ? `Hoje · ${DIAS[d]}` : i === 1 ? `Amanhã · ${DIAS[d]}` : DIAS[d] }), ...itens.map((c) => el("div", { className: "mini-linha" }, el("b", { textContent: fmtHora(c.hora) }), el("span", { textContent: c.nome }), ...(c.detalhes ? [el("small", { textContent: c.detalhes })] : [])))] : [];
  }));
  $("verSemana").textContent = verTudo ? "Ver um dia de cada vez" : "Ver a semana completa";
  $("verSemana").hidden = !semanaDados.length;
}
$("verSemana").onclick = () => { verTudo = !verTudo; desenharSemana(); };

// Visitante deixa o contato; a liderança vê a lista no SINAL.
$("vEnviar").onclick = async () => {
  const nome = $("vNome").value.trim(), tel = $("vTel").value.trim(), digitos = tel.replace(/\D/g, ""), erro = (m) => { $("vErro").textContent = m; $("vErro").hidden = false; };
  $("vErro").hidden = true;
  if ($("vSite").value) return; // armadilha para robôs
  if (nome.length < 2) return erro("Diga seu nome.");
  if (digitos.length < 10) return erro("Confira o telefone, com DDD.");
  if (!$("vAceite").checked) return erro("Marque a autorização para podermos te chamar.");
  let ult = 0; try { ult = +localStorage.getItem("sinalVisitaEm") || 0; } catch {}
  if (Date.now() - ult < 60000) return erro("Aguarde um minuto para enviar de novo.");
  $("vEnviar").disabled = true;
  try {
    await addDoc(collection(db, "visitas"), { nome, telefone: tel, culto: $("vCulto").value, mensagem: $("vMsg").value.trim(), aceite: true, status: "novo", criadoEm: serverTimestamp() });
    try { localStorage.setItem("sinalVisitaEm", String(Date.now())); } catch {}
    $("visitaCampos").hidden = true; $("visitaOk").hidden = false;
  } catch { erro("Não foi possível enviar agora. Tente de novo em instantes."); $("vEnviar").disabled = false; }
};

// Barra fixa embaixo depois que o topo sai da tela.
new IntersectionObserver(([e]) => { const mostrar = !e.isIntersecting && $("cta").childElementCount > 0; $("cta").hidden = !mostrar; document.body.classList.toggle("com-cta", mostrar); }).observe($("hero"));
onSnapshot(doc(db, "configuracoes", "app"), (s) => {
  const nome = s.data()?.nomeIgreja;
  if (nome) { nomeIgreja = nome; $("nomeIgreja").textContent = $("rodapeNome").textContent = document.title = nome; }
});
$("compartilhar").append(ico("share"), " Compartilhar esta página");
$("compartilhar").onclick = () => navigator.share ? navigator.share({ title: nomeIgreja, text: `Conheça ${nomeIgreja}`, url: location.href }).catch(() => {}) : copiar(location.href, "Link copiado!");
$("zoom").onclick = () => ($("zoom").hidden = true);

function atalhos() {
  const ids = [["cultos", "Cultos"], ["eventos-sec", "Eventos"], ["missao", "Nossa missão"], ["primeira", "Primeira vez"], ["ministerios", "Departamentos"], ["contato", "Visite-nos"]];
  const vis = ids.filter(([id]) => !$(id).hidden);
  $("atalhos").replaceChildren(...vis.map(([id, nome]) => el("a", { href: "#" + id, textContent: nome })));
  $("atalhos").hidden = vis.length < 2;
}
const preencher = (id, secao, itens) => { $(id).replaceChildren(...itens); $(secao).hidden = !itens.length; };

onSnapshot(doc(db, "configuracoes", "publica"), (s) => {
  const p = normalizar(s.data() || {});
  $("boasVindas").textContent = p.boasVindas;
  $("hero").classList.toggle("com-capa", seguro(p.capa));
  if (seguro(p.capa)) $("hero").style.setProperty("--capa", `url(${JSON.stringify(p.capa)})`);
  $("versiculo").hidden = !p.versiculo.texto; $("vTexto").textContent = p.versiculo.texto || ""; $("vRef").textContent = p.versiculo.ref || "";
  $("missao").hidden = !p.missao.trim(); $("missaoTexto").textContent = p.missao.trim();
  preencher("avisos", "secAvisos", p.avisos.map((a) => el("div", { className: "aviso" }, ico("bell"), a)));

  const agora = new Date();
  semanaDados = p.cultos.map((c) => ({ ...c, prox: proxima(c, agora) }));
  const prox = semanaDados.filter((c) => c.prox).sort((a, b) => a.prox.q - b.prox.q)[0];
  proxCulto = prox;
  $("cultos").hidden = !semanaDados.length;
  desenharSemana();
  $("proximo").hidden = !prox;
  if (prox) { $("proxNome").textContent = prox.nome; $("proxQuando").textContent = (prox.prox.falta === 0 ? "Hoje" : prox.prox.falta === 1 ? "Amanhã" : DIAS[prox.prox.d] + (prox.prox.d > 0 && prox.prox.d < 6 ? "-feira" : "")) + (prox.hora ? `, ${fmtHora(prox.hora)}` : ""); }

  // formulário de visitantes
  $("visitar").hidden = !p.visitas;
  $("vCulto").replaceChildren(new Option("Qual culto você pretende vir?", ""), new Option("Ainda não sei", "Ainda não sei"),
    ...semanaDados.filter((c) => c.dias.length).map((c) => new Option(`${diasTxt(c.dias)}, ${fmtHora(c.hora)} · ${c.nome}`, `${diasTxt(c.dias)}, ${fmtHora(c.hora)} · ${c.nome}`)));

  preencher("visitante", "primeira", p.visitante.map((v) => el("div", { className: "cartao" }, el("span", { className: "bola" }, ico(iconeDe(v.titulo + " " + v.texto))), el("div", {}, el("b", { textContent: v.titulo }), ...(v.texto ? [el("p", { textContent: v.texto })] : [])))));
  const pa = p.pastor;
  preencher("pastorCard", "pastor", pa.mensagem || pa.nome ? [
    ...(seguro(pa.foto) ? [el("img", { src: pa.foto, alt: pa.nome, loading: "lazy" })] : []),
    el("div", {}, ...(pa.mensagem ? [el("q", { textContent: pa.mensagem })] : []), ...(pa.nome ? [el("b", { textContent: pa.nome })] : []), ...(pa.cargo ? [el("small", { textContent: pa.cargo })] : []))] : []);
  preencher("minist", "ministerios", p.ministerios.map((m) => {
    const nome = (m.nome || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const automatico = /senhoras|circulo de oracao|mulheres/.test(nome) ? "senhoras" : /novo viver/.test(nome) ? "novo-viver" : /crianca|infantil|kids/.test(nome) ? "criancas" : /jovens|rede teen|adolescentes/.test(nome) ? "jovens" : /miss/.test(nome) ? "missoes" : /famil/.test(nome) ? "familia" : "geral";
    const tema = ["jovens", "novo-viver", "senhoras", "missoes", "familia", "criancas", "geral"].includes(m.tema) ? m.tema : automatico;
    const c = el("div", { className: `min tema-${tema}` });
    cenasDepartamento.criar(c, tema);
    const cab = el("div", { className: "min-cab" });
    if (seguro(m.foto)) cab.append(el("img", { className: "min-logo", src: m.foto, alt: `Logo ${m.nome}`, loading: "lazy" }));
    cab.append(el("b", { textContent: m.nome }));
    c.append(cab, ...(m.descricao ? [el("p", { textContent: m.descricao })] : []), ...(m.quando ? [el("span", { className: "tag", textContent: m.quando })] : []));
    return c;
  }));
  preencher("fotos", "galeria", p.galeria.filter(seguro).map((u) => el("img", { src: u, alt: "Foto da igreja", loading: "lazy", onclick: () => { $("zoom").firstChild.src = u; $("zoom").hidden = false; } })));

  const acoes = [], contato = [], zap = (p.whatsapp || "").replace(/\D/g, "");
  const barra = [];
  if (p.visitas) { acoes.push(botao("Quero visitar", "#visitar", "btn", "heart")); barra.push(botao("Quero visitar", "#visitar", "btn btn-primary")); }
  if (p.endereco) {
    acoes.push(botao("Como chegar", maps(p.endereco), "btn", "pin")); barra.push(botao("Como chegar", maps(p.endereco), p.visitas ? "btn" : "btn btn-primary"));
    contato.push(el("iframe", { className: "mapa", loading: "lazy", title: "Mapa", src: `https://maps.google.com/maps?q=${encodeURIComponent(p.endereco)}&output=embed` }),
      el("div", { className: "linha-v" }, ico("pin"), el("b", { textContent: p.endereco }), botao("Traçar rota", maps(p.endereco))));
  }
  if (zap.length >= 10) {
    const href = `https://wa.me/${zap.length <= 11 ? "55" + zap : zap}?text=${encodeURIComponent("Olá! Vim pela página da igreja.")}`;
    acoes.push(botao("WhatsApp", href, "btn", "chat")); barra.push(botao("WhatsApp", href, "btn"));
    contato.push(el("div", { className: "linha-v" }, ico("chat"), el("b", { textContent: "Tem alguma dúvida? Fale com a gente" }), botao("Conversar", href, "btn wa")));
  }
  for (const l of p.links) if (seguro(l.url)) { contato.push(el("div", { className: "linha-v" }, ico("link"), el("b", { textContent: l.nome }), botao("Abrir", l.url))); if (acoes.length < 3) acoes.push(botao(l.nome, l.url)); }
  $("acoes").replaceChildren(...acoes);
  $("cta").replaceChildren(...barra.slice(0, 3));
  preencher("visita", "contato", contato);
  preencher("pix", "secPix", p.pix.chave ? [el("div", { className: "linha-v" }, ico("heart"), el("div", { style: "flex:1;min-width:160px" }, el("b", { textContent: p.pix.texto || "Dízimos e ofertas (Pix)" }), el("div", { className: "pixc", textContent: p.pix.chave })), acao("Copiar chave", "copy", () => copiar(p.pix.chave, "Chave Pix copiada!")))] : []);
  atalhos();
});

function ics(e) {
  const d = e.quando, p2 = (n) => String(n).padStart(2, "0"), h = (e.horario || "").match(/(\d{1,2})\s*(?:[:h]\s*(\d{2})?)?/);
  const dia = `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}`, fim = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
  const quando = h ? [`DTSTART:${dia}T${p2(h[1])}${p2(h[2] || 0)}00`, `DTEND:${dia}T${p2(Math.min(23, +h[1] + 2))}${p2(h[2] || 0)}00`]
    : [`DTSTART;VALUE=DATE:${dia}`, `DTEND;VALUE=DATE:${fim.getFullYear()}${p2(fim.getMonth() + 1)}${p2(fim.getDate())}`];
  const lim = (t) => (t || "").replace(/[\n,;]/g, " ");
  const txt = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//SINAL//PT", "BEGIN:VEVENT", `UID:${e.id}@sinal`, ...quando, `SUMMARY:${lim(e.nomeFinal)}`, `LOCATION:${lim(e.local)}`, `DESCRIPTION:${lim(e.descricao)}`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  const a = el("a", { href: URL.createObjectURL(new Blob([txt], { type: "text/calendar" })), download: "evento.ics" });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

const fontes = { eventos: [], agenda: [] };
function desenhar() {
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  const vistos = new Set();
  const itens = [...fontes.eventos, ...fontes.agenda]
    .map((e) => ({ ...e, quando: e.data?.toDate?.(), nomeFinal: e.nome || e.titulo || "Evento" }))
    .filter((e) => e.quando >= hoje).sort((a, b) => a.quando - b.quando)
    .filter((e) => { const k = e.nomeFinal.toLowerCase() + e.quando.toDateString(); return !vistos.has(k) && vistos.add(k); });
  $("eventos").replaceChildren(...itens.map((e, i) => {
    const falta = Math.round((e.quando - hoje) / 864e5), temImg = seguro(e.banner);
    const topo = el("div", { className: "ev-topo" + (temImg ? "" : " sem-img") },
      ...(temImg ? [el("img", { src: e.banner, alt: e.nomeFinal, loading: "lazy" })] : [el("div", { className: "grande" }, String(e.quando.getDate()), el("small", { textContent: MESES[e.quando.getMonth()].toUpperCase() }))]),
      ...(temImg ? [el("div", { className: "data" }, el("b", { textContent: e.quando.getDate() }), el("small", { textContent: MESES[e.quando.getMonth()].toUpperCase() }))] : []),
      ...(falta < 15 ? [el("span", { className: "tag", textContent: falta === 0 ? "Hoje!" : falta === 1 ? "Amanhã" : `em ${falta} dias` })] : []));
    const meta = (icone, t) => el("div", { className: "meta" }, ico(icone), t);
    return el("article", { className: "ev" + (i === 0 && itens.length > 1 ? " destaque" : "") }, topo, el("div", { className: "ev-corpo" },
      el("h3", { textContent: e.nomeFinal }),
      meta("cal", e.quando.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" }) + (e.horario ? ` · ${e.horario}` : "")),
      ...(e.local ? [meta("pin", e.local)] : []), ...(e.descricao ? [el("p", { textContent: e.descricao })] : []),
      el("div", { className: "ev-btns" }, ...(e.inscricoesAbertas ? [botao("Fazer inscrição", `inscricao.html?e=${encodeURIComponent(e.id)}`, "btn btn-primary")] : []),
        acao("Salvar na agenda", "cal", () => ics(e)), ...(e.local ? [botao("Como chegar", maps(e.local), "btn", "pin")] : []))));
  }));
  if (!itens.length) $("eventos").replaceChildren(el("div", { className: "empty-state", textContent: "Nenhum evento marcado por enquanto. Volte em breve!" }));
}
for (const nome of Object.keys(fontes)) onSnapshot(collection(db, nome), (s) => { fontes[nome] = s.docs.map((d) => ({ ...d.data(), id: d.id })); desenhar(); });
