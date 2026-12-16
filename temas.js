// Fundos animados por departamento (só CSS + formas simples, funcionam offline).
// Servem para a página pública (cartões) e para o telão (aba Visual > Departamentos).
//
// COMO CRIAR UM TEMA NOVO (3 passos):
//  1. Em TEMAS, acrescente  id: "Nome".
//  2. Em FAB, acrescente  id: (box) => { ... }  que cria as peças do fundo dentro de "box".
//  3. Em temas.css, escreva as regras  .ft-id { ... }  (fundo + animações das peças).
// Opcional: AUTO (escolher pelo nome do departamento) e COR_TEXTO (se o fundo for claro).
export const TEMAS = { padrao: "Padrão", jovens: "Jovens", novoviver: "Novo Viver", senhoras: "Senhoras", missoes: "Missões", familia: "Família", criancas: "Crianças", homens: "Homens", louvor: "Louvor", midia: "Mídia" };
const AUTO = [[/jovem|jovens|teen|adolesc|juventude/i, "jovens"], [/novo viver|nova vida|novos convertidos|discipul/i, "novoviver"], [/senhora|mulher|irm[aã]s|feminin/i, "senhoras"],
  [/miss[aã]o|miss[oõ]es|mission/i, "missoes"], [/fam[ií]lia|casais|casal/i, "familia"], [/crian|infantil|kids|mirim/i, "criancas"], [/homem|homens|var[oõ]es|masculin/i, "homens"], [/louvor|adora|m[uú]sica|banda/i, "louvor"], [/m[ií]dia|comunica[cç][aã]o|audiovisual|foto|v[ií]deo/i, "midia"]];
export const temaPorNome = (nome) => AUTO.find(([re]) => re.test(nome || ""))?.[1] || "padrao";

const rnd = (a, b) => a + Math.random() * (b - a);
const mk = (box, cls, n, f) => { for (let i = 0; i < n; i++) { const s = document.createElement("i"); s.className = cls; s.dataset.k = i % 4; s.style.cssText = f(i); box.appendChild(s); } };
const solto = (i = 0) => `--x:${rnd(0, 100).toFixed(1)}%;--s:${rnd(8, 26).toFixed(0)}px;--d:${rnd(7, 15).toFixed(1)}s;--a:${rnd(-15, 0).toFixed(1)}s;--k:${i % 3}`;
const BROTO = '<svg class="broto" viewBox="0 0 100 100"><path class="caule" d="M50 100 C50 82 47 62 52 40"/><g class="folha f1"><path d="M50 66 C34 66 25 54 25 43 C40 43 49 52 50 66Z"/></g><g class="folha f2"><path d="M51 52 C66 52 77 42 77 31 C62 31 52 40 51 52Z"/></g><g class="folha f3"><path d="M52 40 C42 31 43 19 52 9 C61 19 62 31 52 40Z"/></g></svg>';
const GLOBO = '<svg class="globo" viewBox="-50 -50 100 100"><circle r="40"/><path d="M-40 0H40M-35 -20H35M-35 20H35"/><ellipse class="mer" rx="40" ry="40"/><ellipse class="mer m2" rx="40" ry="40"/><ellipse class="mer m3" rx="40" ry="40"/></svg>';

// Jovens: a cidade que brilha à noite ("vós sois a luz do mundo", Mateus 5:14).
function cidade(b) {
  const predios = (cor, altMin, altMax, larg, janelas) => {
    let x = -2, formas = "", luzes = "";
    while (x < 102) {
      const w = rnd(larg[0], larg[1]), alt = rnd(altMin, altMax);
      formas += `<rect x="${x.toFixed(1)}" y="${(60 - alt).toFixed(1)}" width="${w.toFixed(1)}" height="${alt.toFixed(1)}"/>`;
      if (janelas) for (let wx = x + 1.2; wx < x + w - 1.6; wx += 2.4) for (let wy = 60 - alt + 2; wy < 58; wy += 3.2)
        if (Math.random() < 0.42) luzes += `<rect class="jn${Math.random() < 0.25 ? " c" : ""}" x="${wx.toFixed(1)}" y="${wy.toFixed(1)}" width="1.2" height="1.6" style="animation-delay:${rnd(-8, 0).toFixed(1)}s"/>`;
      x += w + rnd(0, 0.6);
    }
    return `<g fill="${cor}">${formas}</g>${luzes}`;
  };
  b.insertAdjacentHTML("beforeend", '<i class="j-sol"></i><i class="j-luz j-luz1"></i><i class="j-luz j-luz2"></i>');
  mk(b, "j-estrela", 18, () => `--x:${rnd(2, 98).toFixed(1)}%;--y:${rnd(2, 40).toFixed(1)}%;--a:${rnd(-4, 0).toFixed(1)}s`);
  mk(b, "j-cadente", 1, () => "");
  b.insertAdjacentHTML("beforeend", `<svg class="j-cidade" viewBox="0 0 100 60" preserveAspectRatio="xMidYMax slice">${predios("#2B1160", 14, 34, [6, 11], false)}${predios("#0C0620", 8, 26, [5, 10], true)}</svg>`);
}

// Mídia: linha do tempo de edição de vídeo com o ponteiro passando, onda de áudio e "AO VIVO".
function estudio(b) {
  const cores = ["#8B5CF6", "#06B6D4", "#F59E0B", "#EC4899", "#22C55E"];
  const faixa = (i, topo, dur) => {
    const clipes = []; let x = 0;
    for (let k = 0; x < 46; k++) { const w = rnd(6, 15); clipes.push([x, w, cores[(k + i * 2) % cores.length]]); x += w + rnd(1, 2.4); }
    const cop = (off) => clipes.map(([cx, w, c]) => `<i style="left:${cx + off}%;width:${w}%;--c:${c}"></i>`).join("");
    return `<div class="m-faixa" style="top:${topo}%;--d:${dur}s">${cop(0)}${cop(50)}</div>`;
  };
  b.insertAdjacentHTML("beforeend", `<div class="m-regua"></div>${faixa(0, 13, 34)}${faixa(1, 27, 26)}${faixa(2, 41, 42)}
    <div class="m-onda">${"<i></i>".repeat(34)}</div><div class="m-cabeca"></div><span class="m-rec">AO VIVO</span>`);
  b.querySelectorAll(".m-onda i").forEach((e) => (e.style.cssText = `animation-delay:${rnd(-1.4, 0).toFixed(2)}s;animation-duration:${rnd(0.7, 1.5).toFixed(2)}s`));
}
const FAB = {
  padrao: (b) => mk(b, "orb", 14, solto),
  jovens: cidade,
  novoviver: (b) => { b.insertAdjacentHTML("beforeend", BROTO); mk(b, "polen", 12, solto); },
  senhoras: (b) => mk(b, "petala", 14, solto),
  missoes: (b) => { b.insertAdjacentHTML("beforeend", GLOBO); mk(b, "ping", 7, () => `--x:${rnd(6, 94).toFixed(0)}%;--y:${rnd(8, 88).toFixed(0)}%;--a:${rnd(-4, 0).toFixed(1)}s`); },
  familia: (b) => b.insertAdjacentHTML("beforeend", '<div class="cena-familia"><div class="parede-fam"></div><div class="janela-fam"><div class="ceu-fam"><i class="sol-fam"></i><i class="lua-fam"></i><i class="estrela-fam e1"></i><i class="estrela-fam e2"></i><i class="estrela-fam e3"></i><i class="nuvem-fam"></i></div><i class="divisoria-v"></i><i class="divisoria-h"></i></div><div class="raio-fam"></div><div class="cortina cortina-e"></div><div class="cortina cortina-d"></div><div class="sofa-fam"><i></i></div><div class="abajur-fam"><i></i></div><div class="chao-fam"></div></div>'), 
  criancas: (b) => { mk(b, "balao", 8, (i) => `--x:${rnd(4, 92).toFixed(0)}%;--s:${rnd(20, 34).toFixed(0)}px;--d:${rnd(10, 16).toFixed(1)}s;--a:${rnd(-16, 0).toFixed(1)}s;--k:${i % 4}`); mk(b, "nuvem", 4, (i) => `--x:${rnd(0, 78).toFixed(0)}%;--s:${rnd(44, 74).toFixed(0)}px;--d:${rnd(24, 40).toFixed(0)}s;--a:${rnd(-30, 0).toFixed(1)}s`); mk(b, "estrela-ceu", 7, solto); },
  homens: (b) => mk(b, "brilho", 1, () => ""),
  louvor: (b) => { mk(b, "orb", 12, solto); b.insertAdjacentHTML("beforeend", '<div class="eq">' + "<i></i>".repeat(20) + "</div>"); },
  midia: estudio,
};
export function fundoTema(tema) {
  const box = document.createElement("div");
  tema = FAB[tema] ? tema : "padrao";
  box.className = "ft ft-" + tema; box.setAttribute("aria-hidden", "true");
  FAB[tema](box);
  return box;
}

// Texto escuro nos fundos claros (o padrão é branco).
export const COR_TEXTO = { senhoras: "#4A1D3A", criancas: "#0F2D52" };
export const corDoTema = (tema) => COR_TEXTO[tema] || "#ffffff";
// Cor final do texto: respeita a escolha do operador, mas não deixa texto branco sobre fundo claro.
export function corComTema(fundo, cor) {
  const t = fundo?.startsWith("t:") ? fundo.slice(2) : "";
  return COR_TEXTO[t] && (!cor || cor.toLowerCase() === "#ffffff") ? COR_TEXTO[t] : cor || "#ffffff";
}

// Fundo de tela cheia: desenha o tema numa área fixa de 640x360 e ajusta o tamanho para cobrir a tela.
export function aplicarFundoTema(container, tema) {
  pararFundoTema(container);
  container.classList.add("tema-tela", "tt-" + tema);
  const escala = document.createElement("div");
  escala.className = "ft-escala";
  escala.append(fundoTema(tema));
  container.append(escala);
  if (!COR_TEXTO[tema]) container.append(Object.assign(document.createElement("div"), { className: "veu-tema" }));
  const ajustar = () => { const k = Math.max(container.clientWidth / 640, container.clientHeight / 360) || 1; escala.style.transform = `translate(-50%,-50%) scale(${k})`; };
  ajustar();
  container._roTema = new ResizeObserver(ajustar);
  container._roTema.observe(container);
}
export function pararFundoTema(container) {
  container?._roTema?.disconnect();
  if (container) { container._roTema = null; container.classList.remove("tema-tela"); [...container.classList].filter((c) => c.startsWith("tt-")).forEach((c) => container.classList.remove(c)); }
}
