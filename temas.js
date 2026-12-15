// Fundos animados por departamento (só CSS + formas simples, funcionam offline).
export const TEMAS = { padrao: "Padrão", jovens: "Jovens", novoviver: "Novo Viver", senhoras: "Senhoras", missoes: "Missões", familia: "Família", criancas: "Crianças", homens: "Homens", louvor: "Louvor", midia: "Mídia" };
const AUTO = [[/jovem|jovens|teen|adolesc|juventude/i, "jovens"], [/novo viver|nova vida|novos convertidos|discipul/i, "novoviver"], [/senhora|mulher|irm[aã]s|feminin/i, "senhoras"],
  [/miss[aã]o|miss[oõ]es|mission/i, "missoes"], [/fam[ií]lia|casais|casal/i, "familia"], [/crian|infantil|kids|mirim/i, "criancas"], [/homem|homens|var[oõ]es|masculin/i, "homens"], [/louvor|adora|m[uú]sica|banda/i, "louvor"], [/m[ií]dia|comunica[cç][aã]o|audiovisual|foto|v[ií]deo/i, "midia"]];
export const temaPorNome = (nome) => AUTO.find(([re]) => re.test(nome || ""))?.[1] || "padrao";

const rnd = (a, b) => a + Math.random() * (b - a);
const mk = (box, cls, n, f) => { for (let i = 0; i < n; i++) { const s = document.createElement("i"); s.className = cls; s.dataset.k = i % 4; s.style.cssText = f(i); box.appendChild(s); } };
const solto = (i = 0) => `--x:${rnd(0, 100).toFixed(1)}%;--s:${rnd(8, 26).toFixed(0)}px;--d:${rnd(7, 15).toFixed(1)}s;--a:${rnd(-15, 0).toFixed(1)}s;--k:${i % 3}`;
const BROTO = '<svg class="broto" viewBox="0 0 100 100"><path class="caule" d="M50 100 C50 82 47 62 52 40"/><g class="folha f1"><path d="M50 66 C34 66 25 54 25 43 C40 43 49 52 50 66Z"/></g><g class="folha f2"><path d="M51 52 C66 52 77 42 77 31 C62 31 52 40 51 52Z"/></g><g class="folha f3"><path d="M52 40 C42 31 43 19 52 9 C61 19 62 31 52 40Z"/></g></svg>';
const GLOBO = '<svg class="globo" viewBox="-50 -50 100 100"><circle r="40"/><path d="M-40 0H40M-35 -20H35M-35 20H35"/><ellipse class="mer" rx="40" ry="40"/><ellipse class="mer m2" rx="40" ry="40"/><ellipse class="mer m3" rx="40" ry="40"/></svg>';
const FAB = {
  padrao: (b) => mk(b, "orb", 14, solto),
  jovens: (b) => { b.insertAdjacentHTML("beforeend", '<div class="fogo-jovem"><i class="chama chama-a"></i><i class="chama chama-b"></i><i class="brasa brasa-a"></i><i class="brasa brasa-b"></i><i class="brasa brasa-c"></i><i class="faisca faisca-a"></i><i class="faisca faisca-b"></i><div class="luz-fogo"></div></div>'); mk(b, "brasa-solta", 14, solto); },
  novoviver: (b) => { b.insertAdjacentHTML("beforeend", BROTO); mk(b, "polen", 12, solto); },
  senhoras: (b) => mk(b, "petala", 14, solto),
  missoes: (b) => { b.insertAdjacentHTML("beforeend", GLOBO); mk(b, "ping", 7, () => `--x:${rnd(6, 94).toFixed(0)}%;--y:${rnd(8, 88).toFixed(0)}%;--a:${rnd(-4, 0).toFixed(1)}s`); },
  familia: (b) => b.insertAdjacentHTML("beforeend", '<div class="cena-familia"><div class="parede-fam"></div><div class="janela-fam"><div class="ceu-fam"><i class="sol-fam"></i><i class="lua-fam"></i><i class="estrela-fam e1"></i><i class="estrela-fam e2"></i><i class="estrela-fam e3"></i><i class="nuvem-fam"></i></div><i class="divisoria-v"></i><i class="divisoria-h"></i></div><div class="raio-fam"></div><div class="cortina cortina-e"></div><div class="cortina cortina-d"></div><div class="sofa-fam"><i></i></div><div class="abajur-fam"><i></i></div><div class="chao-fam"></div></div>'), 
  criancas: (b) => { mk(b, "balao", 8, (i) => `--x:${rnd(4, 92).toFixed(0)}%;--s:${rnd(20, 34).toFixed(0)}px;--d:${rnd(10, 16).toFixed(1)}s;--a:${rnd(-16, 0).toFixed(1)}s;--k:${i % 4}`); mk(b, "nuvem", 4, (i) => `--x:${rnd(0, 78).toFixed(0)}%;--s:${rnd(44, 74).toFixed(0)}px;--d:${rnd(24, 40).toFixed(0)}s;--a:${rnd(-30, 0).toFixed(1)}s`); mk(b, "estrela-ceu", 7, solto); },
  homens: (b) => mk(b, "brilho", 1, () => ""),
  louvor: (b) => { mk(b, "orb", 12, solto); b.insertAdjacentHTML("beforeend", '<div class="eq">' + "<i></i>".repeat(20) + "</div>"); },
  midia: (b) => b.insertAdjacentHTML("beforeend", '<div class="cena-midia" aria-hidden="true"><div class="fundo-igreja"><i class="luz-janela"></i><i class="cruz-midia"></i><i class="cortina-midia"></i><div class="pulpito-midia"><i class="frente-pulpito"></i><i class="biblia-midia"></i></div><i class="luz-palco luz-um"></i><i class="luz-palco luz-dois"></i></div><div class="camera-midia"><i class="corpo-camera"></i><i class="lente-camera"><b></b></i><i class="visor-camera"></i><i class="led-camera"></i><i class="camera-pe"></i><i class="tripe tripe-a"></i><i class="tripe tripe-b"></i><i class="tripe tripe-c"></i></div><div class="monitor-midia"><i class="moldura-monitor"></i><i class="imagem-monitor"><b></b><em></em></i><i class="rec-monitor">REC</i><i class="onda-monitor"></i></div><i class="poeira-midia poeira-um"></i><i class="poeira-midia poeira-dois"></i><i class="poeira-midia poeira-tres"></i><i class="reflexo-lente"></i></div>'),
};
export function fundoTema(tema) {
  const box = document.createElement("div");
  tema = FAB[tema] ? tema : "padrao";
  box.className = "ft ft-" + tema; box.setAttribute("aria-hidden", "true");
  FAB[tema](box);
  return box;
}
