// SINAL — imagem da escala do mês (calendário em cima, nomes embaixo, uma cor por dia)
import { desenhar as desenharLogo, PADRAO } from "./sinal-logo.js";

const MESES = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
const SEMANA = ["Domingo","Segunda","Terça","Quarta","Quinta","Sexta","Sábado"];
// cores do tema escuro do app (ui.css)
const CORES = [["#C4B8FF","124,92,255"],["#3DD6A6","14,159,119"],["#F2B04C","201,118,10"],["#FF7A98","214,51,90"],["#8FBCFF","70,130,240"]];
const COR = { fundo: "#0B0920", card: "#15122F", borda: "rgba(255,255,255,.08)", texto: "#F3F1FF", dim: "#A9A5D0", faint: "#78749E" };
const FONTE = '"Plus Jakarta Sans", system-ui, sans-serif';

export async function criarImagemEscala(ano, mes, escalasPorDia) {
  // o canvas não espera a fonte sozinho: sem isso a imagem sai com a fonte do sistema
  try { await Promise.all([500, 600, 700, 800].map((p) => document.fonts.load(`${p} 20px "Plus Jakarta Sans"`))); } catch { /* segue com a fonte do sistema */ }

  const dias = [...escalasPorDia.keys()].sort().map((chave, i) => ({
    dia: Number(chave.slice(8)), cor: CORES[i % CORES.length][0], suave: `rgba(${CORES[i % CORES.length][1]},.2)`, itens: escalasPorDia.get(chave)
  }));
  const porNumero = new Map(dias.map((d) => [d.dia, d]));

  const L = 540, M = 38, TOPO = 16, W = L - M * 2, ESCALA = 2; // sai com 1080px de largura
  const inicio = new Date(ano, mes, 1).getDay();
  const total = new Date(ano, mes + 1, 0).getDate();
  const semanas = Math.ceil((inicio + total) / 7);
  const yCal = 104, altSemana = 50, altCal = 48 + semanas * altSemana;
  const yLista = yCal + altCal + 10;
  const altPessoa = 44;
  const altDia = (d) => Math.max(64, 18 + Math.ceil(d.itens.length / 2) * altPessoa);
  const H = yLista + dias.reduce((s, d) => s + altDia(d) + 8, 0) + 36 + TOPO * 2;

  const canvas = document.createElement("canvas");
  canvas.width = L * ESCALA; canvas.height = H * ESCALA;
  const ctx = canvas.getContext("2d");
  ctx.scale(ESCALA, ESCALA);

  function caixa(x, y, w, h, r, cor, borda) {
    ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = cor; ctx.fill();
    if (borda) { ctx.strokeStyle = borda; ctx.lineWidth = 1; ctx.stroke(); }
  }
  function texto(t, x, y, tam, peso, cor, alinhar = "left", max) {
    ctx.font = `${peso} ${tam}px ${FONTE}`; ctx.fillStyle = cor; ctx.textAlign = alinhar;
    let s = String(t ?? "");
    if (max && ctx.measureText(s).width > max) {
      // primeiro diminui um pouco; se ainda não couber, corta com reticências
      while (tam > 13 && ctx.measureText(s).width > max) ctx.font = `${peso} ${--tam}px ${FONTE}`;
      if (ctx.measureText(s).width > max) {
        while (s.length > 1 && ctx.measureText(s + "…").width > max) s = s.slice(0, -1);
        s = s.trimEnd() + "…";
      }
    }
    ctx.fillText(s, x, y);
  }

  ctx.fillStyle = COR.fundo; ctx.fillRect(0, 0, L, H);
  // brilho roxo que desce do topo por trás do calendário
  const brilho = ctx.createRadialGradient(L / 2, -60, 0, L / 2, -60, 460);
  brilho.addColorStop(0, "rgba(124,92,255,.38)"); brilho.addColorStop(1, "rgba(124,92,255,0)");
  ctx.fillStyle = brilho; ctx.fillRect(0, 0, L, 420);
  ctx.translate(0, TOPO);

  // ---- topo igual ao da tela: marca, título, frase e mês ----
  const logo = document.createElement("canvas"); logo.width = logo.height = 96;
  desenharLogo(logo.getContext("2d"), 96, { ...PADRAO, fundo: "violeta", estilo: "roxo" });
  ctx.save(); ctx.beginPath(); ctx.roundRect(M, 14, 28, 28, 9); ctx.clip(); ctx.drawImage(logo, M, 14, 28, 28); ctx.restore();
  texto("SINAL", M + 38, 35, 19, 800, COR.texto);
  texto("Escala", M, 76, 30, 800, COR.texto);
  texto("Quem serve em cada dia.", M, 94, 13, 500, COR.dim);
  ctx.font = `800 15px ${FONTE}`;
  const mesTexto = `${MESES[mes]} ${ano}`, larguraMes = ctx.measureText(mesTexto).width + 32;
  caixa(L - M - larguraMes, 60, larguraMes, 36, 18, "rgba(124,92,255,.18)");
  texto(mesTexto, L - M - larguraMes / 2, 83, 15, 800, "#C4B8FF", "center");

  // ---- calendário, com os dias em quadrados arredondados como no app ----
  caixa(M, yCal, W, altCal, 22, COR.card, COR.borda);
  const col = (W - 24) / 7;
  const centro = (c) => M + 12 + col * c + col / 2;
  ["D","S","T","Q","Q","S","S"].forEach((d, i) => texto(d, centro(i), yCal + 27, 11, 700, COR.faint, "center"));
  for (let dia = 1; dia <= total; dia++) {
    const pos = inicio + dia - 1, x = centro(pos % 7), y = yCal + 40 + Math.floor(pos / 7) * altSemana + altSemana / 2;
    const info = porNumero.get(dia);
    if (info) {
      caixa(x - 22, y - 22, 44, 44, 14, info.suave);
      ctx.beginPath(); ctx.arc(x, y + 14, 2.5, 0, Math.PI * 2); ctx.fillStyle = info.cor; ctx.fill();
    }
    texto(dia, x, y + (info ? 3 : 5), 15, info ? 800 : 600, info ? info.cor : COR.dim, "center");
  }

  // ---- lista no formato dos cartões da tela: bloco de data, etiqueta e nome ----
  let y = yLista;
  dias.forEach((d) => {
    const h = altDia(d);
    caixa(M, y, W, h, 22, COR.card, COR.borda);
    caixa(M + 10, y + 8, 50, 48, 16, d.suave);
    texto(SEMANA[new Date(ano, mes, d.dia).getDay()].slice(0, 3).toUpperCase(), M + 35, y + 23, 10, 800, d.cor, "center");
    texto(String(d.dia).padStart(2, "0"), M + 35, y + 47, 22, 800, d.cor, "center");

    const x0 = M + 74, livre = W - 74 - 12, meia = livre / 2;
    const y0 = y + (h - Math.ceil(d.itens.length / 2) * altPessoa) / 2;
    d.itens.forEach((item, i) => {
      const x = x0 + (i % 2) * meia, py = y0 + Math.floor(i / 2) * altPessoa;
      const max = (d.itens.length === 1 ? livre : meia) - 8;
      ctx.font = `700 11px ${FONTE}`;
      caixa(x, py + 3, Math.min(max, ctx.measureText(item.funcao).width + 18), 19, 10, d.suave);
      texto(item.funcao, x + 9, py + 16, 11, 700, d.cor, "left", max - 18);
      texto(item.pessoa, x, py + 39, 15, 700, COR.texto, "left", max);
    });
    y += h + 8;
  });

  texto("Gerado pelo app SINAL", L / 2, H - TOPO * 2 - 14, 11, 600, COR.faint, "center");
  return canvas;
}
