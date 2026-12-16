import { db } from "./firebase-config.js";
import { corDeImg } from "./cor-capa.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $ = (id) => document.getElementById(id);
const eventoId = new URLSearchParams(location.search).get("e");
const MAX = 10; // limite por pedido (regra do Firestore)
const brl = (n) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const esc = (s) => { const d = document.createElement("div"); d.textContent = s ?? ""; return d.innerHTML.replace(/"/g, "&quot;").replace(/'/g, "&#39;"); };
let ev = null, ocupadas = 0, ingressos = [], qtd = [], produtos = [], inicio = null, aberto = false, timer = null;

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
    catch {}
  };
  img.onerror = () => {};
  img.src = url;
}

function normalizarSaboresProduto(prod) {
  const estoqueTotal = prod.estoque == null ? null : Math.max(0, Math.floor(Number(prod.estoque) || 0));
  if (Array.isArray(prod.saboresEstoque) && prod.saboresEstoque.length) {
    return prod.saboresEstoque.map(item => {
      const nome = String(item?.nome ?? item?.sabor ?? "").trim();
      const rawQtd = item?.estoque ?? item?.quantidade ?? item?.disponivel;
      const temLimiteSabor = rawQtd !== "" && rawQtd != null && Number.isFinite(Number(rawQtd));
      const limiteSabor = temLimiteSabor ? Math.max(0, Math.floor(Number(rawQtd))) : null;
      const limiteEfetivo = limiteSabor != null && estoqueTotal != null
        ? Math.min(limiteSabor, estoqueTotal)
        : (limiteSabor != null ? limiteSabor : estoqueTotal);
      return { nome, limite: limiteEfetivo, temLimiteProprio: limiteSabor != null };
    }).filter(x => x.nome);
  }
  const listaBruta = Array.isArray(prod.sabores) ? prod.sabores : [];
  return listaBruta.map(raw => {
    const txt = String(raw ?? "").trim();
    const match = txt.match(/^(.+?)\s*[:|]\s*(\d+)\s*$/);
    if (match) {
      const lim = Math.max(0, parseInt(match[2], 10));
      const limiteEfetivo = estoqueTotal != null ? Math.min(lim, estoqueTotal) : lim;
      return { nome: match[1].trim(), limite: limiteEfetivo, temLimiteProprio: true };
    }
    return { nome: txt, limite: estoqueTotal, temLimiteProprio: false };
  }).filter(x => x.nome);
}

function erroTela(t, m) { $("carregando").hidden = true; $("erro").hidden = false; $("erro").querySelector("h1").textContent = t; $("erroTexto").textContent = m; }
function dataInicio(e) {
  if (!e?.data?.toDate) return new Date();
  const d = e.data.toDate();
  const m = /^(\d{1,2})[:h](\d{2})?/.exec(e.horario || "");
  if (m) d.setHours(+m[1], +(m[2] || 0), 0, 0);
  return d;
}
const pad = (n) => String(n).padStart(2, "0");
const fmtCal = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
const total = () => ingressos.reduce((s, t, i) => s + t.preco * qtd[i], 0);
const pessoas = () => qtd.reduce((a, b, i) => a + (ingressos[i]?.tipo === "produto" ? 0 : b), 0);
const totalRegistrosPedido = () => qtd.reduce((a,b,i) => a + (ingressos[i]?.tipo === "produto" ? (b > 0 ? 1 : 0) : b), 0);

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

function limiteMaximoOpcaoCantina(indice) {
  const item = ingressos[indice];
  if (!item) return 0;
  const prod = produtos.find(p => String(p.id) === String(item.produtoId));
  const estoqueGeral = prod?.estoque == null ? null : Math.max(0, Math.floor(Number(prod.estoque) || 0));
  const limiteSabor = item.vagas == null ? null : Math.max(0, Math.floor(Number(item.vagas) || 0));

  let maxPorSabor = limiteSabor != null ? limiteSabor : MAX;
  if (estoqueGeral != null) {
    const usadoEmOutrosSabores = qtd.reduce((sum, val, idx) => {
      if (idx === indice) return sum;
      return sum + (String(ingressos[idx]?.produtoId) === String(item.produtoId) ? val : 0);
    }, 0);
    const restanteGeral = Math.max(0, estoqueGeral - usadoEmOutrosSabores);
    maxPorSabor = Math.min(maxPorSabor, restanteGeral);
  }
  return Math.max(0, Math.min(MAX, maxPorSabor));
}

function desenhar() {
  $("blRecuperar").hidden = !ev.controleEntrada || ev.modo === "cantina";
  inicio = dataInicio(ev);
  $("carregando").hidden = true; $("evento").hidden = false;
  const modoCantina = ev.modo === "cantina";
  document.title = `${ev.nome} · ${modoCantina ? "Cantina Online" : "Inscrição"}`;
  if (modoCantina) {
    document.body.classList.add("cantina-mode");
    $("chipStatus").textContent = ev.inscricoesAbertas === false ? "Pedidos encerrados" : "Cantina aberta";
    $("evQuando").textContent = "🥟 Cardápio online · Pedidos por sabor";
    $("evLocal").textContent = ev.local ? "📍 Retirada: " + ev.local : "📍 Retirada na igreja";
    $("ingressos").querySelector("h2").textContent = "Cardápio da cantina";
    $("ingressos").querySelector(".sub").textContent = "Escolha o sabor e a quantidade disponível de cada item para montar seu pedido.";
    $("topCta").textContent = "Cardápio";
    $("topCta").href = "#ingressos";
    $("blGaleria").hidden = true;
    $("blCamisa").hidden = true;
    $("blAvisos").hidden = true;
    $("blProg").hidden = true;
    $("blFaq").hidden = true;
    $("blRecuperar").hidden = true;
    $("blLocal").hidden = true;
    $("blZap").hidden = true;
    $("contagem").hidden = true;
  }
  $("evNome").textContent = ev.nome;
  const dia = inicio.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  if (!modoCantina) $("evQuando").textContent = "📅 " + dia.charAt(0).toUpperCase() + dia.slice(1) + (ev.horario ? ` · ${ev.horario}` : "");
  if (ev.local && !modoCantina) $("evLocal").textContent = "📍 " + ev.local;
  if (ev.descricao) $("evDesc").textContent = ev.descricao; else $("evDesc").hidden = true;
  if (modoCantina) $("evDesc").classList.add("cantina-description");

  const imagensGaleria = [...new Set((ev.galeria || []).filter(Boolean))].slice(0, 12);
  if (!modoCantina && imagensGaleria.length) {
    $("evGaleria").innerHTML = imagensGaleria.map((url, i) => `<img src="${esc(url)}" alt="Imagem ${i + 1} do evento" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">`).join("");
    $("blGaleria").hidden = false;
  }
  if (!modoCantina && ev.camisa) { $("evCamisa").referrerPolicy = "no-referrer"; $("evCamisa").onerror = () => { $("blCamisa").hidden = true; }; $("evCamisa").src = ev.camisa; $("blCamisa").hidden = false; }
  if (!modoCantina && ev.avisos?.length) {
    $("evAvisos").innerHTML = ev.avisos.slice(0, 20).map(aviso => `<div class="aviso-item"><span aria-hidden="true">✦</span><p>${esc(aviso)}</p></div>`).join("");
    $("blAvisos").hidden = false;
  }

  aplicarTema(ev.corCapa || corFallback(ev.nome));
  if (ev.banner) {
    $("capa").src = ev.banner;
    $("capa").hidden = false;
    if (!ev.corCapa) extrairTemaDoBanner(ev.banner);
  }

  produtos = Array.isArray(ev.produtos) ? ev.produtos.filter(p=>p && p.nome).map((p,i)=>({...p,id:p.id||`produto-${i}`,preco:Number(p.preco)||0,estoque:p.estoque==null?null:Math.max(0,Number(p.estoque)||0)})) : [];
  ingressos = (ev.ingressos && ev.ingressos.length ? ev.ingressos : [{ id:"legacy-ticket-0", nome: "Inscrição", preco: 0 }]).map((t,i) => ({ ...t, id:t.id||`legacy-ticket-${i}`, nome: t.nome || "Ingresso", preco: Number(t.preco) || 0, vagas: t.vagas == null ? null : Math.max(0,Number(t.vagas)-Number((ev.ingressosVendidos||{})[t.id||`legacy-ticket-${i}`]||0)), tipo:t.tipo||"acesso", itensInclusos:Array.isArray(t.itensInclusos)?t.itensInclusos:[] }));

  if (modoCantina) {
    const baseTickets = ingressos;
    ingressos = produtos.map((prod) => {
      const ticket = baseTickets.find(t => t.tipo === "produto" && t.itensInclusos?.some(x => String(x.produtoId) === String(prod.id)));
      const saboresNorm = normalizarSaboresProduto(prod);
      const opcoes = saboresNorm.length ? saboresNorm : [{ nome: "", limite: prod.estoque, temLimiteProprio: false }];
      return opcoes.map((sb, si) => ({
        ...(ticket || {}),
        id: ticket?.id || `cantina-${prod.id}`,
        nome: prod.nome,
        descricao: prod.descricao || "",
        preco: Number(prod.preco) || 0,
        tipo: "produto",
        itensInclusos: [{ produtoId: prod.id, quantidade: 1 }],
        vagas: sb.limite,
        variacao: sb.nome,
        produtoId: prod.id,
        _flavorIndex: si
      }));
    }).flat();
  }

  qtd = ingressos.map(() => 0);
  const livres = ev.vagas ? Math.max(0, ev.vagas - ocupadas) : Infinity;
  const passou = ev.modo !== "cantina" && inicio < new Date(Date.now() - 6 * 3600 * 1000);
  const temOpcaoProduto = ingressos.some(t=>t.tipo==="produto");
  const motivo = !ev.inscricoesAbertas ? "Os pedidos desta cantina não estão abertos no momento." : passou ? "Este evento já aconteceu." : livres <= 0 && !temOpcaoProduto ? "As vagas acabaram. Fale com a equipe para entrar na lista de espera." : "";
  aberto = !motivo;
  $("chipStatus").textContent = modoCantina ? (!aberto ? "Pedidos encerrados" : "Cantina aberta") : (!aberto ? "Inscrições encerradas" : livres<=0&&temOpcaoProduto ? "Opções de compra disponíveis" : Number.isFinite(livres) ? `${livres} vagas disponíveis` : "Inscrições abertas");

  if (!aberto) { $("fechado").textContent = motivo; $("fechado").hidden = false; }
  else {
    $("topCta").hidden = false;
    if (modoCantina) {
      const grupos = produtos.map(prod => {
        const indices = ingressos.map((t,i)=>String(t.produtoId)===String(prod.id)?i:-1).filter(i=>i>=0);
        if (!indices.length) return "";
        const temVariacaoReal = indices.length > 1 || Boolean(ingressos[indices[0]]?.variacao);
        const totalDisponivelItem = prod.estoque != null
          ? prod.estoque
          : indices.reduce((acc, idx) => {
              const v = ingressos[idx].vagas;
              return acc === null || v == null ? null : acc + v;
            }, 0);
        const saboresHtml = indices.map(i => {
          const t = ingressos[i];
          const qtdAtual = qtd[i];
          const nomeSabor = t.variacao || prod.nome;
          const semLimite = t.vagas == null;
          const esgotado = !semLimite && t.vagas <= 0;
          const rotuloEstoque = semLimite
            ? "Disponível"
            : esgotado
              ? "Esgotado"
              : `${t.vagas} disponíve${t.vagas === 1 ? "l" : "is"}`;
          return `<div class="cantina-flavor-row">
            <div class="cantina-flavor-name">
              <b>${esc(temVariacaoReal ? nomeSabor : "Quantidade")}</b>
              <small class="${esgotado ? "acabou" : ""}">${esc(rotuloEstoque)}</small>
            </div>
            <div class="qty">
              <button type="button" data-q="${i}" data-d="-1" aria-label="Diminuir ${esc(nomeSabor)}">−</button>
              <b id="q${i}">${qtdAtual}</b>
              <button type="button" data-q="${i}" data-d="1" aria-label="Adicionar ${esc(nomeSabor)}" ${esgotado ? "disabled" : ""}>+</button>
            </div>
          </div>`;
        }).join("");

        const visualHtml = prod.imagem
          ? `<div class="cantina-product-visual"><img src="${esc(prod.imagem)}" alt="${esc(prod.nome)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.classList.add('is-broken');this.parentElement.classList.add('no-photo')"></div>`
          : `<div class="cantina-product-visual no-photo" aria-hidden="true"></div>`;

        return `<article class="cantina-product">
          ${visualHtml}
          <div class="cantina-product-content">
            <div class="cantina-product-head">
              <h3>${esc(prod.nome)}</h3>
              <span class="cantina-price-pill">${brl(prod.preco)}</span>
            </div>
            ${prod.descricao ? `<p>${esc(prod.descricao)}</p>` : ""}
            <div class="cantina-flavors-bar">
              <span class="cantina-flavors-title">${temVariacaoReal ? "SABORES E DISPONIBILIDADE" : "SELECIONE A QUANTIDADE"}</span>
              ${totalDisponivelItem != null ? `<span class="cantina-stock-pill ${totalDisponivelItem <= 0 ? "esgotado" : ""}">${totalDisponivelItem <= 0 ? "Esgotado" : `${totalDisponivelItem} no total`}</span>` : ""}
            </div>
            <div class="cantina-flavors">${saboresHtml}</div>
          </div>
        </article>`;
      }).join("");

      $("listaIngressos").innerHTML = `<div class="cantina-menu-head"><span>🥟 Cardápio</span><small>Escolha por sabor</small></div>${grupos || '<div class="aviso">Nenhum item disponível no momento.</div>'}`;
      $("listaIngressos").onclick = (e) => {
        const b = e.target.closest("[data-q]");
        if (!b) return;
        const i = Number(b.dataset.q);
        const delta = Number(b.dataset.d);
        const novo = qtd[i] + delta;
        const maxSabor = limiteMaximoOpcaoCantina(i);
        if (novo < 0 || novo > maxSabor) return;
        if (delta > 0 && totalRegistrosPedido() + (qtd[i] === 0 ? 1 : 0) > MAX) return;
        qtd[i] = novo;
        const label = $("q" + i);
        if (label) label.textContent = novo;
        barra();
      };
    } else {
      $("listaIngressos").innerHTML = ingressos.map((t, i) => {
        const inclusos=(t.itensInclusos||[]).map(x=>{const p=produtos.find(y=>String(y.id)===String(x.produtoId));return p?`${Math.max(1,Number(x.quantidade)||1)}x ${p.nome}`:null;}).filter(Boolean);
        const tipoLabel=t.tipo==="produto"?"Retirada no evento":t.tipo==="combo"?"Entrada + itens inclusos":"Acesso ao evento";
        const configInvalida=["produto","combo"].includes(t.tipo)&&!inclusos.length;
        const semEstoque=(t.itensInclusos||[]).some(inc=>{const p=produtos.find(x=>String(x.id)===String(inc.produtoId));return p&&p.estoque===0;});
        return `<article class="tk"><div class="tk-info"><div class="tk-heading"><h3>${esc(t.nome)}</h3><span class="tk-type ${t.tipo==="produto"?"is-product":t.tipo==="combo"?"is-combo":""}">${tipoLabel}</span></div>${inclusos.length?`<div class="tk-includes"><span>Inclui</span>${inclusos.map(x=>`<em>${esc(x)}</em>`).join("")}</div>`:""}${t.descricao?`<p class="tk-description">${esc(t.descricao)}</p>`:""}${configInvalida?'<span class="vg">Opção não configurada</span>':semEstoque?'<span class="vg">Indisponível</span>':t.vagas != null && t.tipo!=="produto" ? `<span class="vg">${t.vagas} vagas restantes</span>` : ""}</div><div class="tk-side"><div class="pr">${t.preco ? `<small>R$</small>${t.preco.toFixed(2).replace(".", ",")}` : "Grátis"}</div><div class="qty"><button type="button" data-q="${i}" data-d="-1" aria-label="Diminuir ${esc(t.nome)}">−</button><b id="q${i}">0</b><button type="button" data-q="${i}" data-d="1" aria-label="Adicionar ${esc(t.nome)}" ${t.vagas===0||semEstoque||configInvalida?"disabled":""}>+</button></div></div></article>`;
      }).join("");
      $("listaIngressos").addEventListener("click", (e) => {
        const b = e.target.closest("button[data-q]"); if (!b) return;
        const i = +b.dataset.q, d = +b.dataset.d, novo = qtd[i] + d;
        const isProduto = ingressos[i]?.tipo === "produto";
        const limiteProduto = Math.min(MAX, isProduto&&ingressos[i].vagas!=null?Math.max(0,Number(ingressos[i].vagas)):MAX);
        if (novo < 0 || (ingressos[i].vagas != null && ingressos[i].tipo!=="produto" && novo > ingressos[i].vagas) || (d > 0 && isProduto && novo > limiteProduto) || (d > 0 && !isProduto && pessoas() + d > Math.min(MAX, livres)) || (d > 0 && totalRegistrosPedido() + (isProduto ? (qtd[i] === 0 ? 1 : 0) : 1) > MAX)) return;
        qtd[i] = novo; $("q" + i).textContent = novo; barra();
      });
    }
    $("barra").hidden = false;
  }
  if (inicio > new Date() && !modoCantina) { $("contagem").hidden = false; relogio(); timer = setInterval(relogio, 1000); }

  if (!modoCantina && ev.programacao?.length) {
    const grupos = {}; ev.programacao.forEach((p) => (grupos[p.dia || "Programação"] ||= []).push(p));
    $("prog").innerHTML = Object.entries(grupos).map(([d, l], k) => `<details ${k === 0 ? "open" : ""}><summary>${esc(d)}<small>${l.length} sessão(ões)</small></summary><div>${l.map((p) => `<div class="sessao"><b>${esc(p.hora)}</b><span>${esc(p.titulo)}</span></div>`).join("")}</div></details>`).join("");
    $("blProg").hidden = false;
  }
  const end = ev.endereco || ev.local;
  if (end && !modoCantina) { $("endTxt").textContent = end; $("btnRota").href = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(end); $("blLocal").hidden = false; }
  if (!modoCantina && ev.faq?.length) { $("faq").innerHTML = ev.faq.map((f) => `<details><summary>${esc(f.p)}</summary><div>${esc(f.r)}</div></details>`).join(""); $("blFaq").hidden = false; }
  if (ev.whatsapp && !modoCantina) { $("btnSuporte").href = `https://wa.me/55${ev.whatsapp}?text=${encodeURIComponent("Olá! Tenho uma dúvida sobre: " + ev.nome)}`; $("blZap").hidden = false; }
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
  const n = pessoas(), temProduto=qtd.some((v,i)=>v>0&&ingressos[i]?.tipo==="produto"), somenteProdutos=temProduto&&n===0, selecionadas=qtd.reduce((a,b)=>a+b,0);
  const unidadesProduto=qtd.reduce((sum,v,i)=>sum+(ingressos[i]?.tipo==="produto"?v:0),0);
  const resumoQtd=ev?.modo==="cantina"?`Sacola · ${unidadesProduto} ${unidadesProduto===1?"item":"itens"}`:somenteProdutos?`Retirada · ${unidadesProduto} unidade(s)`:temProduto?`${n} participante(s) + ${unidadesProduto} produto(s)`:`${n} ${n === 1 ? "participante" : "participantes"}`;
  $("barQtd").textContent = resumoQtd; $("barTotal").textContent = brl(total());
  $("barra").hidden = !aberto || passo === "pagamento";
  $("barBtn").disabled = selecionadas === 0;
  $("barBtn").textContent = passo === "ingressos"
    ? (ev?.modo === "cantina" ? "Revisar pedido →" : "Continuar →")
    : (total() > 0 ? (ev?.modo === "cantina" ? "Ir para Pix →" : "Pagamento →") : (ev?.modo === "cantina" ? "Finalizar pedido →" : "Concluir →"));
}
document.querySelectorAll("[data-voltar]").forEach((b) => b.addEventListener("click", () => ir(b.dataset.voltar)));
$("btnRecuperar").addEventListener("click", recuperarIngressos);

$("barBtn").addEventListener("click", () => {
  if (passo === "ingressos") { montarForm(); ir("identificacao"); }
  else if (passo === "identificacao") { if (validar()) { if (total() > 0) montarPagamento(); else return concluir(); ir("pagamento"); } }
});

let lista = [];
function montarForm() {
  lista = []; ingressos.forEach((t, i) => { if(t.tipo==="produto"&&qtd[i]>0)lista.push({...t,ingressoIndex:i,pedidoQuantidade:qtd[i],variacao:t.variacao||""});else for (let k = 0; k < qtd[i]; k++) lista.push({...t, ingressoIndex:i,pedidoQuantidade:1,variacao:t.variacao||""}); });
  if (ev.modo === "cantina") {
    $("identificacao").querySelector("h2").textContent = "Seus dados para retirada";
    $("identificacao").querySelector(".sub").textContent = "Confira os itens escolhidos e informe quem vai buscar na cantina.";
    const itensResumo = lista.map(item => {
      const q = item.pedidoQuantidade || 1;
      const saborTxt = item.variacao ? `Sabor: ${item.variacao}` : "Padrão";
      return `<div class="cantina-bag-row">
        <div><b>${q}x ${esc(item.nome)}</b><small>${esc(saborTxt)}</small></div>
        <strong>${brl(item.preco * q)}</strong>
      </div>`;
    }).join("");
    $("participantes").innerHTML = `
      <div class="cantina-bag-card">
        <div class="cantina-bag-title"><span>🧺 Seu pedido</span><span>${lista.reduce((a,b)=>a+(b.pedidoQuantidade||1),0)} un.</span></div>
        ${itensResumo}
        <div class="cantina-bag-total"><span>Total</span><span>${brl(total())}</span></div>
      </div>
      <div class="part cantina-buyer-card">
        <h3>Quem vai retirar</h3>
        <label>Seu nome</label><input data-f="nome" autocomplete="name" maxlength="80" placeholder="Ex.: Maria Clara" required/>
        <label>WhatsApp</label><input data-f="tel" inputmode="tel" autocomplete="tel" maxlength="20" placeholder="(84) 99999-9999" required/>
        <label>E-mail <small>(opcional)</small></label><input data-f="email" type="email" maxlength="120" placeholder="seu@email.com"/>
        <label>Observação para a cantina <small>(opcional)</small></label><input data-f="obs" maxlength="120" placeholder="Ex.: sem guardanapo, retirar no intervalo"/>
      </div>`;
    return;
  }
  const tamanhos = Array.isArray(ev.tamanhosCamisa) ? ev.tamanhosCamisa.filter(Boolean) : [];
  const somenteProdutos = lista.length>0 && lista.every(t=>t.tipo==="produto");
  const temProdutoCamisa=lista.some(t=>(t.itensInclusos||[]).some(x=>/camis(a|eta)/i.test(produtos.find(p=>String(p.id)===String(x.produtoId))?.nome||"")));
  const legadoCamisa=!!ev.camisa&&!produtos.some(p=>/camis(a|eta)/i.test(p.nome||""))&&lista.some(t=>t.tipo!=="produto");
  const ofereceCamisa = tamanhos.length > 0 && (temProdutoCamisa||legadoCamisa);
  if(somenteProdutos){$("identificacao").querySelector("h2").textContent="Dados para retirada";$("identificacao").querySelector(".sub").textContent="Informe quem será responsável por retirar os produtos.";}
  else if(lista.some(t=>t.tipo==="produto")){$("identificacao").querySelector("h2").textContent="Identificação do pedido";$("identificacao").querySelector(".sub").textContent="Preencha os participantes e os dados de quem ficará responsável pelas retiradas.";}
  else{$("identificacao").querySelector("h2").textContent="Identificação";$("identificacao").querySelector(".sub").textContent="Preencha os dados de cada participante.";}
  $("participantes").innerHTML = lista.map((t, n) => `<div class="part"><h3>${n + 1}. ${esc(t.nome)}${t.tipo==="produto"?` <small>· ${t.pedidoQuantidade} unidade(s) para retirada</small>`:""}</h3>
<label>Nome completo</label><input data-f="nome" autocomplete="${n ? "off" : "name"}" maxlength="80" required/>
<label>WhatsApp</label><input data-f="tel" inputmode="tel" autocomplete="${n ? "off" : "tel"}" maxlength="20" placeholder="(84) 90000-0000" required/>
<label>E-mail <small>(opcional)</small></label><input data-f="email" type="email" maxlength="120" />
${ofereceCamisa ? `<label>Tamanho da camisa <small>(obrigatório)</small></label><select data-f="tamanhoCamisa" required><option value="">Selecione seu tamanho</option>${tamanhos.map(tam => `<option value="${esc(tam)}">${esc(tam)}</option>`).join("")}</select><small class="campo-ajuda">Escolha o tamanho disponível para este evento.</small>` : ""}
<label>Observação <small>(opcional)</small></label><input data-f="obs" maxlength="120" placeholder="Alguma informação adicional"/></div>`).join("");
}
function lerForm() {
  const partes=[...document.querySelectorAll(".part")];
  if(ev?.modo==="cantina"){
    const p=partes[0],g=(f)=>p?.querySelector(`[data-f=${f}]`)?.value.trim()||"";
    return lista.map(ing=>({nome:g("nome"),tel:g("tel"),email:g("email"),obs:g("obs"),tamanhoCamisa:null,ing}));
  }
  return partes.map((p,n)=>{const g=(f)=>p.querySelector(`[data-f=${f}]`)?.value.trim()||"";return{nome:g("nome"),tel:g("tel"),email:g("email"),obs:g("obs"),tamanhoCamisa:g("tamanhoCamisa")||null,ing:lista[n]};});
}
function validar() {
  const e = $("formErro"); e.textContent = "";
  const ps = lerForm();
  for (let i = 0; i < ps.length; i++) {
    if (ps[i].nome.length < 2) return (e.textContent = `Confira o nome informado.`, false);
    const d = ps[i].tel.replace(/\D/g, ""); if (d.length < 10 || d.length > 13) return (e.textContent = `WhatsApp inválido (com DDD).`, false);
    if (["produto","combo"].includes(ps[i].ing.tipo) && !(ps[i].ing.itensInclusos||[]).length) return (e.textContent = `A opção “${ps[i].ing.nome}” ainda não tem produtos vinculados.`, false);
    const incluiCamisa=(ps[i].ing.itensInclusos||[]).some(x=>/camis(a|eta)/i.test(produtos.find(p=>String(p.id)===String(x.produtoId))?.nome||""));
    const legadoCamisa=!!ev.camisa&&!produtos.some(p=>/camis(a|eta)/i.test(p.nome||""))&&ps[i].ing.tipo!=="produto";
    if (Array.isArray(ev.tamanhosCamisa) && ev.tamanhosCamisa.length && (incluiCamisa||legadoCamisa) && !ps[i].tamanhoCamisa) return (e.textContent = `Confira o tamanho da camisa para ${ps[i].nome}.`, false);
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
  if (/^\+?55\d{10,11}$/.test(original.replace(/[\s().-]/g, ""))) {
    const n = original.replace(/[^\d]/g, "");
    return "+" + (n.startsWith("55") ? n : "55" + n);
  }
  if (/^\d{10,11}$/.test(digitos)) return "+55" + digitos;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(original)) return original.toLowerCase();
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(original)) return original.toLowerCase();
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
  const linhas = ingressos.map((t, i) => {
    if (!qtd[i]) return "";
    const detalhe = ev.modo === "cantina" && t.variacao ? ` · ${t.variacao}` : "";
    return `<div><span>${qtd[i]}x ${esc(t.nome + detalhe)}</span><span>${brl(t.preco * qtd[i])}</span></div>`;
  }).join("");

  const pixPayload = ev.pix ? gerarPixCopiaECola(ev.pix, ev.pixNome, ev.pixCidade, total()) : null;
  const qrPixUrl = pixPayload ? `https://api.qrserver.com/v1/create-qr-code/?size=260x260&margin=12&data=${encodeURIComponent(pixPayload)}` : "";

  if (ev.modo === "cantina") {
    const comprador = lerForm()[0];
    $("pagamento").querySelector("h2").textContent = "Confirmar e pagar via Pix";
    $("pagamento").querySelector(".sub").textContent = `Pedido de ${comprador?.nome || "você"} · Confira os valores e finalize.`;
    $("resumo").className = "cantina-bag-card";
    $("resumo").innerHTML = `<div class="cantina-bag-title"><span>🧾 Resumo da cantina</span></div>${linhas}<div class="cantina-bag-total"><span>Total do pedido</span><span>${brl(total())}</span></div>`;
    $("boxPix").className = "cantina-pix-card";
    $("boxPix").innerHTML = ev.pix
      ? `<span class="cantina-pix-badge">⚡ Pagamento Pix</span>
         <h3 style="margin:0 0 6px">Pague ${brl(total())} pelo Pix</h3>
         <p style="margin:0;color:var(--dim);font-size:13px;line-height:1.5">Escaneie o QR Code ou copie o código Pix abaixo. Depois de pagar, toque no botão para registrar seu pedido.</p>
         ${pixPayload
           ? `<div class="pix-qr-wrap"><img class="pix-qr" src="${qrPixUrl}" alt="QR Code Pix no valor de ${brl(total())}"/><span>PIX · ${brl(total())}</span></div>
              <div class="cantina-pix-box">
                <label class="pix-copy-label" for="pixCopiaCola" style="margin:0 0 6px">Pix copia e cola</label>
                <textarea id="pixCopiaCola" readonly rows="4">${esc(pixPayload)}</textarea>
                <button class="btn sec" id="pixCopiar" type="button" style="width:100%">Copiar código Pix</button>
              </div>`
           : `<div class="cantina-pix-box">
                <p class="pix-config-alert" style="margin:0 0 8px">Nome do titular ou cidade não configurados para QR automático. Copie a chave Pix abaixo:</p>
                <code id="pixChave">${esc(ev.pix)}</code>
                <button class="btn sec" id="pixCopiarChave" type="button" style="width:100%">Copiar chave Pix</button>
              </div>`}
         <button class="btn" id="pixOk" type="button" style="width:100%;margin-top:14px">Já fiz o Pix — enviar pedido</button>`
      : `<span class="cantina-pix-badge">🥟 Reserva na cantina</span>
         <h3 style="margin:0 0 6px">Confirmar pedido de ${brl(total())}</h3>
         <p style="margin:0;color:var(--dim);font-size:13px;line-height:1.5">O acerto será feito direto com a equipe da cantina. Toque abaixo para confirmar seu pedido.</p>
         <button class="btn" id="pixOk" type="button" style="width:100%;margin-top:14px">Confirmar pedido</button>`;
  } else {
    $("resumo").innerHTML = `<h3 style="margin:0 0 8px">Resumo do pedido</h3>${linhas}<div class="tot"><span>Total a pagar</span><span>${brl(total())}</span></div>`;
    $("boxPix").innerHTML = ev.pix
      ? `<h3 style="margin:0">Pagamento via Pix</h3><p>Escaneie o QR Code ou copie o código Pix. O valor já está preenchido: <b>${brl(total())}</b>. Sua inscrição ficará aguardando a confirmação da equipe.</p>${pixPayload ? `<div class="pix-qr-wrap"><img class="pix-qr" src="${qrPixUrl}" alt="QR Code Pix no valor de ${brl(total())}"/><span>PIX · ${brl(total())}</span></div><label class="pix-copy-label" for="pixCopiaCola">Pix copia e cola</label><textarea id="pixCopiaCola" readonly rows="4">${esc(pixPayload)}</textarea><button class="btn sec" id="pixCopiar" type="button" style="width:100%">Copiar código Pix</button>` : `<p class="pix-config-alert">Para gerar o QR Code com valor, o organizador precisa preencher o nome do titular e a cidade no cadastro do evento. Por enquanto, você pode copiar a chave Pix.</p><code id="pixChave">${esc(ev.pix)}</code><button class="btn sec" id="pixCopiarChave" type="button" style="width:100%">Copiar chave Pix</button>`}<button class="btn" id="pixOk" type="button" style="width:100%;margin-top:12px">Já paguei — concluir inscrição</button>`
      : `<p>O pagamento deste evento é combinado com a equipe. Conclua para reservar sua vaga e fale com a organização pelo WhatsApp.</p><button class="btn" id="pixOk" type="button" style="width:100%;margin-top:12px">Concluir inscrição</button>`;
  }

  $("pixOk").addEventListener("click", concluir);
  $("pixCopiar")?.addEventListener("click", async (e) => { try { await navigator.clipboard.writeText(pixPayload); e.target.textContent = "Código Pix copiado ✓"; } catch { $("pixCopiaCola").focus(); $("pixCopiaCola").select(); alert("Copie o código Pix selecionado."); } });
  $("pixCopiarChave")?.addEventListener("click", async (e) => { try { await navigator.clipboard.writeText(ev.pix); e.target.textContent = "Chave copiada ✓"; } catch { prompt("Copie a chave Pix:", ev.pix); } });
}

async function concluir() {
  const err = total() > 0 ? $("pagErro") : $("formErro"); err.textContent = "";
  const ps = lerForm(), n = ps.length, valorTotal = total();
  const btn = $("pixOk") || $("barBtn"); btn.disabled = true;
  try {
    const linksIngressos = [], participantes = [];
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      const credencial = ev.controleEntrada ? await criarCredencialIngresso() : null;
      const codigoRecuperacao = credencial ? gerarCodigoRecuperacao() : null;
      const recoveryCodeHash = credencial ? await hashTexto(codigoRecuperacao.replace("-", "")) : null;
      if (credencial) linksIngressos.push({ nome:p.nome, telefone:p.tel, codigo:codigoRecuperacao, token:credencial.token, url:`${location.origin}/ingresso.html?e=${encodeURIComponent(eventoId)}&t=${credencial.token}` });
      participantes.push({
        nome:p.nome,telefone:p.tel,email:p.email,obs:p.obs,tamanhoCamisa:p.tamanhoCamisa,
        ingressoId:p.ing.id,ingressoIndex:p.ing.ingressoIndex,quantidadeOpcao:p.ing.pedidoQuantidade||1,variacao:p.ing.variacao||null,
        ...(credencial?{ticketId:credencial.ticketId,ticketTokenHash:credencial.hash,recoveryCodeHash}:{})
      });
    }
    const produtosSelecionados=[];
    const resposta=await fetch("/.netlify/functions/criar-inscricao-evento",{
      method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({eventoId,participantes,produtos:produtosSelecionados,valorTotal})
    });
    const dados=await resposta.json().catch(()=>({}));
    if(!resposta.ok||!dados.ok)throw new Error(dados.erro||"Não foi possível concluir a inscrição.");
    if(Math.abs(Number(dados.total||0)-valorTotal)>0.01)throw new Error("O valor do pedido foi atualizado. Recarregue a página e confira os itens.");
    for (const item of linksIngressos) {
      try {
        const r=await fetch("/.netlify/functions/criar-link-ingresso",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({eventoId,token:item.token})});
        const d=await r.json().catch(()=>({}));
        if(r.ok&&d.ok&&d.url)item.url=d.url;
      } catch (erro) { console.warn("Não foi possível encurtar o link do ingresso; mantendo link completo.",erro); }
      delete item.token;
    }
    sucesso(ps[0].nome,n,valorTotal,linksIngressos,ps.every(p=>p.ing.tipo==="produto"));
  } catch (e) {
    btn.disabled=false;
    err.textContent=e?.message||"Falha de conexão. Tente novamente.";
  }
}

function sucesso(nome, n, valor, linksIngressos = [], somenteProdutos = false) {
  clearInterval(timer);
  ["ingressos", "identificacao", "pagamento", "contagem", "barra"].forEach((id) => { $(id).hidden = true; });
  $("sucesso").hidden = false;
  $("sucTitulo").textContent = ev.modo === "cantina" ? "Pedido enviado!" : valor > 0 ? "Quase lá!" : (somenteProdutos ? "Pedido registrado!" : "Inscrição confirmada!");
  $("sucTexto").textContent = ev.modo === "cantina"
    ? `${nome.split(" ")[0]}, anotamos seu pedido na cantina! ${valor>0?"Assim que a equipe confirmar o Pix, sua retirada fica liberada.":"Seu pedido está registrado. Obrigado por apoiar!"}`
    : somenteProdutos
    ? `${nome.split(" ")[0]}, seu pedido de produtos foi registrado. ${valor>0?"Assim que a equipe confirmar o Pix, o QR Code de retirada será liberado.":"Seu QR Code de retirada já está disponível abaixo."}`
    : `${nome.split(" ")[0]}, ${n > 1 ? `reservamos ${n} lugares` : "seu lugar está reservado"}.` + (valor > 0 ? " Assim que a equipe conferir o Pix, sua inscrição é confirmada." : " Te esperamos lá!") + (ev.controleEntrada ? (valor > 0 ? " Após a confirmação do pagamento, seu ingresso ficará disponível neste link." : " Seu ingresso com QR Code já está disponível abaixo.") : "");
  const areaIngresso = $("areaComprovante");
  if (ev.controleEntrada && areaIngresso) {
    areaIngresso.hidden = false;
    areaIngresso.innerHTML = `<h3>${somenteProdutos?"Comprovante e retirada":"Suporte e comprovante"}</h3><div class="comprovante-grid"><div class="comprovante-card"><h4>▤ ${somenteProdutos?"Gerar comprovante de retirada":"Gerar comprovante"}</h4><p>${valor > 0 ? "Após a confirmação do pagamento, gere e baixe seu comprovante." : "Baixe seu comprovante com QR Code."}</p>` + linksIngressos.map((item, i) => `<div class="ticket-link-item"><b>${esc(item.nome)}</b><p class="codigo-recuperacao">WhatsApp: ${esc(item.telefone)}<br/>Código de recuperação<strong>${esc(item.codigo)}</strong><button class="cod-copiar" type="button" data-copy-code="${esc(item.codigo)}">Copiar código</button></p>${valor > 0 ? `<span class="status-pendente">Disponível após a confirmação do pagamento</span>` : `<a class="btn" href="${esc(item.url)}" target="_blank" rel="noopener">${somenteProdutos?"Gerar comprovante de retirada":"Gerar comprovante"}</a>`}<button class="btn sec" type="button" data-copy-ticket="${i}">${somenteProdutos?"Copiar link de retirada":"Copiar link do ingresso"}</button></div>`).join("") + `</div>${ev.whatsapp ? `<div class="comprovante-card suporte-card"><h4>◉ Falar no WhatsApp</h4><p>Tire dúvidas sobre sua inscrição com a equipe do evento.</p><a class="btn" href="https://wa.me/55${encodeURIComponent(ev.whatsapp)}?text=${encodeURIComponent("Olá! Tenho uma dúvida sobre minha inscrição em " + ev.nome)}" target="_blank" rel="noopener">Iniciar conversa</a></div>` : ""}</div>`;
    areaIngresso.querySelectorAll("[data-copy-code]").forEach(b => b.addEventListener("click", async () => { try { await navigator.clipboard.writeText(b.dataset.copyCode); b.textContent = "Código copiado ✓"; } catch { prompt("Copie o código:", b.dataset.copyCode); } }));
    areaIngresso.querySelectorAll("[data-copy-ticket]").forEach(btn => btn.addEventListener("click", async () => { const item = linksIngressos[Number(btn.dataset.copyTicket)]; try { await navigator.clipboard.writeText(item.url); btn.textContent = "Link copiado ✓"; } catch { prompt("Copie seu link individual:", item.url); } }));
  }
  const fim = new Date(inicio.getTime() + 2 * 3600 * 1000);
  $("btnAgenda").hidden = somenteProdutos || ev.modo === "cantina";
  $("btnAgenda").href = "https://calendar.google.com/calendar/render?action=TEMPLATE" + `&text=${encodeURIComponent(ev.nome)}&dates=${fmtCal(inicio)}/${fmtCal(fim)}` + `&location=${encodeURIComponent(ev.endereco || ev.local || "")}&details=${encodeURIComponent(ev.descricao || "")}`;
  const linkCompartilhavel = `${location.origin}/evento/${encodeURIComponent(eventoId)}`;
  $("btnZap").hidden = false;
  $("btnZap").textContent = ev.modo === "cantina" ? "Compartilhar cardápio" : "Compartilhar evento";
  $("btnZap").href = "https://wa.me/?text=" + encodeURIComponent(ev.modo === "cantina" ? `🥟 *${ev.nome}*\n\nTem coisa gostosa te esperando! 😋\nConfira o cardápio, escolha seus produtos e faça sua reserva por aqui:\n${linkCompartilhavel}\n\nCompartilhe com a família! ✨` : `🎉 *${ev.nome}*\n\nConfira as informações e faça sua inscrição:\n${linkCompartilhavel}`);
  if (valor > 0 && ev.whatsapp) {
    const a = document.createElement("a"); a.className = "btn zap"; a.target = "_blank"; a.rel = "noopener"; a.style.marginTop = "10px"; a.textContent = "Enviar comprovante no WhatsApp";
    a.href = `https://wa.me/55${ev.whatsapp}?text=${encodeURIComponent(`Olá! Segue o comprovante do pedido de ${nome} na cantina ${ev.nome} (${brl(valor)}).`)}`;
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
