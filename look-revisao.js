// Revisão antes do envio: mostra as fotos do culto com o look e devolve o que o líder aprovou.
import { aplicarLook, lookSalvo } from "./look-foto.js";

if (!document.querySelector("link[data-look-revisao]")) {
  const l = document.createElement("link");
  l.rel = "stylesheet"; l.href = new URL("look-revisao.css", import.meta.url).href; l.dataset.lookRevisao = "1";
  document.head.appendChild(l);
}

const abrirBitmap = (f) => createImageBitmap(f, { imageOrientation: "from-image" });
function desenharEm(canvas, bmp, max) {
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  canvas.width = Math.round(bmp.width * k); canvas.height = Math.round(bmp.height * k);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return ctx;
}

// Gera o arquivo com o look em resolução cheia (limitada a 16 MP, o teto do canvas no iPhone).
export async function gerarComLook(arquivo, look, intensidade) {
  const bmp = await abrirBitmap(arquivo), c = document.createElement("canvas");
  const max = Math.max(bmp.width, bmp.height) * Math.min(1, Math.sqrt(16e6 / (bmp.width * bmp.height)));
  const ctx = desenharEm(c, bmp, max); bmp.close?.();
  const d = ctx.getImageData(0, 0, c.width, c.height); aplicarLook(d.data, look, intensidade); ctx.putImageData(d, 0, 0);
  const blob = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.95));
  c.width = c.height = 0;
  if (!blob) throw new Error("não consegui aplicar o look");
  return new File([blob], arquivo.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
}

// Devolve null se cancelar, ou { look, intensidade, itens: [{ arquivo, comLook }] }.
export function revisarFotos(arquivos) {
  const look = lookSalvo();
  const itens = arquivos.map((arquivo) => ({ arquivo, comLook: true, url: URL.createObjectURL(arquivo) }));
  let atual = itens[0], ligado = true, intensidade = 1, divisao = 0.5, antes = null, depois = null, vez = 0;

  return new Promise((resolver) => {
    const el = document.createElement("div");
    el.className = "lr-fundo";
    el.innerHTML = `
      <div class="lr" role="dialog" aria-modal="true" aria-label="Revisar fotos">
        <div class="lr-cab"><div class="lr-tit"><b>Revisar fotos</b><small>Veja como vão ficar antes de enviar</small></div><button class="lr-x" type="button" aria-label="Cancelar envio">✕</button></div>
        <div class="lr-corpo">
          <label class="lr-liga"><span><b>Aplicar look</b><small class="lr-nome"></small></span><input type="checkbox" role="switch" checked></label>
          <div class="lr-palco"><canvas></canvas><span class="lr-tag a">Antes</span><span class="lr-tag d">Depois</span><i class="lr-linha"></i><p class="lr-msg" hidden></p></div>
          <label class="lr-int">Intensidade<input type="range" min="0" max="100" value="100"><b>100%</b></label>
          <div class="lr-tira"></div>
          <div class="lr-acoes"><button type="button" class="lr-esta"></button><button type="button" class="lr-tirar">Remover do envio</button></div>
        </div>
        <div class="lr-pe"><button type="button" class="btn btn-primary lr-enviar"></button></div>
      </div>`;
    document.body.appendChild(el); document.body.classList.add("lr-aberto");
    const $ = (s) => el.querySelector(s);
    const canvas = $("canvas"), palco = $(".lr-palco"), chave = $(".lr-liga input"), faixa = $(".lr-int input");
    $(".lr-nome").textContent = `Preset “${look.nome}”`;

    const usaLook = () => ligado && atual.comLook && !!antes;
    function desenhar() {
      if (!antes) return;
      const ctx = canvas.getContext("2d"), ver = usaLook();
      ctx.putImageData(ver ? depois : antes, 0, 0);
      // recorte do original à esquerda da divisória
      if (ver) ctx.putImageData(antes, 0, 0, 0, 0, Math.round(canvas.width * divisao), canvas.height);
      el.querySelectorAll(".lr-tag,.lr-linha").forEach((n) => (n.hidden = !ver));
      $(".lr-linha").style.left = `${divisao * 100}%`;
    }
    function recalcular() {
      if (!antes) return;
      depois = new ImageData(new Uint8ClampedArray(antes.data), antes.width, antes.height);
      aplicarLook(depois.data, look, intensidade); desenhar();
    }
    function atualizar() {
      const n = itens.length, comLook = ligado ? itens.filter((i) => i.comLook && !i.falhou).length : 0;
      $(".lr-enviar").textContent = `Enviar ${n} ${n === 1 ? "foto" : "fotos"}${comLook ? (comLook === n ? " com look" : ` (${comLook} com look)`) : " sem look"}`;
      $(".lr-esta").textContent = atual.comLook ? "Deixar esta original" : "Usar look nesta";
      $(".lr-esta").disabled = !ligado || !!atual.falhou;
      $(".lr-int").hidden = !ligado;
      $(".lr-tira").innerHTML = itens.map((i, k) => `<button type="button" data-k="${k}" class="${i === atual ? "on" : ""}" aria-label="Foto ${k + 1}"><img src="${i.url}" alt="">${ligado && i.comLook && !i.falhou ? "<i>look</i>" : ""}</button>`).join("");
    }
    async function mostrar(item) {
      atual = item; antes = null; const minha = ++vez, msg = $(".lr-msg");
      msg.hidden = false; msg.textContent = "Preparando…"; canvas.width = canvas.height = 0; atualizar();
      try {
        const bmp = await abrirBitmap(item.arquivo);
        if (minha !== vez) return bmp.close?.();
        const ctx = desenharEm(canvas, bmp, 900); bmp.close?.();
        antes = ctx.getImageData(0, 0, canvas.width, canvas.height); msg.hidden = true; recalcular();
      } catch (e) {
        if (minha !== vez) return;
        item.falhou = true; msg.textContent = "Sem prévia para este formato. Ela vai original."; atualizar();
      }
    }
    function fechar(resultado) {
      vez++; itens.forEach((i) => URL.revokeObjectURL(i.url));
      el.remove(); document.body.classList.remove("lr-aberto"); document.removeEventListener("keydown", tecla);
      resolver(resultado);
    }
    const tecla = (e) => { if (e.key === "Escape") fechar(null); };
    document.addEventListener("keydown", tecla);
    $(".lr-x").onclick = () => fechar(null);
    chave.onchange = () => { ligado = chave.checked; atualizar(); desenhar(); };
    faixa.oninput = () => { intensidade = faixa.value / 100; $(".lr-int b").textContent = `${faixa.value}%`; recalcular(); };
    $(".lr-tira").onclick = (e) => { const b = e.target.closest("[data-k]"); if (b) mostrar(itens[b.dataset.k]); };
    $(".lr-esta").onclick = () => { atual.comLook = !atual.comLook; atualizar(); desenhar(); };
    $(".lr-tirar").onclick = () => {
      const k = itens.indexOf(atual); URL.revokeObjectURL(atual.url); itens.splice(k, 1);
      if (itens.length) mostrar(itens[Math.min(k, itens.length - 1)]); else fechar(null);
    };
    const mover = (e) => { const r = palco.getBoundingClientRect(); divisao = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); desenhar(); };
    palco.onpointerdown = (e) => { palco.setPointerCapture(e.pointerId); mover(e); };
    palco.onpointermove = (e) => { if (palco.hasPointerCapture(e.pointerId)) mover(e); };
    $(".lr-enviar").onclick = () => fechar({ look, intensidade, itens: itens.map((i) => ({ arquivo: i.arquivo, comLook: ligado && i.comLook && !i.falhou && intensidade > 0 })) });
    mostrar(atual);
  });
}
