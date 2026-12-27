// SINAL — imagem da escala do mês (calendário em cima, nomes embaixo, uma cor por dia)
import { desenhar as desenharLogo, PADRAO } from "./sinal-logo.js";

const MESES = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
const SEMANA = ["Domingo","Segunda","Terça","Quarta","Quinta","Sexta","Sábado"];
const CORES = ["#A78BFA","#42D6B0","#6EA8FF","#F59BD3","#FFC46B","#5FD3E8","#FF8E9B"];
const COR = { fundo: "#080B14", card: "#121A2C", borda: "rgba(255,255,255,.07)", texto: "#F4F6FC", dim: "#A3AFC6", faint: "#7F8CA6", apagado: "#59657F" };
const FONTE = '"Plus Jakarta Sans", system-ui, sans-serif';

export async function criarImagemEscala(ano, mes, escalasPorDia) {
  // o canvas não espera a fonte sozinho: sem isso a imagem sai com a fonte do sistema
  try { await Promise.all([500, 600, 700, 800].map((p) => document.fonts.load(`${p} 20px "Plus Jakarta Sans"`))); } catch { /* segue com a fonte do sistema */ }

  const dias = [...escalasPorDia.keys()].sort().map((chave, i) => ({
    dia: Number(chave.slice(8)), cor: CORES[i % CORES.length], itens: escalasPorDia.get(chave)
  }));
  const porNumero = new Map(dias.map((d) => [d.dia, d]));

  const L = 540, M = 24, W = L - M * 2, ESCALA = 2; // sai com 1080px de largura
  const inicio = new Date(ano, mes, 1).getDay();
  const total = new Date(ano, mes + 1, 0).getDate();
  const semanas = Math.ceil((inicio + total) / 7);
  const yCal = 148, altSemana = 50, altCal = 56 + semanas * altSemana;
  const yLista = yCal + altCal + 14;
  const altPessoa = 46;
  const altDia = (d) => Math.max(88, 28 + Math.ceil(d.itens.length / 2) * altPessoa);
  const H = yLista + dias.reduce((s, d) => s + altDia(d) + 10, 0) + 48;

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

  // fundo com o mesmo brilho violeta do topo do app
  ctx.fillStyle = COR.fundo; ctx.fillRect(0, 0, L, H);
  const brilho = ctx.createRadialGradient(L / 2, -60, 0, L / 2, -60, 420);
  brilho.addColorStop(0, "rgba(139,124,255,.28)"); brilho.addColorStop(1, "rgba(139,124,255,0)");
  ctx.fillStyle = brilho; ctx.fillRect(0, 0, L, 380);

  // ---- cabeçalho ----
  const logo = document.createElement("canvas"); logo.width = logo.height = 96;
  desenharLogo(logo.getContext("2d"), 96, PADRAO);
  ctx.save(); ctx.beginPath(); ctx.roundRect(M, 26, 32, 32, 10); ctx.clip(); ctx.drawImage(logo, M, 26, 32, 32); ctx.restore();
  const grad = ctx.createLinearGradient(M + 42, 0, M + 120, 0);
  grad.addColorStop(0, "#8B7CFF"); grad.addColorStop(1, "#42D6B0");
  texto("SINAL", M + 42, 49, 19, 800, grad);

  ctx.letterSpacing = "-1.5px";
  texto("Escala", M, 112, 44, 800, COR.texto);
  ctx.letterSpacing = "0px";
  texto(MESES[mes], L - M, 92, 24, 800, "#A78BFA", "right");
  texto(ano, L - M, 114, 15, 600, COR.faint, "right");

  // ---- calendário ----
  caixa(M, yCal, W, altCal, 28, COR.card, COR.borda);
  const col = (W - 24) / 7;
  const centro = (c) => M + 12 + col * c + col / 2;
  ["D","S","T","Q","Q","S","S"].forEach((d, i) => texto(d, centro(i), yCal + 30, 13, 700, COR.faint, "center"));
  for (let dia = 1; dia <= total; dia++) {
    const pos = inicio + dia - 1, x = centro(pos % 7), y = yCal + 44 + Math.floor(pos / 7) * altSemana + altSemana / 2;
    const info = porNumero.get(dia);
    if (info) { ctx.beginPath(); ctx.arc(x, y, 21, 0, Math.PI * 2); ctx.fillStyle = info.cor; ctx.fill(); }
    texto(dia, x, y + 6, info ? 17 : 15, info ? 800 : 500, info ? COR.fundo : COR.apagado, "center");
  }

  // ---- um cartão por dia, com até dois nomes por linha ----
  let y = yLista;
  dias.forEach((d) => {
    const h = altDia(d);
    caixa(M, y, W, h, 22, COR.card, COR.borda);
    caixa(M + 12, y + 12, 58, 64, 16, d.cor);
    texto(d.dia, M + 41, y + 46, 26, 800, COR.fundo, "center");
    texto(SEMANA[new Date(ano, mes, d.dia).getDay()].slice(0, 3).toLowerCase(), M + 41, y + 65, 12, 700, COR.fundo, "center");

    const x0 = M + 86, livre = W - 86 - 14, meia = livre / 2;
    const linhas = Math.ceil(d.itens.length / 2);
    const y0 = y + (h - linhas * altPessoa) / 2;
    d.itens.forEach((item, i) => {
      const x = x0 + (i % 2) * meia, py = y0 + Math.floor(i / 2) * altPessoa;
      const max = (d.itens.length === 1 ? livre : meia) - 8;
      texto(item.funcao, x, py + 17, 12, 700, d.cor, "left", max);
      texto(item.pessoa, x, py + 37, 17, 700, COR.texto, "left", max);
    });
    y += h + 10;
  });

  texto("Gerado pelo app SINAL", L / 2, H - 20, 12, 600, COR.faint, "center");
  return canvas;
}
