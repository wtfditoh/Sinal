// Revisão antes do envio: mostra as fotos do culto com o look e devolve o que o líder aprovou.
import { aplicarLook, lookSalvo } from "./look-foto.js";
import { LIMITE_BYTES } from "./foto-upload.js";

if (!document.querySelector("link[data-look-revisao]")) {
  const l = document.createElement("link");
  l.rel = "stylesheet"; l.href = new URL("look-revisao.css", import.meta.url).href; l.dataset.lookRevisao = "1";
  document.head.appendChild(l);
}

const PREVIA = 960; // lado maior da prévia: suficiente para a tela e bem mais leve que 1400
const abrirBitmap = (f) => createImageBitmap(f, { imageOrientation: "from-image" });
function desenharEm(canvas, bmp, max) {
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  canvas.width = Math.round(bmp.width * k); canvas.height = Math.round(bmp.height * k);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return ctx;
}

// nome, proporção e o desenho do formato (largura x altura do ícone)
const FORMATOS = { original: ["Original", 0, 26, 20], retrato: ["Post em pé", 4 / 5, 20, 25], quadrado: ["Quadrado", 1, 23, 23] };

// área da foto que entra no corte (em pixels da imagem W x H)
function recorte(W, H, i) {
  const r = FORMATOS[i.formato][1];
  if (!r) return { x: 0, y: 0, w: W, h: H };
  const w = Math.min(W, H * r) / i.zoom, h = w / r;
  return { x: Math.min(W - w, Math.max(0, i.cx * W - w / 2)), y: Math.min(H - h, Math.max(0, i.cy * H - h / 2)), w, h };
}

// Gera o arquivo final (corte e filtro) na resolução original: nenhum pixel do enquadramento é reduzido.
export async function gerarFinal(item, look, intensidade) {
  const bmp = await abrirBitmap(item.arquivo);
  const { x, y, w, h } = recorte(bmp.width, bmp.height, item);
  const c = document.createElement("canvas");
  const desenhar = (k) => {
    c.width = Math.round(w * k); c.height = Math.round(h * k);
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.imageSmoothingQuality = "high"; ctx.drawImage(bmp, x, y, w, h, 0, 0, c.width, c.height);
    return ctx.getImageData(c.width - 1, c.height - 1, 1, 1).data[3] ? ctx : null; // vazio = o aparelho não aguentou
  };
  // só reduz se o celular não conseguir abrir a foto inteira (acima de ~16 MP no iPhone)
  const ctx = desenhar(1) || desenhar(Math.min(1, Math.sqrt(16e6 / (w * h))));
  bmp.close?.();
  if (!ctx) throw new Error("não consegui preparar a foto");
  if (item.comLook) { const d = ctx.getImageData(0, 0, c.width, c.height); aplicarLook(d.data, look, intensidade); ctx.putImageData(d, 0, 0); }
  // salva na maior qualidade que cabe no limite, ajustando pelo tamanho (normalmente 1 ou 2 tentativas)
  let blob = null, q = 0.92, tent = 0, tela = c;
  for (;;) {
    blob = await new Promise((ok) => tela.toBlob(ok, "image/jpeg", q));
    if (!blob || blob.size <= LIMITE_BYTES) break;
    if (tent++ >= 4 || q <= 0.6) { // ainda grande: reduz a resolução aos poucos
      const f = Math.max(0.6, Math.sqrt(LIMITE_BYTES / blob.size) * 1.05), menor = document.createElement("canvas");
      menor.width = Math.round(tela.width * f); menor.height = Math.round(tela.height * f);
      const m = menor.getContext("2d"); m.imageSmoothingQuality = "high"; m.drawImage(tela, 0, 0, menor.width, menor.height);
      if (tela !== c) tela.width = tela.height = 0; tela = menor; q = 0.88; tent = 0; continue;
    }
    const r = blob.size / LIMITE_BYTES; q = Math.max(0.6, q - (r > 1.6 ? 0.2 : r > 1.3 ? 0.12 : 0.06));
  }
  c.width = c.height = 0; if (tela !== c) tela.width = tela.height = 0;
  if (!blob) throw new Error("não consegui preparar a foto");
  return new File([blob], item.arquivo.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
}

// Devolve null se cancelar, ou { look, intensidade, itens: [{ arquivo, comLook }] }.
export function revisarFotos(arquivos) {
  const look = lookSalvo();
  const itens = arquivos.map((arquivo) => ({ arquivo, comLook: true, formato: "original", zoom: 1, cx: 0.5, cy: 0.5, mini: null, pronto: null }));
  let fechado = false, atual = itens[0], ligado = true, intensidade = 1, verAntes = false, antes = null, vez = 0, aba = "filtro";
  let tela = document.createElement("canvas"); const feito = document.createElement("canvas"); // original e com filtro
  let quadro = 0; // controle do slider (1 atualização por quadro)

  return new Promise((resolver) => {
    const el = document.createElement("div");
    el.className = "lr-fundo";
    el.innerHTML = `
      <div class="lr" role="dialog" aria-modal="true" aria-label="Revisar fotos">
        <div class="lr-cab"><div class="lr-tit"><b>Revisar fotos</b><small>Veja como vão ficar antes de enviar</small></div><button class="lr-x" type="button" aria-label="Cancelar envio">✕</button></div>
        <div class="lr-corpo">
          <div class="lr-palco"><canvas></canvas><div class="lr-grade"></div><p class="lr-msg" hidden></p><button type="button" class="lr-tirar">Remover</button></div>
          <div class="lr-tira"></div>
          <div class="lr-abas"><button type="button" data-aba="filtro">Filtro</button><button type="button" data-aba="formato">Formato</button></div>
          <div class="lr-painel" data-painel="filtro">
            <label class="lr-liga"><span><b>Aplicar filtro</b><small class="lr-nome"></small></span><input type="checkbox" role="switch" checked></label>
            <label class="lr-int lr-filtro">Intensidade<input class="lr-forca" type="range" min="0" max="100" value="100"><b>100%</b></label>
            <div class="lr-acoes"><button type="button" class="lr-antes">Segurar: ver antes</button><button type="button" class="lr-esta"></button></div>
          </div>
          <div class="lr-painel" data-painel="formato">
            <div class="lr-formatos">${Object.entries(FORMATOS).map(([k, [n, , w, h]]) => `<button type="button" data-f="${k}"><span><i style="width:${w}px;height:${h}px"></i></span>${n}</button>`).join("")}</div>
            <div class="lr-corte"><label class="lr-int">Zoom<input class="lr-zoom" type="range" min="100" max="300" value="100"></label><small>Arraste a foto pra centralizar</small></div>
            <button type="button" class="lr-todas">Usar este formato em todas</button>
          </div>
        </div>
        <div class="lr-pe"><button type="button" class="btn btn-primary lr-enviar"></button></div>
      </div>`;
    document.body.appendChild(el); document.body.classList.add("lr-aberto");
    const $ = (s) => el.querySelector(s);
    const canvas = $("canvas"), palco = $(".lr-palco"), chave = $(".lr-liga input"), faixa = $(".lr-forca"), zoom = $(".lr-zoom");
    $(".lr-nome").textContent = `Preset “${look.nome}”`;

    function desenhar() {
      if (!antes) return;
      const fonte = ligado && atual.comLook && !verAntes ? feito : tela;
      const c = recorte(tela.width, tela.height, atual), k = Math.min(1, 800 / Math.max(c.w, c.h));
      const W = Math.round(c.w * k), H = Math.round(c.h * k);
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      const caixa = $(".lr-corpo").clientWidth - 28, t = Math.min(caixa / c.w, Math.min(340, innerHeight * 0.4) / c.h);
      canvas.style.width = `${c.w * t}px`; canvas.style.height = `${c.h * t}px`;
      canvas.getContext("2d").drawImage(fonte, c.x, c.y, c.w, c.h, 0, 0, W, H);
    }
    function recalcular() {
      if (!antes) return;
      const d = recalcular.buf && recalcular.buf.width === antes.width && recalcular.buf.height === antes.height ? recalcular.buf : (recalcular.buf = new ImageData(antes.width, antes.height));
      d.data.set(antes.data);
      aplicarLook(d.data, look, intensidade);
      feito.width = tela.width; feito.height = tela.height; feito.getContext("2d").putImageData(d, 0, 0); desenhar();
    }
    function atualizar() {
      const n = itens.length, comLook = ligado ? itens.filter((i) => i.comLook && !i.falhou).length : 0;
      $(".lr-enviar").textContent = `Enviar ${n} ${n === 1 ? "foto" : "fotos"}${comLook ? (comLook === n ? " com filtro" : ` (${comLook} com filtro)`) : " sem filtro"}`;
      $(".lr-esta").textContent = atual.comLook ? "Tirar desta foto" : "Pôr nesta foto";
      $(".lr-esta").disabled = !ligado || !!atual.falhou;
      $(".lr-filtro").hidden = !ligado;
      $(".lr-antes").disabled = !ligado || !atual.comLook || !!atual.falhou;
      el.querySelectorAll("[data-aba]").forEach((b) => b.classList.toggle("on", b.dataset.aba === aba));
      el.querySelectorAll("[data-painel]").forEach((p) => (p.hidden = p.dataset.painel !== aba));
      el.querySelectorAll("[data-f]").forEach((b) => { b.classList.toggle("on", b.dataset.f === atual.formato); b.disabled = !!atual.falhou; });
      const corta = atual.formato !== "original" && !atual.falhou;
      $(".lr-corte").hidden = !corta; palco.classList.toggle("corta", corta); zoom.value = atual.zoom * 100;
      $(".lr-todas").hidden = itens.length < 2;
      $(".lr-tira").innerHTML = itens.map((i, k) => `<button type="button" data-k="${k}" class="${i === atual ? "on" : ""}" aria-label="Foto ${k + 1}">${i.mini ? `<img src="${i.mini}" alt="">` : "<span class=\"lr-ph\"></span>"}${ligado && i.comLook && !i.falhou ? "<i>filtro</i>" : ""}</button>`).join("");
    }
    async function mostrar(item) {
      atual = item; const minha = ++vez, msg = $(".lr-msg");
      if (item.pronto) { tela = item.pronto.tela; antes = item.pronto.antes; msg.hidden = true; atualizar(); recalcular(); return; }
      antes = null; msg.hidden = false; msg.textContent = "Preparando…"; canvas.width = canvas.height = 0; atualizar();
      try {
        const bmp = await abrirBitmap(item.arquivo);
        if (minha !== vez) return bmp.close?.();
        const t = document.createElement("canvas"), ctx = desenharEm(t, bmp, PREVIA); bmp.close?.();
        item.pronto = { tela: t, antes: ctx.getImageData(0, 0, t.width, t.height) };
        if (!item.mini) item.mini = miniDe(t);
        tela = t; antes = item.pronto.antes; msg.hidden = true; atualizar(); recalcular();
        minis();
      } catch (e) {
        if (minha !== vez) return;
        item.falhou = true; msg.textContent = "Sem prévia para este formato. Ela vai original."; atualizar();
      }
    }
    // miniatura pequena (JPEG de ~120 px) a partir de um canvas
    function miniDe(origem) {
      const k = 120 / Math.max(origem.width, origem.height), m = document.createElement("canvas");
      m.width = Math.max(1, Math.round(origem.width * k)); m.height = Math.max(1, Math.round(origem.height * k));
      m.getContext("2d").drawImage(origem, 0, 0, m.width, m.height); return m.toDataURL("image/jpeg", 0.7);
    }
    // gera as miniaturas das outras fotos uma por vez, em segundo plano, sem abrir a foto inteira
    let gerando = false;
    async function minis() {
      if (gerando) return; gerando = true;
      for (const i of itens.slice()) {
        if (i.mini || !itens.includes(i)) continue;
        try {
          let bmp;
          try { bmp = await createImageBitmap(i.arquivo, { imageOrientation: "from-image", resizeWidth: 240, resizeQuality: "low" }); }
          catch (e) { bmp = await abrirBitmap(i.arquivo); }
          const t = document.createElement("canvas"); desenharEm(t, bmp, 160); bmp.close?.(); i.mini = miniDe(t);
          if (!fechado) { const im = $(`.lr-tira [data-k="${itens.indexOf(i)}"]`); if (im) atualizar(); }
        } catch (e) { i.mini = "data:image/gif;base64,R0lGODlhAQABAAAAACw="; }
        await new Promise((ok) => setTimeout(ok, 20)); // respira entre uma e outra
      }
      gerando = false;
    }
    function fechar(resultado) {
      vez++; fechado = true; itens.forEach((i) => { i.pronto = null; });
      el.remove(); document.body.classList.remove("lr-aberto"); document.removeEventListener("keydown", tecla);
      resolver(resultado);
    }
    const tecla = (e) => { if (e.key === "Escape") fechar(null); };
    document.addEventListener("keydown", tecla);
    $(".lr-abas").onclick = (e) => { const b = e.target.closest("[data-aba]"); if (b) { aba = b.dataset.aba; atualizar(); } };
    $(".lr-x").onclick = () => fechar(null);
    chave.onchange = () => { ligado = chave.checked; atualizar(); desenhar(); };
    faixa.oninput = () => { intensidade = faixa.value / 100; $(".lr-int b").textContent = `${faixa.value}%`; if (!quadro) quadro = requestAnimationFrame(() => { quadro = 0; recalcular(); }); };
    $(".lr-tira").onclick = (e) => { const b = e.target.closest("[data-k]"); if (b) mostrar(itens[b.dataset.k]); };
    $(".lr-esta").onclick = () => { atual.comLook = !atual.comLook; atualizar(); desenhar(); };
    $(".lr-tirar").onclick = () => {
      const k = itens.indexOf(atual); itens.splice(k, 1);
      if (itens.length) mostrar(itens[Math.min(k, itens.length - 1)]); else fechar(null);
    };
    // arrastar e pinçar para enquadrar
    const dedos = new Map();
    function ajustar(dx, dy, fator) {
      atual.zoom = Math.min(3, Math.max(1, atual.zoom * fator)); zoom.value = atual.zoom * 100;
      const c = recorte(tela.width, tela.height, atual), r = canvas.getBoundingClientRect();
      // parte da posição já limitada, para o arrasto não "acumular" fora da borda
      atual.cx = (c.x + c.w / 2 - (dx / r.width) * c.w) / tela.width;
      atual.cy = (c.y + c.h / 2 - (dy / r.height) * c.h) / tela.height;
      desenhar();
    }
    const distancia = () => { const [a, b] = [...dedos.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    palco.onpointerdown = (e) => { if (!palco.classList.contains("corta") || e.target.closest("button")) return; palco.setPointerCapture(e.pointerId); dedos.set(e.pointerId, { x: e.clientX, y: e.clientY }); palco.classList.add("mexendo"); };
    palco.onpointermove = (e) => {
      const p = dedos.get(e.pointerId); if (!p) return;
      const d0 = dedos.size === 2 ? distancia() : 0, dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (dedos.size === 2) ajustar(0, 0, d0 ? distancia() / d0 : 1); else ajustar(dx, dy, 1);
    };
    palco.onpointerup = palco.onpointercancel = (e) => { dedos.delete(e.pointerId); if (!dedos.size) palco.classList.remove("mexendo"); };
    zoom.oninput = () => ajustar(0, 0, zoom.value / 100 / atual.zoom);
    $(".lr-formatos").onclick = (e) => { const b = e.target.closest("[data-f]"); if (!b) return; Object.assign(atual, { formato: b.dataset.f, zoom: 1, cx: 0.5, cy: 0.5 }); atualizar(); desenhar(); };
    $(".lr-todas").onclick = () => { itens.forEach((i) => { if (i !== atual) Object.assign(i, { formato: atual.formato, zoom: 1, cx: 0.5, cy: 0.5 }); }); $(".lr-todas").textContent = "Formato aplicado em todas"; setTimeout(() => ($(".lr-todas").textContent = "Usar este formato em todas"), 1800); };
    const antesBtn = $(".lr-antes"), segurar = (v) => { verAntes = v; desenhar(); };
    antesBtn.onpointerdown = (e) => { antesBtn.setPointerCapture(e.pointerId); segurar(true); };
    antesBtn.onpointerup = antesBtn.onpointercancel = () => segurar(false);
    antesBtn.oncontextmenu = (e) => e.preventDefault();
    $(".lr-enviar").onclick = () => fechar({ look, intensidade, itens: itens.map((i) => ({ ...i, comLook: ligado && i.comLook && !i.falhou && intensidade > 0, formato: i.falhou ? "original" : i.formato })) });
    mostrar(atual);
  });
}
