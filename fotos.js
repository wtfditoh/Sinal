// SINAL — galeria pública de fotos do culto. Sem login: o código do link é a chave.
import { ZipSimples } from "./zip-simples.js";

const $ = (id) => document.getElementById(id);
const token = new URLSearchParams(location.search).get("t") || (location.pathname.match(/\/f\/([A-Za-z0-9_-]+)/) || [])[1] || "";
const LIMITE_ZIP = 110 * 1024 * 1024; // cada .zip tem até ~110 MB (aguenta bem em celular)
let dados = null, fotos = [], titulo = "Culto", selecionando = false, sel = new Set(), atual = 0, cancelar = false;

const kb = (n) => (!n ? "—" : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`);
const slug = (t) => (t || "fotos").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "fotos";
const extDe = (f, blob) => (blob?.type.match(/png|webp|gif/) || [(f.url.match(/\.(png|webp|gif)(\?|$)/i) || [])[1] || "jpg"])[0].toLowerCase();
// nome bonito na hora de baixar, ex.: sinal-20-12-01
const nomeDe = (f, i) => {
  const dia = dados?.dataMs ? new Date(dados.dataMs).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Fortaleza" }).replace("/", "-") : "";
  return ["sinal", dia, String(i + 1).padStart(2, "0")].filter(Boolean).join("-");
};

function erro(emoji, t, p) {
  $("fGrid").hidden = true; $("fErro").hidden = false;
  $("fErro").innerHTML = `<span>${emoji}</span><b>${t}</b><p>${p}</p>`;
  $("fTitulo").textContent = "Fotos do culto"; $("fMeta").textContent = "";
}

async function carregar() {
  if (!token) return erro("🔗", "Link incompleto", "Peça para a equipe mandar o link das fotos de novo.");
  try {
    const r = await fetch(`/.netlify/functions/dados-fotos?t=${encodeURIComponent(token)}`);
    const d = await r.json();
    if (!r.ok) return erro(d.expirado ? "⏳" : "🔒", d.expirado ? "Esse link expirou" : "Link indisponível", d.erro || "Não foi possível abrir as fotos.");
    dados = d; fotos = d.fotos || []; titulo = d.titulo;
    render();
  } catch (e) { erro("📶", "Sem conexão", "Não consegui carregar as fotos. Confira a internet e tente de novo."); }
}

function render() {
  const data = dados.dataMs ? new Date(dados.dataMs).toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long", timeZone: "America/Fortaleza" }) : "";
  const dias = Math.max(0, Math.ceil((dados.expiraEm - Date.now()) / 86400000));
  document.title = `Fotos do ${titulo} · SINAL`;
  $("fTitulo").textContent = `Fotos do ${titulo}`;
  $("fMeta").textContent = [data, `${fotos.length} ${fotos.length === 1 ? "foto" : "fotos"}`].filter(Boolean).join(" · ");
  $("fExp").textContent = dias <= 1 ? "expira hoje" : `expira em ${dias} dias`;
  if (!fotos.length) return erro("📷", "Ainda sem fotos", "A equipe ainda não enviou fotos desse culto. Volte daqui a pouco.");
  $("fBaixarTudo").hidden = false; $("fSelecionar").hidden = false;
  $("fBaixarTudo").textContent = `⬇ Baixar tudo (${fotos.length})`;
  $("fGrid").innerHTML = fotos.map((f, i) => `<button class="fi" type="button" data-i="${i}" aria-label="Foto ${i + 1}"><img src="${f.thumb || f.url}" alt="" loading="lazy" decoding="async"><span class="fchk"></span></button>`).join("");
  $("fGrid").querySelectorAll("img").forEach((im) => { im.addEventListener("load", () => im.classList.add("ok")); if (im.complete) im.classList.add("ok"); });
}

// ---------- baixar ----------
function salvar(blob, nome) {
  const u = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = u; a.download = nome; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000);
}
async function baixarUma(f, i, botao) {
  const antes = botao?.textContent; if (botao) { botao.textContent = "Baixando…"; botao.disabled = true; }
  try {
    const r = await fetch(f.url, { mode: "cors" }); if (!r.ok) throw new Error();
    const b = await r.blob(); salvar(b, `${nomeDe(f, i)}.${extDe(f, b)}`);
  } catch (e) { window.open(f.url, "_blank", "noopener"); } // plano B: abre a foto, é só segurar para salvar
  finally { if (botao) { botao.textContent = antes; botao.disabled = false; } }
}
function progresso(tit, txt, pct) { $("fProg").hidden = false; $("fpTit").textContent = tit; $("fpTxt").textContent = txt || ""; $("fpBar").style.width = `${pct || 0}%`; }

async function baixarLote(indices, base) {
  if (indices.length === 1) return baixarUma(fotos[indices[0]], indices[0]);
  cancelar = false;
  const partes = []; let atualP = [], soma = 0;
  indices.forEach((i) => { const t = fotos[i].tamanho || 3.5 * 1048576; if (atualP.length && soma + t > LIMITE_ZIP) { partes.push(atualP); atualP = []; soma = 0; } atualP.push(i); soma += t; });
  if (atualP.length) partes.push(atualP);
  let feitas = 0; const usados = new Set();
  try {
    for (let p = 0; p < partes.length; p++) {
      const zip = new ZipSimples(), lista = partes[p]; let prox = 0;
      const trabalho = async () => {
        while (prox < lista.length && !cancelar) {
          const i = lista[prox++], f = fotos[i];
          const r = await fetch(f.url, { mode: "cors" }); if (!r.ok) throw new Error("falha");
          const b = await r.blob(); let nome = `${nomeDe(f, i)}.${extDe(f, b)}`, n = 1;
          while (usados.has(nome)) nome = `${nomeDe(f, i)}-${++n}.${extDe(f, b)}`;
          usados.add(nome); await zip.adicionar(nome, b); feitas++;
          progresso(partes.length > 1 ? `Preparando parte ${p + 1} de ${partes.length}` : "Preparando o arquivo", `${feitas} de ${indices.length} fotos`, (feitas / indices.length) * 100);
        }
      };
      await Promise.all([trabalho(), trabalho(), trabalho()]);
      if (cancelar) break;
      salvar(zip.finalizar(), `${base}${partes.length > 1 ? `-parte-${p + 1}` : ""}.zip`);
      await new Promise((ok) => setTimeout(ok, 500));
    }
    $("fProg").hidden = true;
  } catch (e) {
    progresso("Não consegui baixar em lote", "Seu navegador não deixou juntar as fotos. Toque numa foto e use o botão Baixar, uma por vez.", 0);
    $("fpCancel").textContent = "Fechar";
  }
}
$("fpCancel").addEventListener("click", () => { cancelar = true; $("fProg").hidden = true; $("fpCancel").textContent = "Cancelar"; });
$("fBaixarTudo").addEventListener("click", () => baixarLote(fotos.map((_, i) => i), `fotos-${slug(titulo)}`));

// ---------- selecionar ----------
function atualizarSel() {
  document.body.classList.toggle("selecionando", selecionando);
  $("fSelecionar").classList.toggle("ativo", selecionando); $("fSelecionar").textContent = selecionando ? "Pronto" : "Selecionar";
  $("fBarra").hidden = !selecionando || sel.size === 0;
  $("fSelTxt").textContent = `${sel.size} ${sel.size === 1 ? "selecionada" : "selecionadas"}`;
  $("fGrid").querySelectorAll(".fi").forEach((el) => el.classList.toggle("sel", sel.has(+el.dataset.i)));
}
$("fSelecionar").addEventListener("click", () => { selecionando = !selecionando; if (!selecionando) sel.clear(); atualizarSel(); });
$("fSelCancelar").addEventListener("click", () => { selecionando = false; sel.clear(); atualizarSel(); });
$("fSelBaixar").addEventListener("click", () => baixarLote([...sel].sort((a, b) => a - b), `fotos-${slug(titulo)}-selecao`));
$("fGrid").addEventListener("click", (e) => {
  const b = e.target.closest(".fi"); if (!b) return; const i = +b.dataset.i;
  if (selecionando) { sel.has(i) ? sel.delete(i) : sel.add(i); atualizarSel(); } else abrir(i);
});

// ---------- visualizador ----------
function abrir(i) {
  atual = (i + fotos.length) % fotos.length; const f = fotos[atual];
  $("fViewer").hidden = false; document.body.style.overflow = "hidden";
  $("fvSpin").classList.remove("off"); $("fvImg").style.opacity = 0;
  const img = $("fvImg"); img.onload = () => { img.style.opacity = 1; $("fvSpin").classList.add("off"); if (!f.largura) $("fvDim").textContent = `${img.naturalWidth}x${img.naturalHeight}`; };
  img.src = f.url; img.alt = f.legenda || `Foto ${atual + 1}`;
  $("fvNome").textContent = f.legenda || nomeDe(f, atual); $("fvPos").textContent = `${atual + 1} / ${fotos.length}`;
  $("fvFormato").textContent = extDe(f).toUpperCase(); $("fvDim").textContent = f.largura ? `${f.largura}x${f.altura}` : "—"; $("fvTam").textContent = kb(f.tamanho);
  $("fvQuem").textContent = f.enviadoPor || "—"; $("fvQuemLinha").hidden = !f.enviadoPor;
  [atual + 1, atual - 1].forEach((j) => { const n = fotos[(j + fotos.length) % fotos.length]; if (n) new Image().src = n.url; });
}
const fechar = () => { $("fViewer").hidden = true; document.body.style.overflow = ""; $("fvImg").removeAttribute("src"); };
$("fvVoltar").addEventListener("click", fechar);
$("fvAnt").addEventListener("click", () => abrir(atual - 1)); $("fvProx").addEventListener("click", () => abrir(atual + 1));
$("fvBaixar").addEventListener("click", (e) => baixarUma(fotos[atual], atual, e.currentTarget));
document.addEventListener("keydown", (e) => { if ($("fViewer").hidden) return; if (e.key === "Escape") fechar(); if (e.key === "ArrowLeft") abrir(atual - 1); if (e.key === "ArrowRight") abrir(atual + 1); });
let x0 = null;
$("fvPalco").addEventListener("pointerdown", (e) => { x0 = e.clientX; });
$("fvPalco").addEventListener("pointerup", (e) => { if (x0 === null) return; const dx = e.clientX - x0; x0 = null; if (Math.abs(dx) > 60) abrir(atual + (dx < 0 ? 1 : -1)); });

carregar();
