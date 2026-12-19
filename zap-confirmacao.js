// "Já confirmamos seu pagamento": imagem bonita + mensagem pronta para mandar no WhatsApp da pessoa.
import { db } from "./firebase-config.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { modulosQR } from "./qr.js";

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
let nomeIgrejaCache = null;
async function nomeIgreja() {
  if (nomeIgrejaCache !== null) return nomeIgrejaCache;
  try { nomeIgrejaCache = (await getDoc(doc(db, "configuracoes", "app"))).data()?.nomeIgreja || ""; } catch { nomeIgrejaCache = ""; }
  return nomeIgrejaCache;
}
const quebrar = (x, texto, largura) => {
  const linhas = []; let atual = "";
  for (const p of String(texto).split(" ")) { const t = atual ? atual + " " + p : p; if (x.measureText(t).width > largura && atual) { linhas.push(atual); atual = p; } else atual = t; }
  if (atual) linhas.push(atual); return linhas;
};

// Cartão em forma de ingresso (largura 1080, altura se ajusta): selo, itens, total e QR do código para a retirada.
const estrela = (x, cx, cy, r, cor) => { x.fillStyle = cor; x.beginPath(); for (let i = 0; i < 8; i++) { const a = (Math.PI / 4) * i, rr = i % 2 ? r * 0.28 : r; x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } x.closePath(); x.fill(); };
export async function cartaoConfirmacao({ igreja, cabecalho, titulo, nome, linhas = [], total, codigo }) {
  try { await document.fonts?.load('800 60px "Plus Jakarta Sans"'); } catch {}
  const W = 1080, fam = '"Plus Jakarta Sans", system-ui, sans-serif';
  const mx = Object.assign(document.createElement("canvas"), { width: 10, height: 10 }).getContext("2d");
  mx.font = `800 80px ${fam}`; const cabL = quebrar(mx, cabecalho, 900); mx.font = `600 40px ${fam}`; const titL = quebrar(mx, titulo, 880);
  const lista = linhas.slice(0, 7), extra = linhas.length > 7 ? linhas.length - 7 : 0;
  const yTit = 500 + cabL.length * 92, topo = yTit + titL.length * 52 + 40, altCima = 150 + (lista.length + (extra ? 1 : 0)) * 70 + 30, altBaixo = 440, alt = altCima + altBaixo;
  const H = Math.max(1350, topo + alt + 200), cv = Object.assign(document.createElement("canvas"), { width: W, height: H }), x = cv.getContext("2d");
  const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, "#2A1496"); g.addColorStop(0.55, "#5B3DF5"); g.addColorStop(1, "#9B7CFF");
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  for (const [cx, cy, r, a] of [[980, 140, 330, 0.09], [60, H - 220, 290, 0.08], [900, H - 120, 160, 0.07], [130, 260, 100, 0.09], [540, 40, 220, 0.05]]) { x.fillStyle = `rgba(255,255,255,${a})`; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); }
  // brilhos
  for (const [cx, cy, r] of [[170, 120, 26], [930, 330, 22], [90, 520, 16], [980, 60, 18], [800, 150, 12], [250, 380, 14]]) estrela(x, cx, cy, r, "rgba(255,255,255,.85)");
  // confetes atrás do texto
  const cc = ["#FFD166", "#7DE7FF", "#FF8FB1", "#B9F27C", "#fff"]; for (let i = 0; i < 70; i++) { const cx = (i * 211) % W, cy = (i * 97) % (topo - 40) + 20; x.fillStyle = cc[i % 5]; x.globalAlpha = 0.9; x.save(); x.translate(cx, cy); x.rotate(i * 1.3); x.fillRect(0, 0, 16, 9); x.restore(); } x.globalAlpha = 1;
  // selo com anéis
  for (const [r, a] of [[190, 0.06], [155, 0.1]]) { x.fillStyle = `rgba(255,255,255,${a})`; x.beginPath(); x.arc(W / 2, 270, r, 0, 7); x.fill(); }
  x.fillStyle = "#fff"; x.beginPath(); x.arc(W / 2, 270, 122, 0, 7); x.fill(); x.fillStyle = "#16A765"; x.beginPath(); x.arc(W / 2, 270, 98, 0, 7); x.fill();
  x.strokeStyle = "#fff"; x.lineWidth = 22; x.lineCap = "round"; x.lineJoin = "round"; x.beginPath(); x.moveTo(W / 2 - 44, 272); x.lineTo(W / 2 - 11, 307); x.lineTo(W / 2 + 48, 232); x.stroke();
  x.textAlign = "center"; x.fillStyle = "#fff"; x.font = `800 80px ${fam}`; let y = 520; for (const l of cabL) { x.fillText(l, W / 2, y); y += 92; }
  x.font = `600 40px ${fam}`; x.globalAlpha = 0.92; for (const l of titL) { x.fillText(l, W / 2, y + 10); y += 52; } x.globalAlpha = 1;
  // ingresso
  const L = 70, R = W - 70, sep = topo + altCima;
  x.save(); x.shadowColor = "rgba(10,6,50,.45)"; x.shadowBlur = 50; x.shadowOffsetY = 24; x.fillStyle = "#fff"; x.beginPath(); x.roundRect(L, topo, R - L, alt, 50); x.fill(); x.restore();
  x.fillStyle = g; for (const cx of [L, R]) { x.beginPath(); x.arc(cx, sep, 40, 0, 7); x.fill(); }
  x.setLineDash([16, 14]); x.strokeStyle = "#D9D3F5"; x.lineWidth = 4; x.beginPath(); x.moveTo(L + 60, sep); x.lineTo(R - 60, sep); x.stroke(); x.setLineDash([]);
  x.textAlign = "left"; x.fillStyle = "#14102B"; x.font = `800 52px ${fam}`; x.fillText(`Olá, ${String(nome).split(" ")[0]}!`, L + 60, topo + 92);
  x.font = `700 28px ${fam}`; x.fillStyle = "#8A84B3"; x.fillText("SEU PEDIDO", L + 60, topo + 138);
  let ly = topo + 200; const cores = ["#5B3DF5", "#0E9F7A", "#E8782A", "#D6336C"];
  lista.forEach((l, i) => {
    const m = String(l).match(/^(\d+×)\s*(.*)$/), qt = m ? m[1] : "•", nm = m ? m[2] : l;
    x.fillStyle = cores[i % 4]; x.beginPath(); x.roundRect(L + 60, ly - 40, 112, 54, 27); x.fill();
    x.fillStyle = "#fff"; x.font = `800 32px ${fam}`; x.textAlign = "center"; x.fillText(qt, L + 116, ly - 3);
    x.textAlign = "left"; x.fillStyle = "#2B2750"; x.font = `700 40px ${fam}`; let t = nm; while (x.measureText(t).width > R - L - 260 && t.length > 4) t = t.slice(0, -2); x.fillText(t === nm ? t : t + "…", L + 196, ly - 2); ly += 70;
  });
  if (extra) { x.fillStyle = "#8A84B3"; x.font = `700 34px ${fam}`; x.fillText(`+ ${extra} item(ns)`, L + 196, ly - 2); }
  // parte de baixo: total + QR do código
  const temQr = !!codigo, base = sep + 50;
  x.fillStyle = "#8A84B3"; x.font = `700 28px ${fam}`; x.fillText("TOTAL", L + 60, base + 30);
  x.fillStyle = "#5B3DF5"; x.font = `800 ${temQr ? 92 : 110}px ${fam}`; if (total != null) x.fillText(brl.format(total), L + 60, base + 150);
  x.fillStyle = "#E3F7EE"; x.beginPath(); x.roundRect(L + 60, base + 190, 400, 66, 33); x.fill(); x.fillStyle = "#0E8A5B"; x.font = `800 30px ${fam}`; x.fillText("✓ Pagamento confirmado", L + 92, base + 233);
  if (temQr) {
    const m = modulosQR(String(codigo)), n = m.length, cel = Math.floor(210 / n), qs = cel * n, qx = R - 60 - qs - 20, qy = base + 10;
    x.fillStyle = "#fff"; x.strokeStyle = "#E4E0F5"; x.lineWidth = 3; x.beginPath(); x.roundRect(qx - 14, qy - 14, qs + 28, qs + 28, 20); x.fill(); x.stroke();
    x.fillStyle = "#14102B"; m.forEach((lin, r) => lin.forEach((on, c) => on && x.fillRect(qx + c * cel, qy + r * cel, cel, cel)));
    x.textAlign = "center"; x.fillStyle = "#EDE9FF"; x.beginPath(); x.roundRect(qx - 14, qy + qs + 34, qs + 28, 70, 35); x.fill(); x.fillStyle = "#5B3DF5"; x.font = `800 44px ${fam}`; x.fillText(String(codigo), qx + qs / 2, qy + qs + 84);
    x.fillStyle = "#8A84B3"; x.font = `700 24px ${fam}`; x.fillText("Mostre na retirada", qx + qs / 2, qy + qs + 134);
  }
  x.textAlign = "center"; x.fillStyle = "#fff"; x.font = `800 44px ${fam}`; x.fillText(igreja || "Deus abençoe!", W / 2, H - 92); x.font = `600 30px ${fam}`; x.globalAlpha = 0.85; x.fillText("Obrigado e Deus abençoe 🙏", W / 2, H - 44); x.globalAlpha = 1;
  return new Promise((ok) => cv.toBlob(ok, "image/png"));
}

const fone = (t) => { const d = String(t || "").replace(/\D/g, ""); return d ? (d.length <= 11 ? "55" + d : d) : ""; };
export function montarMensagem({ tipo, igreja, titulo, nome, linhas, total, codigo }) {
  const p = String(nome || "").split(" ")[0] || "tudo bem";
  const cab = tipo === "cantina" ? "✅ *Reserva da cantina feita com sucesso!*" : "✅ *Inscrição reservada!*";
  const corpo = tipo === "cantina" ? `Olá, ${p}! Já confirmamos seu pagamento da *${titulo}*.` : `Olá, ${p}! Já confirmamos seu pagamento para *${titulo}*.`;
  const itens = (linhas || []).length ? "\n\n" + linhas.map((l) => `• ${l}`).join("\n") : "";
  return `${cab}\n\n${corpo}${itens}${total != null ? `\n\n💰 Total: ${brl.format(total)}` : ""}${codigo ? `\n🔖 Código: *${codigo}*` : ""}\n\n${tipo === "cantina" ? "É só apresentar o código na hora de retirar. " : ""}Deus abençoe! 🙏${igreja ? `\n— ${igreja}` : ""}`;
}

export async function oferecerWhatsApp(d) {
  const igreja = await nomeIgreja();
  const dados = { ...d, igreja };
  const blob = await cartaoConfirmacao({ igreja, cabecalho: d.tipo === "cantina" ? "Reserva feita com sucesso!" : "Inscrição reservada!", titulo: d.tipo === "cantina" ? `${d.titulo} · pagamento confirmado` : `${d.titulo} · pagamento confirmado`, nome: d.nome, linhas: d.linhas, total: d.total, codigo: d.codigo });
  const url = URL.createObjectURL(blob), arquivo = new File([blob], "confirmacao.png", { type: "image/png" });
  const fundo = Object.assign(document.createElement("div"), { className: "zc-fundo" }), caixa = document.createElement("div"); caixa.className = "zc";
  const fechar = () => { URL.revokeObjectURL(url); fundo.remove(); };
  const msg = Object.assign(document.createElement("textarea"), { value: montarMensagem(dados), rows: 7 });
  const btn = (txt, cls, fn) => Object.assign(document.createElement("button"), { className: "zc-btn " + cls, textContent: txt, onclick: fn, type: "button" });
  const numero = fone(d.telefone);
  const enviar = btn(numero ? "Enviar no WhatsApp" : "WhatsApp (sem número)", "zc-zap", () => window.open(numero ? `https://wa.me/${numero}?text=${encodeURIComponent(msg.value)}` : `https://wa.me/?text=${encodeURIComponent(msg.value)}`, "_blank", "noopener"));
  const imagem = btn("Compartilhar a imagem", "", async () => {
    if (navigator.canShare?.({ files: [arquivo] })) { try { await navigator.share({ files: [arquivo], text: msg.value }); return; } catch (e) { if (e.name === "AbortError") return; } }
    Object.assign(document.createElement("a"), { href: url, download: "confirmacao.png" }).click();
  });
  caixa.append(Object.assign(document.createElement("h3"), { textContent: "Pagamento confirmado ✅" }), Object.assign(document.createElement("p"), { textContent: `Avise ${String(d.nome || "a pessoa").split(" ")[0]} agora:` }),
    Object.assign(document.createElement("img"), { src: url, alt: "Cartão de confirmação" }), msg, enviar, imagem, btn("Agora não", "zc-sec", fechar));
  fundo.append(caixa); fundo.onclick = (e) => e.target === fundo && fechar(); document.body.append(fundo);
}

const css = `.zc-fundo{position:fixed;inset:0;z-index:2000;display:grid;place-items:center;padding:16px;background:rgba(10,6,40,.62);backdrop-filter:blur(4px);overflow:auto}
.zc{width:min(420px,100%);max-height:94vh;overflow:auto;padding:18px;border-radius:26px;background:var(--card,#fff);color:var(--ink,#14102B);box-shadow:0 30px 80px rgba(0,0,0,.45);font-family:inherit}
.zc h3{margin:0 0 2px;font-size:20px}.zc p{margin:0 0 12px;color:var(--dim,#6B6690);font-size:14px}.zc img{display:block;width:100%;max-height:46vh;object-fit:contain;border-radius:16px;margin-bottom:12px;background:#EEE}
.zc textarea{width:100%;margin-bottom:12px;padding:12px;border:1.5px solid var(--line,#E4E0F5);border-radius:14px;background:var(--bg,#F5F3FF);color:inherit;font:inherit;font-size:14px;line-height:1.4;resize:vertical}
.zc-btn{display:block;width:100%;min-height:50px;margin-bottom:8px;border:1.5px solid var(--line,#E4E0F5);border-radius:99px;background:var(--card,#fff);color:inherit;font:800 15px inherit;font-family:inherit;cursor:pointer}.zc-zap{background:#1FA855;border-color:#1FA855;color:#fff}.zc-sec{border:0;color:var(--dim,#6B6690)}`;
document.head.append(Object.assign(document.createElement("style"), { textContent: css }));
