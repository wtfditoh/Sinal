// Manda fotos do culto direto para outro app (Instagram etc.) pelo menu de compartilhar do celular.
import { auth } from "./firebase-config.js";

const MAX = 10;
export const podeCompartilhar = () => !!navigator.canShare?.({ files: [new File([""], "a.jpg", { type: "image/jpeg" })] });

async function baixar(url, n) {
  let r = await fetch(url).catch(() => null);
  if (!r?.ok) r = await fetch(`/.netlify/functions/baixar-imagem?url=${encodeURIComponent(url)}`, { headers: { Authorization: `Bearer ${await auth.currentUser?.getIdToken()}` } });
  if (!r.ok) throw new Error("falha ao buscar a foto");
  const b = await r.blob();
  return new File([b], `culto-${n}.${b.type.split("/")[1]?.replace("jpeg", "jpg") || "jpg"}`, { type: b.type || "image/jpeg" });
}

export function abrirCompartilharNoApp(urls, miniaturas = urls) {
  if (!document.querySelector("link[data-look-revisao]")) {
    const l = document.createElement("link");
    l.rel = "stylesheet"; l.href = new URL("look-revisao.css", import.meta.url).href; l.dataset.lookRevisao = "1";
    document.head.appendChild(l);
  }
  const el = document.createElement("div");
  el.className = "lr-fundo";
  el.innerHTML = `
    <div class="lr" role="dialog" aria-modal="true" aria-label="Compartilhar fotos">
      <div class="lr-cab"><div class="lr-tit"><b>Compartilhar fotos</b><small>Toque na ordem do carrossel (até ${MAX})</small></div><button class="lr-x" type="button" aria-label="Fechar">✕</button></div>
      <div class="lr-corpo"><div class="lr-grid">${urls.map((u, i) => `<button type="button" data-i="${i}" aria-pressed="false" aria-label="Foto ${i + 1}"><img alt="" loading="lazy" decoding="async"><i></i></button>`).join("")}</div><p class="lr-aviso" role="status"></p></div>
      <div class="lr-pe"><button type="button" class="btn btn-primary lr-enviar" disabled>Escolha as fotos</button></div>
    </div>`;
  el.querySelectorAll(".lr-grid img").forEach((img, i) => (img.src = miniaturas[i]));
  document.body.appendChild(el); document.body.classList.add("lr-aberto");

  const botao = el.querySelector(".lr-enviar"), aviso = el.querySelector(".lr-aviso");
  const escolhidas = [], arquivos = new Map();
  let prontos = [], vez = 0;
  const fechar = () => { el.remove(); document.body.classList.remove("lr-aberto"); };
  el.querySelector(".lr-x").onclick = fechar;

  // as fotos são carregadas ao marcar: o compartilhar precisa sair no mesmo toque
  async function atualizar() {
    const minha = ++vez, n = escolhidas.length;
    el.querySelectorAll("[data-i]").forEach((b) => {
      const k = escolhidas.indexOf(+b.dataset.i);
      b.setAttribute("aria-pressed", k >= 0); b.querySelector("i").textContent = k >= 0 ? k + 1 : "";
    });
    botao.disabled = true; botao.textContent = n ? "Preparando…" : "Escolha as fotos";
    if (!n) return;
    try {
      const lista = await Promise.all(escolhidas.map((i) => {
        if (!arquivos.has(i)) arquivos.set(i, baixar(urls[i], i + 1).catch((e) => { arquivos.delete(i); throw e; }));
        return arquivos.get(i);
      }));
      if (minha !== vez) return;
      prontos = lista; botao.disabled = false; botao.textContent = `Compartilhar ${n} ${n === 1 ? "foto" : "fotos"}`;
    } catch (e) {
      if (minha !== vez) return;
      aviso.textContent = "Não consegui carregar uma das fotos. Desmarque e marque de novo."; botao.textContent = "Escolha as fotos";
    }
  }
  el.querySelector(".lr-grid").onclick = (e) => {
    const b = e.target.closest("[data-i]"); if (!b) return;
    const i = +b.dataset.i, k = escolhidas.indexOf(i);
    aviso.textContent = "";
    if (k >= 0) escolhidas.splice(k, 1);
    else if (escolhidas.length < MAX) escolhidas.push(i);
    else return void (aviso.textContent = `Dá pra mandar até ${MAX} por vez.`);
    atualizar();
  };
  botao.onclick = async () => {
    try { await navigator.share({ files: prontos }); }
    catch (e) { if (e.name !== "AbortError") aviso.textContent = "O celular não aceitou esse envio. Tente menos fotos ou baixe e poste pela galeria."; }
  };
}
