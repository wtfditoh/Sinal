// Revisão antes do envio: mostra as fotos do culto com o look e devolve o que o líder aprovou.
import { aplicarLook, lookSalvo } from "./look-foto.js";
import { LIMITE_BYTES } from "./foto-upload.js";

if (!document.querySelector("link[data-look-revisao]")) {
  const l = document.createElement("link");
  l.rel = "stylesheet"; l.href = new URL("look-revisao.css", import.meta.url).href; l.dataset.lookRevisao = "1";
  document.head.appendChild(l);
}

// filtro em segundo plano, dividido entre os núcleos do celular
let grupo, seq = 0;
const espera = new Map();
function criarGrupo() {
  try {
    return Array.from({ length: Math.min(4, navigator.hardwareConcurrency || 2) }, () => {
      const w = new Worker(new URL("look-worker.js", import.meta.url), { type: "module" });
      w.onmessage = ({ data }) => { espera.get(data.id)?.ok(data.pixels); espera.delete(data.id); };
      w.onerror = () => { grupo = null; espera.forEach((p) => p.falha()); espera.clear(); };
      return w;
    });
  } catch (e) { return null; }
}
async function filtrar(pixels, look, intensidade) {
  if (grupo === undefined) grupo = criarGrupo();
  const aqui = () => aplicarLook(pixels.slice(), look, intensidade);
  if (!grupo) return aqui();
  const passo = Math.ceil(pixels.length / 4 / grupo.length) * 4, saida = new Uint8ClampedArray(pixels.length);
  try {
    await Promise.all(grupo.map((w, n) => new Promise((ok, falha) => {
      const id = ++seq, faixa = pixels.slice(n * passo, (n + 1) * passo);
      const limite = setTimeout(() => { espera.delete(id); falha(); }, 20000);
      espera.set(id, { ok: (r) => { clearTimeout(limite); saida.set(r, n * passo); ok(); }, falha: () => { clearTimeout(limite); falha(); } });
      w.postMessage({ id, pixels: faixa, look, intensidade }, [faixa.buffer]);
    })));
    return saida;
  } catch (e) { grupo = null; return aqui(); }
}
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
export async function gerarFinal(item, look, intensidade, maxLado = 0) {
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
  const base = maxLado ? Math.min(1, maxLado / Math.max(w, h)) : 1; // envio rápido limita o lado maior
  const ctx = desenhar(base) || desenhar(Math.min(base, Math.sqrt(16e6 / (w * h))));
  bmp.close?.();
  if (!ctx) throw new Error("não consegui preparar a foto");
  if (item.comLook) { const d = ctx.getImageData(0, 0, c.width, c.height); d.data.set(await filtrar(d.data, look, intensidade)); ctx.putImageData(d, 0, 0); }
  // salva uma vez só, na maior qualidade que cabe no limite de envio
  let blob = null;
  for (const q of maxLado ? [0.9] : [0.95, 0.91, 0.87]) {
    blob = await new Promise((ok) => c.toBlob(ok, "image/jpeg", q));
    if (blob && blob.size <= LIMITE_BYTES) break;
  }
  c.width = c.height = 0;
  if (!blob) throw new Error("não consegui preparar a foto");
  return new File([blob], item.arquivo.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
}

// Devolve null se cancelar, ou { look, intensidade, itens: [{ arquivo, comLook }] }.
export function revisarFotos(arquivos) {
  const look = lookSalvo();
  const itens = arquivos.map((arquivo) => ({ arquivo, comLook: true, formato: "original", zoom: 1, cx: 0.5, cy: 0.5, url: URL.createObjectURL(arquivo) }));
  let atual = itens[0], ligado = true, intensidade = 1, verAntes = false, antes = null, vez = 0, aba = "filtro";
  const tela = document.createElement("canvas"), feito = document.createElement("canvas"); // original e com filtro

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
        <div class="lr-pe"><label class="lr-liga lr-rapido"><span><b>Envio rápido</b><small>Bem mais leve, reduz para 2560 px</small></span><input type="checkbox" role="switch"></label><button type="button" class="btn btn-primary lr-enviar"></button></div>
      </div>`;
    document.body.appendChild(el); document.body.classList.add("lr-aberto");
    const $ = (s) => el.querySelector(s);
    const canvas = $("canvas"), palco = $(".lr-palco"), chave = $(".lr-liga input"), rapido = $(".lr-rapido input"), faixa = $(".lr-forca"), zoom = $(".lr-zoom");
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
    let ocupado = false, pendente = false;
    async function recalcular() {
      if (!antes) return;
      if (ocupado) { pendente = true; return; }
      ocupado = true;
      const base = antes, pronto = await filtrar(base.data.slice(), look, intensidade);
      ocupado = false;
      if (base === antes) {
        feito.width = base.width; feito.height = base.height;
        feito.getContext("2d").putImageData(new ImageData(pronto, base.width, base.height), 0, 0); desenhar();
      }
      if (pendente) { pendente = false; recalcular(); }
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
      $(".lr-tira").innerHTML = itens.map((i, k) => `<button type="button" data-k="${k}" class="${i === atual ? "on" : ""}" aria-label="Foto ${k + 1}"><img src="${i.mini || ""}" alt="">${ligado && i.comLook && !i.falhou ? "<i>filtro</i>" : ""}</button>`).join("");
    }
    async function mostrar(item) {
      atual = item; antes = null; const minha = ++vez, msg = $(".lr-msg");
      msg.hidden = false; msg.textContent = "Preparando…"; canvas.width = canvas.height = 0; atualizar();
      try {
        const bmp = await abrirBitmap(item.arquivo);
        if (minha !== vez) return bmp.close?.();
        const ctx = desenharEm(tela, bmp, 1000); bmp.close?.();
        antes = ctx.getImageData(0, 0, tela.width, tela.height);
        feito.width = tela.width; feito.height = tela.height; feito.getContext("2d").drawImage(tela, 0, 0);
        msg.hidden = true; desenhar(); recalcular();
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
    $(".lr-abas").onclick = (e) => { const b = e.target.closest("[data-aba]"); if (b) { aba = b.dataset.aba; atualizar(); } };
    try { rapido.checked = localStorage.getItem("sinal-envio-rapido") === "1"; } catch (e) {}
    rapido.onchange = () => { try { localStorage.setItem("sinal-envio-rapido", rapido.checked ? "1" : "0"); } catch (e) {} };
    $(".lr-x").onclick = () => fechar(null);
    chave.onchange = () => { ligado = chave.checked; atualizar(); desenhar(); };
    faixa.oninput = () => { intensidade = faixa.value / 100; $(".lr-int b").textContent = `${faixa.value}%`; recalcular(); };
    $(".lr-tira").onclick = (e) => { const b = e.target.closest("[data-k]"); if (b) mostrar(itens[b.dataset.k]); };
    $(".lr-esta").onclick = () => { atual.comLook = !atual.comLook; atualizar(); desenhar(); };
    $(".lr-tirar").onclick = () => {
      const k = itens.indexOf(atual); URL.revokeObjectURL(atual.url); itens.splice(k, 1);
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
    $(".lr-enviar").onclick = () => fechar({ look, intensidade, rapido: rapido.checked, itens: itens.map((i) => ({ ...i, comLook: ligado && i.comLook && !i.falhou && intensidade > 0, formato: i.falhou ? "original" : i.formato })) });
    mostrar(atual);
    (async () => {
      for (const i of [...itens]) {
        if (!el.isConnected) return;
        try {
          const bmp = await abrirBitmap(i.arquivo), c = document.createElement("canvas");
          desenharEm(c, bmp, 160); bmp.close?.(); i.mini = c.toDataURL("image/jpeg", 0.7);
        } catch (e) { i.mini = i.url; }
        const img = el.querySelector(`[data-k="${itens.indexOf(i)}"] img`); if (img) img.src = i.mini;
      }
    })();
  });
}
