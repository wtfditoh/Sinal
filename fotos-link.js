// Painel "Link das fotos": cria o link público do culto (estilo WeTransfer) e ajuda a mandar no grupo.
import { chamarFuncao } from "./api.js";

if (!document.querySelector("link[data-fotos-link]")) {
  const l = document.createElement("link");
  l.rel = "stylesheet"; l.href = new URL("fotos-link.css", import.meta.url).href; l.dataset.fotosLink = "1";
  document.head.appendChild(l);
}
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const dia = (ms) => new Date(ms).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Fortaleza" });

async function chamar(corpo) {
  const r = await chamarFuncao("criar-link-fotos", corpo); let d = {}; try { d = await r.json(); } catch (e) {}
  if (!r.ok) throw new Error(d.erro || "Não foi possível agora. Tente de novo.");
  return d;
}

export function abrirCompartilharFotos({ cultoId, titulo = "culto", dataTexto = "" }) {
  const el = document.createElement("div");
  el.className = "fl-fundo";
  el.innerHTML = `
    <div class="fl" role="dialog" aria-modal="true" aria-label="Link das fotos">
      <div class="fl-cab"><span class="fl-ico" aria-hidden="true"><svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.1 0l3-3a5 5 0 0 0-7.1-7.1l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.1 0l-3 3a5 5 0 0 0 7.1 7.1l1.7-1.7"/></svg></span><div class="fl-tit"><b>Link das fotos</b><small>${esc(titulo)}${dataTexto ? " · " + esc(dataTexto) : ""}</small></div><button class="fl-x" type="button" aria-label="Fechar">✕</button></div>
      <div class="fl-corpo"><div class="fl-carregando">Verificando…</div></div>
    </div>`;
  document.body.appendChild(el); document.body.classList.add("fl-aberto");
  const corpo = el.querySelector(".fl-corpo");
  const fechar = () => { el.remove(); document.body.classList.remove("fl-aberto"); document.removeEventListener("keydown", tecla); };
  const tecla = (e) => { if (e.key === "Escape") fechar(); };
  document.addEventListener("keydown", tecla);
  el.addEventListener("click", (e) => { if (e.target === el) fechar(); });
  el.querySelector(".fl-x").addEventListener("click", fechar);

  function telaCriar(fotos, msgErro) {
    corpo.innerHTML = `
      <p class="fl-txt">Quem receber o link vê <b>todas as fotos do culto</b> e baixa em qualidade original, sem precisar entrar no app.</p>
      <div class="fl-info"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9" r="1.5"/><path d="m21 15-5-5L5 20"/></svg><span><b>${fotos}</b> ${fotos === 1 ? "foto" : "fotos"} neste culto</span></div>
      <div class="fl-campo"><span>O link vale por</span>
        <div class="fl-dias" role="radiogroup"><button type="button" data-d="1">1 dia</button><button type="button" data-d="7" class="on">7 dias</button><button type="button" data-d="30">30 dias</button></div></div>
      ${msgErro ? `<div class="fl-erro" role="alert">${esc(msgErro)}</div>` : ""}
      <button class="btn btn-primary fl-grande" type="button" id="flCriar" ${fotos ? "" : "disabled"}>${fotos ? "Criar link" : "Adicione fotos primeiro"}</button>`;
    let dias = 7;
    corpo.querySelectorAll("[data-d]").forEach((b) => b.addEventListener("click", () => { dias = +b.dataset.d; corpo.querySelectorAll("[data-d]").forEach((x) => x.classList.toggle("on", x === b)); }));
    corpo.querySelector("#flCriar").addEventListener("click", async (e) => {
      e.currentTarget.disabled = true; e.currentTarget.textContent = "Criando…";
      try { telaLink((await chamar({ cultoId, acao: "criar", dias })).link); } catch (err) { telaCriar(fotos, err.message); }
    });
  }

  function telaLink(link) {
    const texto = `Fotos do ${titulo}${dataTexto ? " (" + dataTexto + ")" : ""}\nBaixe em qualidade original:\n${link.url}`;
    corpo.innerHTML = `
      <div class="fl-ok"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg><span>Link pronto · expira em ${dia(link.expiraEm)}</span></div>
      <div class="fl-link"><input readonly value="${esc(link.url)}" aria-label="Link das fotos"><button type="button" id="flCopiar">Copiar</button></div>
      <small class="fl-copia-status" id="flCopiaStatus" role="status" aria-live="polite"></small>
      <a class="btn btn-primary fl-grande fl-zap" id="flZap" href="https://wa.me/?text=${encodeURIComponent(texto)}" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 11.5a8.5 8.5 0 0 1-12.6 7.4L3 20l1.2-4.6A8.5 8.5 0 1 1 20.5 11.5Z"/><path d="M8.5 8.5c.5 2.5 2.5 4.5 5 5"/></svg> Mandar no WhatsApp</a>
      <button class="btn fl-grande" type="button" id="flShare" hidden>Compartilhar em outro app…</button>
      <div class="fl-info"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9" r="1.5"/><path d="m21 15-5-5L5 20"/></svg><span>${link.fotos} ${link.fotos === 1 ? "foto" : "fotos"} no link. Fotos novas entram sozinhas.</span></div>
      <button class="fl-desativar" type="button" id="flOff">Desativar este link</button>`;
    const input = corpo.querySelector("input");
    const botaoCopiar = corpo.querySelector("#flCopiar");
    const statusCopia = corpo.querySelector("#flCopiaStatus");
    botaoCopiar.addEventListener("click", async () => {
      let copiou = false;
      // Clipboard API exige contexto seguro e pode ser bloqueada em alguns WebViews.
      try {
        if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(link.url);
          copiou = true;
        }
      } catch (x) {}
      // Fallback para navegadores móveis e versões instaladas como aplicativo.
      if (!copiou) {
        try {
          input.focus({ preventScroll: true });
          input.select(); input.setSelectionRange(0, input.value.length);
          copiou = document.execCommand("copy");
        } catch (x) {}
      }
      if (copiou) {
        botaoCopiar.textContent = "✓ Copiado";
        statusCopia.textContent = "Link copiado! Pode colar onde quiser.";
      } else {
        input.focus({ preventScroll: true });
        input.select(); input.setSelectionRange(0, input.value.length);
        botaoCopiar.textContent = "Link selecionado";
        statusCopia.textContent = "Não foi possível copiar automaticamente. O link ficou selecionado: toque em Copiar no menu do celular.";
      }
      setTimeout(() => { botaoCopiar.textContent = "Copiar"; }, 2200);
    });
    input.addEventListener("focus", () => { input.select(); input.setSelectionRange(0, input.value.length); });
    if (navigator.share) { const b = corpo.querySelector("#flShare"); b.hidden = false; b.addEventListener("click", () => navigator.share({ title: `Fotos do ${titulo}`, text: texto }).catch(() => {})); }
    corpo.querySelector("#flOff").addEventListener("click", async (e) => {
      if (!confirm("Desativar o link? Quem já recebeu deixa de conseguir abrir as fotos.")) return;
      e.currentTarget.disabled = true;
      try { await chamar({ cultoId, acao: "desativar" }); telaCriar(link.fotos); } catch (err) { e.currentTarget.disabled = false; alert(err.message); }
    });
  }

  chamar({ cultoId, acao: "obter" }).then((d) => (d.link ? telaLink(d.link) : telaCriar(d.fotos || 0)))
    .catch((e) => { corpo.innerHTML = `<div class="fl-erro" role="alert">${esc(e.message)}</div>`; });
}
