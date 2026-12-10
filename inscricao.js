import { db } from "./firebase-config.js";
import { corDeImg } from "./cor-capa.js";
import { doc, getDoc, writeBatch, serverTimestamp, increment } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $ = (id) => document.getElementById(id);
const eventoId = new URLSearchParams(location.search).get("e");
const MAX = 10; // limite por pedido (regra do Firestore)
const brl = (n) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const esc = (s) => { const d = document.createElement("div"); d.textContent = s ?? ""; return d.innerHTML.replace(/"/g, "&quot;").replace(/'/g, "&#39;"); };
let ev = null, ocupadas = 0, ingressos = [], qtd = [], inicio = null, aberto = false, timer = null;

// A página inteira usa a identidade cromática salva no evento. Se não houver
// cor salva, usa a cor do cartaz; se a imagem não puder ser lida, usa o nome.
function corFallback(nome) {
  let h = 0;
  for (const ch of String(nome || "SINAL")) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return { h, s: 62 };
}
function aplicarTema(cor) {
  if (!cor || !Number.isFinite(Number(cor.h))) return;
  const h = ((Number(cor.h) % 360) + 360) % 360;
  const s = Math.min(85, Math.max(45, Number(cor.s) || 62));
  const root = document.documentElement;
  root.style.setProperty("--p", `hsl(${h} ${s}% 52%)`);
  root.style.setProperty("--p2", `hsl(${(h + 22) % 360} ${Math.min(90, s + 8)}% 62%)`);
  root.style.setProperty("--event-h", h);
  root.style.setProperty("--event-s", `${s}%`);
}
function extrairTemaDoBanner(url) {
  if (!url) return;
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.onload = () => {
    try { const cor = corDeImg(img); if (cor) aplicarTema(cor); }
    catch { /* mantém a cor de fallback */ }
  };
  img.onerror = () => { /* mantém a cor de fallback */ };
  img.src = url;
}

function erroTela(t, m) { $("carregando").hidden = true; $("erro").hidden = false; $("erro").querySelector("h1").textContent = t; $("erroTexto").textContent = m; }
function dataInicio(e) { const d = e.data.toDate(); const m = /^(\d{1,2})[:h](\d{2})?/.exec(e.horario || ""); if (m) d.setHours(+m[1], +(m[2] || 0), 0, 0); return d; }
const pad = (n) => String(n).padStart(2, "0");
const fmtCal = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
const total = () => ingressos.reduce((s, t, i) => s + t.preco * qtd[i], 0);
const pessoas = () => qtd.reduce((a, b) => a + b, 0);
function normalizarTelefone(valor) {
  let d = String(valor || "").replace(/\D/g, "");
  if (d.startsWith("55") && d.length >= 12) d = d.slice(2);
  return d;
}
function gerarCodigoRecuperacao() {
  const alfabeto = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return [...bytes].map(b => alfabeto[b % alfabeto.length]).join("").replace(/(.{4})/, "$1-");
}
async function hashTexto(valor) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(valor)));
  return [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, "0")).join("");
}

async function criarCredencialIngresso() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const token = [...bytes].map(b => b.toString(16).padStart(2, "0")).join("");
  const ticketId = [...crypto.getRandomValues(new Uint8Array(18))].map(b => b.toString(16).padStart(2, "0")).join("");
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return { token, ticketId, hash: [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, "0")).join("") };
}

async function carregar() {
  if (!eventoId) return erroTela("Link incompleto", "Peça o link de inscrição de novo para quem te enviou.");
  try {
    const s = await getDoc(doc(db, "eventos", eventoId));
    if (!s.exists()) return erroTela("Evento não encontrado", "Esse evento pode ter sido removido.");
    ev = s.data();
    try { const c = await getDoc(doc(db, "eventos", eventoId, "contagem", "total")); ocupadas = c.exists() ? c.data().n : 0; } catch { ocupadas = 0; }
  } catch { return erroTela("Sem conexão", "Não deu pra carregar agora. Tente de novo em instantes."); }
  desenhar();
}

function desenhar() {
  $("blRecuperar").hidden = !ev.controleEntrada;
  inicio = dataInicio(ev);
  $("carregando").hidden = true; $("evento").hidden = false;
  document.title = `${ev.nome} · Inscrição`;
  $("evNome").textContent = ev.nome;
  const dia = inicio.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  $("evQuando").textContent = "📅 " + dia.charAt(0).toUpperCase() + dia.slice(1) + (ev.horario ? ` · ${ev.horario}` : "");
  if (ev.local) $("evLocal").textContent = "📍 " + ev.local;
  if (ev.descricao) $("evDesc").textContent = ev.descricao; else $("evDesc").hidden = true;
  const imagensGaleria = [...new Set((ev.galeria || []).filter(Boolean))].slice(0, 12);
  if (imagensGaleria.length) {
    $("evGaleria").innerHTML = imagensGaleria.map((url, i) => `<img src="${esc(url)}" alt="Imagem ${i + 1} do evento" loading="lazy">`).join("");
    $("blGaleria").hidden = false;
  }
  if (ev.camisa) { $("evCamisa").src = ev.camisa; $("blCamisa").hidden = false; }
  if (ev.avisos?.length) {
    $("evAvisos").innerHTML = ev.avisos.slice(0, 20).map(aviso => `<div class="aviso-item"><span aria-hidden="true">✦</span><p>${esc(aviso)}</p></div>`).join("");
    $("blAvisos").hidden = false;
  }
  // Prioridade: cor salva junto ao cartaz > extração do cartaz > nome do evento.
  aplicarTema(ev.corCapa || corFallback(ev.nome));
  if (ev.banner) {
    $("capa").src = ev.banner;
    $("capa").hidden = false;
    if (!ev.corCapa) extrairTemaDoBanner(ev.banner);
  }

  ingressos = (ev.ingressos && ev.ingressos.length ? ev.ingressos : [{ nome: "Inscrição", preco: 0 }]).map((t) => ({ nome: t.nome || "Ingresso", preco: Number(t.preco) || 0, vagas: t.vagas || null }));
  qtd = ingressos.map(() => 0);
  const livres = ev.vagas ? Math.max(0, ev.vagas - ocupadas) : Infinity;
  const passou = inicio < new Date(Date.now() - 6 * 3600 * 1000);
  const motivo = !ev.inscricoesAbertas ? "As inscrições deste evento não estão abertas." : passou ? "Este evento já aconteceu." : livres <= 0 ? "As vagas acabaram. Fale com a equipe para entrar na lista de espera." : "";
  aberto = !motivo;
  $("chipStatus").textContent = !aberto ? "Inscrições encerradas" : Number.isFinite(livres) ? `${livres} vagas disponíveis` : "Inscrições abertas";

  if (!aberto) { $("fechado").textContent = motivo; $("fechado").hidden = false; }
  else {
    $("topCta").hidden = false;
    $("listaIngressos").innerHTML = ingressos.map((t, i) => `<div class="tk"><div><h3>${esc(t.nome)}</h3><div class="pr">${t.preco ? `<small>R$</small>${t.preco.toFixed(2).replace(".", ",")}` : "Grátis"}</div>${t.vagas ? `<span class="vg">${t.vagas} vagas</span>` : ""}</div><div class="qty"><button type="button" data-q="${i}" data-d="-1" aria-label="Menos">−</button><b id="q${i}">0</b><button type="button" data-q="${i}" data-d="1" aria-label="Mais">+</button></div></div>`).join("");
    $("listaIngressos").addEventListener("click", (e) => {
      const b = e.target.closest("[data-q]"); if (!b) return;
      const i = +b.dataset.q, d = +b.dataset.d, novo = qtd[i] + d;
      if (novo < 0 || pessoas() + d > Math.min(MAX, livres) ) return;
      qtd[i] = novo; $("q" + i).textContent = novo; barra();
    });
    $("barra").hidden = false;
  }
  if (inicio > new Date()) { $("contagem").hidden = false; relogio(); timer = setInterval(relogio, 1000); }

  if (ev.programacao?.length) {
    const grupos = {}; ev.programacao.forEach((p) => (grupos[p.dia || "Programação"] ||= []).push(p));
    $("prog").innerHTML = Object.entries(grupos).map(([d, l], k) => `<details ${k === 0 ? "open" : ""}><summary>${esc(d)}<small>${l.length} sessão(ões)</small></summary><div>${l.map((p) => `<div class="sessao"><b>${esc(p.hora)}</b><span>${esc(p.titulo)}</span></div>`).join("")}</div></details>`).join("");
    $("blProg").hidden = false;
  }
  const end = ev.endereco || ev.local;
  if (end) { $("endTxt").textContent = end; $("btnRota").href = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(end); $("blLocal").hidden = false; }
  if (ev.faq?.length) { $("faq").innerHTML = ev.faq.map((f) => `<details><summary>${esc(f.p)}</summary><div>${esc(f.r)}</div></details>`).join(""); $("blFaq").hidden = false; }
  if (ev.whatsapp) { $("btnSuporte").href = `https://wa.me/55${ev.whatsapp}?text=${encodeURIComponent("Olá! Tenho uma dúvida sobre: " + ev.nome)}`; $("blZap").hidden = false; }
}

function relogio() {
  const s = Math.max(0, Math.floor((inicio - Date.now()) / 1000));
  $("cD").textContent = pad(Math.floor(s / 86400)); $("cH").textContent = pad(Math.floor(s % 86400 / 3600)); $("cM").textContent = pad(Math.floor(s % 3600 / 60)); $("cS").textContent = pad(s % 60);
}

let passo = "ingressos";
function ir(p) {
  passo = p;
  ["ingressos", "identificacao", "pagamento"].forEach((id) => { $(id).hidden = id !== p; });
  $("contagem").hidden = p !== "ingressos" || inicio < new Date();
  barra(); window.scrollTo({ top: 0, behavior: "smooth" });
}
function barra() {
  const n = pessoas(); $("barQtd").textContent = `${n} ${n === 1 ? "item selecionado" : "itens selecionados"}`; $("barTotal").textContent = brl(total());
  $("barra").hidden = !aberto || passo === "pagamento";
  $("barBtn").disabled = n === 0; $("barBtn").textContent = passo === "ingressos" ? "Continuar →" : (total() > 0 ? "Pagamento →" : "Concluir →");
}
document.querySelectorAll("[data-voltar]").forEach((b) => b.addEventListener("click", () => ir(b.dataset.voltar)));
$("btnRecuperar").addEventListener("click", recuperarIngressos);

$("barBtn").addEventListener("click", () => {
  if (passo === "ingressos") { montarForm(); ir("identificacao"); }
  else if (passo === "identificacao") { if (validar()) { if (total() > 0) montarPagamento(); else return concluir(); ir("pagamento"); } }
});

let lista = [];
function montarForm() {
  lista = []; ingressos.forEach((t, i) => { for (let k = 0; k < qtd[i]; k++) lista.push(t); });
  const tamanhos = Array.isArray(ev.tamanhosCamisa) ? ev.tamanhosCamisa.filter(Boolean) : [];
  const ofereceCamisa = tamanhos.length > 0;
  $("participantes").innerHTML = lista.map((t, n) => `<div class="part"><h3>${n + 1}. ${esc(t.nome)}</h3>
<label>Nome completo</label><input data-f="nome" autocomplete="${n ? "off" : "name"}" maxlength="80" required/>
<label>WhatsApp</label><input data-f="tel" inputmode="tel" autocomplete="${n ? "off" : "tel"}" maxlength="20" placeholder="(84) 90000-0000" required/>
<label>E-mail <small>(opcional)</small></label><input data-f="email" type="email" maxlength="120" />
${ofereceCamisa ? `<label>Tamanho da camisa <small>(obrigatório)</small></label><select data-f="tamanhoCamisa" required><option value="">Selecione seu tamanho</option>${tamanhos.map(tam => `<option value="${esc(tam)}">${esc(tam)}</option>`).join("")}</select><small class="campo-ajuda">Escolha o tamanho disponível para este evento.</small>` : ""}
<label>Observação <small>(opcional)</small></label><input data-f="obs" maxlength="120" placeholder="Alguma informação adicional"/></div>`).join("");
}
function lerForm() { return [...document.querySelectorAll(".part")].map((p, n) => { const g = (f) => p.querySelector(`[data-f=${f}]`)?.value.trim() || ""; return { nome: g("nome"), tel: g("tel"), email: g("email"), obs: g("obs"), tamanhoCamisa: g("tamanhoCamisa") || null, ing: lista[n] }; }); }
function validar() {
  const e = $("formErro"); e.textContent = "";
  const ps = lerForm();
  for (let i = 0; i < ps.length; i++) {
    if (ps[i].nome.length < 2) return (e.textContent = `Participante ${i + 1}: digite o nome completo.`, false);
    const d = ps[i].tel.replace(/\D/g, ""); if (d.length < 10 || d.length > 13) return (e.textContent = `Participante ${i + 1}: WhatsApp inválido (com DDD).`, false);
    if (Array.isArray(ev.tamanhosCamisa) && ev.tamanhosCamisa.length && !ps[i].tamanhoCamisa) return (e.textContent = `Participante ${i + 1}: selecione o tamanho da camisa.`, false);
  }
  return true;
}

function pixCampo(id, valor) {
  const v = String(valor ?? "");
  return String(id).padStart(2, "0") + String(v.length).padStart(2, "0") + v;
}
function crc16Pix(texto) {
  let crc = 0xFFFF;
  for (let i = 0; i < texto.length; i++) {
    crc ^= texto.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xFFFF : (crc << 1) & 0xFFFF;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}
function textoPix(valor, limite) {
  return String(valor || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9 ]/g, "").trim().toUpperCase().replace(/\s+/g, " ").slice(0, limite);
}
function normalizarChavePix(valor) {
  const original = String(valor || "").trim();
  if (!original) return "";

  // CPF/CNPJ: aceita pontuação visual, mas envia somente os números.
  const digitos = original.replace(/\D/g, "");
  if (/^\d{14}$/.test(digitos)) return digitos;
  if (/^\d{11}$/.test(digitos)) {
    const nums = [...digitos].map(Number);
    const calcula = (base, pesos) => {
      const soma = base.reduce((total, n, i) => total + n * pesos[i], 0);
      const resto = soma % 11;
      return resto < 2 ? 0 : 11 - resto;
    };
    const cpfValido = !/^([0-9])\1{10}$/.test(digitos) &&
      calcula(nums.slice(0, 9), [10,9,8,7,6,5,4,3,2]) === nums[9] &&
      calcula(nums.slice(0, 10), [11,10,9,8,7,6,5,4,3,2]) === nums[10];
    if (cpfValido) return digitos;
  }

  // Telefone Pix deve usar o padrão internacional (+55 + DDD + número).
  // Também aceita o número nacional sem código do país quando não for um CPF válido.
  if (/^\+?55\d{10,11}$/.test(original.replace(/[\s().-]/g, ""))) {
    const n = original.replace(/[^\d]/g, "");
    return "+" + (n.startsWith("55") ? n : "55" + n);
  }
  if (/^\d{10,11}$/.test(digitos)) return "+55" + digitos;

  // E-mail: remove espaços acidentais e padroniza maiúsculas/minúsculas.
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(original)) return original.toLowerCase();

  // Chave aleatória (EVP): mantém o UUID, sem alterar seu conteúdo.
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(original)) return original.toLowerCase();

  // Não modifica chaves desconhecidas: evita transformar uma chave válida em outra.
  return original;
}

function gerarPixCopiaECola(chave, nome, cidade, valor) {
  const chaveOk = normalizarChavePix(chave);
  const nomeOk = textoPix(nome, 25), cidadeOk = textoPix(cidade, 15);
  if (!chaveOk || chaveOk.length > 77 || !nomeOk || !cidadeOk || !Number.isFinite(Number(valor)) || Number(valor) <= 0) return null;
  const merchantInfo = pixCampo(0, "BR.GOV.BCB.PIX") + pixCampo(1, chaveOk);
  const merchant = pixCampo(26, merchantInfo);
  let payload = pixCampo(0, "01") + pixCampo(1, "11") + merchant + pixCampo(52, "0000") + pixCampo(53, "986") + pixCampo(54, Number(valor).toFixed(2)) + pixCampo(58, "BR") + pixCampo(59, nomeOk) + pixCampo(60, cidadeOk) + pixCampo(62, pixCampo(5, "***")) + "6304";
  return payload + crc16Pix(payload);
}

function montarPagamento() {
  const linhas = ingressos.map((t, i) => qtd[i] ? `<div><span>${qtd[i]}x ${esc(t.nome)}</span><span>${brl(t.preco * qtd[i])}</span></div>` : "").join("");
  $("resumo").innerHTML = `<h3 style="margin:0 0 8px">Resumo do pedido</h3>${linhas}<div class="tot"><span>Total a pagar</span><span>${brl(total())}</span></div>`;
  const pixPayload = ev.pix ? gerarPixCopiaECola(ev.pix, ev.pixNome, ev.pixCidade, total()) : null;
  const qrPixUrl = pixPayload ? `https://api.qrserver.com/v1/create-qr-code/?size=260x260&margin=12&data=${encodeURIComponent(pixPayload)}` : "";
  $("boxPix").innerHTML = ev.pix
    ? `<h3 style="margin:0">Pagamento via Pix</h3><p>Escaneie o QR Code ou copie o código Pix. O valor já está preenchido: <b>${brl(total())}</b>. Sua inscrição ficará aguardando a confirmação da equipe.</p>${pixPayload ? `<div class="pix-qr-wrap"><img class="pix-qr" src="${qrPixUrl}" alt="QR Code Pix no valor de ${brl(total())}"/><span>PIX · ${brl(total())}</span></div><label class="pix-copy-label" for="pixCopiaCola">Pix copia e cola</label><textarea id="pixCopiaCola" readonly rows="4">${esc(pixPayload)}</textarea><button class="btn sec" id="pixCopiar" type="button" style="width:100%">Copiar código Pix</button>` : `<p class="pix-config-alert">Para gerar o QR Code com valor, o organizador precisa preencher o nome do titular e a cidade no cadastro do evento. Por enquanto, você pode copiar a chave Pix.</p><code id="pixChave">${esc(ev.pix)}</code><button class="btn sec" id="pixCopiarChave" type="button" style="width:100%">Copiar chave Pix</button>`}<button class="btn" id="pixOk" type="button" style="width:100%;margin-top:12px">Já paguei — concluir inscrição</button>`
    : `<p>O pagamento deste evento é combinado com a equipe. Conclua para reservar sua vaga e fale com a organização pelo WhatsApp.</p><button class="btn" id="pixOk" type="button" style="width:100%;margin-top:12px">Concluir inscrição</button>`;
  $("pixOk").addEventListener("click", concluir);
  $("pixCopiar")?.addEventListener("click", async (e) => { try { await navigator.clipboard.writeText(pixPayload); e.target.textContent = "Código Pix copiado ✓"; } catch { $("pixCopiaCola").focus(); $("pixCopiaCola").select(); alert("Copie o código Pix selecionado."); } });
  $("pixCopiarChave")?.addEventListener("click", async (e) => { try { await navigator.clipboard.writeText(ev.pix); e.target.textContent = "Chave copiada ✓"; } catch { prompt("Copie a chave Pix:", ev.pix); } });
}

async function concluir() {
  const err = total() > 0 ? $("pagErro") : $("formErro"); err.textContent = "";
  const ps = lerForm(), n = ps.length, valorTotal = total();
  const btn = $("pixOk") || $("barBtn"); btn.disabled = true;
  try {
    const refC = doc(db, "eventos", eventoId, "contagem", "total");
    const existe = (await getDoc(refC)).exists();
    const b = writeBatch(db), pedido = Date.now().toString(36);
    const linksIngressos = [];
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      const dig = p.tel.replace(/\D/g, "");
      const idInscricao = i === 0 ? dig : `${dig}-${pedido}-${i}`;
      const credencial = ev.controleEntrada ? await criarCredencialIngresso() : null;
      const codigoRecuperacao = credencial ? gerarCodigoRecuperacao() : null;
      if (credencial) linksIngressos.push({ nome: p.nome, telefone: p.tel, codigo: codigoRecuperacao, token: credencial.token, url: `${location.origin}/ingresso.html?e=${encodeURIComponent(eventoId)}&t=${credencial.token}` });
      b.set(doc(db, "eventos", eventoId, "inscricoes", idInscricao), { nome: p.nome, telefone: p.tel, telefoneNormalizado: normalizarTelefone(p.tel), acompanhantes: 0, obs: p.obs || null, email: p.email || null, tamanhoCamisa: p.tamanhoCamisa || null, ingresso: p.ing.nome, valor: p.ing.preco, status: valorTotal > 0 ? "aguardando pagamento" : "confirmado", ...(credencial ? { ticketTokenHash: credencial.hash, ticketId: credencial.ticketId, recoveryCodeHash: await hashTexto(codigoRecuperacao.replace("-", "")) } : {}), pedido, criadoEm: serverTimestamp() });
    }
    if (existe) b.update(refC, { n: increment(n) }); else b.set(refC, { n });
    await b.commit();
    for (const item of linksIngressos) {
      try {
        const resposta = await fetch("/.netlify/functions/criar-link-ingresso", { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({ eventoId, token:item.token }) });
        const dados = await resposta.json().catch(()=>({}));
        if (resposta.ok && dados.ok && dados.url) item.url = dados.url;
      } catch (erro) { console.warn("Não foi possível encurtar o link do ingresso; mantendo link completo.", erro); }
      delete item.token;
    }
    sucesso(ps[0].nome, n, valorTotal, linksIngressos);
  } catch (e) {
    btn.disabled = false;
    err.textContent = e?.code === "permission-denied" ? "Não foi possível concluir. Algum WhatsApp já pode estar inscrito, ou as vagas acabaram." : "Falha de conexão. Tente de novo.";
  }
}

function sucesso(nome, n, valor, linksIngressos = []) {
  clearInterval(timer);
  ["ingressos", "identificacao", "pagamento", "contagem", "barra"].forEach((id) => { $(id).hidden = true; });
  $("sucesso").hidden = false;
  $("sucTitulo").textContent = valor > 0 ? "Quase lá!" : "Inscrição confirmada!";
  $("sucTexto").textContent = `${nome.split(" ")[0]}, ${n > 1 ? `reservamos ${n} lugares` : "seu lugar está reservado"}.` + (valor > 0 ? " Assim que a equipe conferir o Pix, sua inscrição é confirmada." : " Te esperamos lá!") + (ev.controleEntrada ? (valor > 0 ? " Após a confirmação do pagamento, seu ingresso ficará disponível neste link." : " Seu ingresso com QR Code já está disponível abaixo.") : "");
  const areaIngresso = $("areaComprovante");
  if (ev.controleEntrada && areaIngresso) {
    areaIngresso.hidden = false;
    areaIngresso.innerHTML = `<h3>Suporte e comprovante</h3><div class="comprovante-grid"><div class="comprovante-card"><h4>▤ Gerar comprovante</h4><p>${valor > 0 ? "Após a confirmação do pagamento, gere e baixe seu ingresso." : "Baixe seu comprovante de inscrição com QR Code."}</p>` + linksIngressos.map((item, i) => `<div class="ticket-link-item"><b>${esc(item.nome)}</b><p class="codigo-recuperacao">WhatsApp: ${esc(item.telefone)}<br/>Código de recuperação<strong>${esc(item.codigo)}</strong><button class=\"cod-copiar\" type=\"button\" data-copy-code=\"${esc(item.codigo)}\">Copiar código</button></p>${valor > 0 ? `<span class="status-pendente">Disponível após a confirmação do pagamento</span>` : `<a class="btn" href="${esc(item.url)}" target="_blank" rel="noopener">Gerar comprovante</a>`}<button class="btn sec" type="button" data-copy-ticket="${i}">Copiar link do ingresso</button></div>`).join("") + `</div>${ev.whatsapp ? `<div class="comprovante-card suporte-card"><h4>◉ Falar no WhatsApp</h4><p>Tire dúvidas sobre sua inscrição com a equipe do evento.</p><a class="btn" href="https://wa.me/55${encodeURIComponent(ev.whatsapp)}?text=${encodeURIComponent("Olá! Tenho uma dúvida sobre minha inscrição em " + ev.nome)}" target="_blank" rel="noopener">Iniciar conversa</a></div>` : ""}</div>`;
    areaIngresso.querySelectorAll("[data-copy-code]").forEach(b => b.addEventListener("click", async () => { try { await navigator.clipboard.writeText(b.dataset.copyCode); b.textContent = "Código copiado ✓"; } catch { prompt("Copie o código:", b.dataset.copyCode); } }));
    areaIngresso.querySelectorAll("[data-copy-ticket]").forEach(btn => btn.addEventListener("click", async () => { const item = linksIngressos[Number(btn.dataset.copyTicket)]; try { await navigator.clipboard.writeText(item.url); btn.textContent = "Link copiado ✓"; } catch { prompt("Copie seu link individual:", item.url); } }));
  }
  const fim = new Date(inicio.getTime() + 2 * 3600 * 1000);
  $("btnAgenda").href = "https://calendar.google.com/calendar/render?action=TEMPLATE" + `&text=${encodeURIComponent(ev.nome)}&dates=${fmtCal(inicio)}/${fmtCal(fim)}` + `&location=${encodeURIComponent(ev.endereco || ev.local || "")}&details=${encodeURIComponent(ev.descricao || "")}`;
  const linkCompartilhavel = `${location.origin}/evento/${encodeURIComponent(eventoId)}`;
  $("btnZap").href = "https://wa.me/?text=" + encodeURIComponent(`Bora? ${ev.nome} — faça sua inscrição: ${linkCompartilhavel}`);
  if (valor > 0 && ev.whatsapp) {
    const a = document.createElement("a"); a.className = "btn zap"; a.target = "_blank"; a.rel = "noopener"; a.style.marginTop = "10px"; a.textContent = "Enviar comprovante no WhatsApp";
    a.href = `https://wa.me/55${ev.whatsapp}?text=${encodeURIComponent(`Olá! Segue o comprovante da inscrição de ${nome} em ${ev.nome} (${brl(valor)}).`)}`;
    $("sucesso").insertBefore(a, $("btnAgenda"));
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
}
async function recuperarIngressos() {
  const telefone = normalizarTelefone($("recTelefone").value);
  const codigo = $("recCodigo").value.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const erro = $("recErro"), resultado = $("recResultado"), btn = $("btnRecuperar");
  erro.textContent = ""; resultado.hidden = true; resultado.innerHTML = "";
  if (telefone.length < 10 || telefone.length > 13 || codigo.length !== 8) {
    erro.textContent = "Confira o WhatsApp e o código de recuperação."; return;
  }
  btn.disabled = true; btn.textContent = "Buscando…";
  try {
    const resposta = await fetch("/.netlify/functions/recuperar-ingressos", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ eventoId, telefone, codigo })
    });
    const dados = await resposta.json();
    if (!resposta.ok) throw new Error(dados.erro || "Não foi possível recuperar agora.");
    resultado.hidden = false;
    resultado.innerHTML = dados.ingressos.map(item => `<div class="ticket-link-item"><b>${esc(item.nome)}</b><a class="btn" href="${esc(item.url)}" target="_blank" rel="noopener">Abrir comprovante</a></div>`).join("");
  } catch (e) { erro.textContent = e.message || "Não foi possível recuperar. Confira os dados e tente novamente."; }
  finally { btn.disabled = false; btn.textContent = "Recuperar ingresso"; }
}

carregar();
