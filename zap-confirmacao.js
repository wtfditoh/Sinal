// "Já confirmamos seu pagamento": imagem bonita + mensagem pronta para mandar no WhatsApp da pessoa.
import { db } from "./firebase-config.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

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

// Cartão 1080x1350, pensado para ficar bonito no WhatsApp.
export async function cartaoConfirmacao({ igreja, cabecalho, titulo, nome, linhas = [], total, codigo }) {
  try { await document.fonts?.load('800 60px "Plus Jakarta Sans"'); } catch {}
  const W = 1080, fam = '"Plus Jakarta Sans", system-ui, sans-serif';
  // mede o texto antes de desenhar para a altura da imagem se ajustar ao conteúdo
  const mx = Object.assign(document.createElement("canvas"), { width: 10, height: 10 }).getContext("2d");
  mx.font = `800 78px ${fam}`; const cabL = quebrar(mx, cabecalho, 900); mx.font = `600 40px ${fam}`; const titL = quebrar(mx, titulo, 880);
  const yTit = 470 + cabL.length * 88, topo = yTit + titL.length * 52 + 50, alt = 120 + Math.min(linhas.length + (linhas.length > 6 ? 1 : 0), 7) * 56 + 190;
  const H = Math.max(1350, topo + alt + 190), cv = Object.assign(document.createElement("canvas"), { width: W, height: H }), x = cv.getContext("2d");
  const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, "#2A1496"); g.addColorStop(0.6, "#5B3DF5"); g.addColorStop(1, "#8A6CFF");
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  for (const [cx, cy, r, a] of [[960, 120, 300, 0.09], [90, 1180, 260, 0.08], [880, 1250, 150, 0.07], [150, 220, 90, 0.08]]) { x.fillStyle = `rgba(255,255,255,${a})`; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); }
  const cores = ["#FFD166", "#7DE7FF", "#FF8FB1", "#B9F27C"]; for (let i = 0; i < 26; i++) { x.fillStyle = cores[i % 4]; x.globalAlpha = 0.85; x.save(); x.translate((i * 197) % W, (i * 89) % 330 + 20); x.rotate(i); x.fillRect(0, 0, 14, 8); x.restore(); } x.globalAlpha = 1;
  // selo de confirmado
  x.fillStyle = "#fff"; x.beginPath(); x.arc(W / 2, 250, 120, 0, 7); x.fill();
  x.fillStyle = "#16A765"; x.beginPath(); x.arc(W / 2, 250, 96, 0, 7); x.fill();
  x.strokeStyle = "#fff"; x.lineWidth = 22; x.lineCap = "round"; x.lineJoin = "round"; x.beginPath(); x.moveTo(W / 2 - 42, 252); x.lineTo(W / 2 - 10, 286); x.lineTo(W / 2 + 46, 214); x.stroke();
  x.textAlign = "center"; x.fillStyle = "#fff";
  x.font = `800 78px ${fam}`; let y = 470; for (const l of cabL) { x.fillText(l, W / 2, y); y += 88; }
  x.font = `600 40px ${fam}`; x.globalAlpha = 0.9; for (const l of titL) { x.fillText(l, W / 2, y + 10); y += 52; } x.globalAlpha = 1;
  // caixa branca com os detalhes
  x.fillStyle = "#fff"; x.beginPath(); x.roundRect(80, topo, W - 160, alt, 48); x.fill();
  x.textAlign = "left"; x.fillStyle = "#14102B"; x.font = `800 48px ${fam}`; x.fillText(`Olá, ${String(nome).split(" ")[0]}!`, 130, topo + 86);
  x.font = `600 38px ${fam}`; x.fillStyle = "#4B4670"; let ly = topo + 150;
  for (const l of linhas.slice(0, 6)) { let t = "• " + l; while (x.measureText(t).width > 820 && t.length > 6) t = t.slice(0, -2); x.fillText(t === "• " + l ? t : t + "…", 130, ly); ly += 56; }
  if (linhas.length > 6) { x.fillText(`+ ${linhas.length - 6} item(ns)`, 130, ly); }
  x.textAlign = "center"; x.fillStyle = "#5B3DF5"; x.font = `800 74px ${fam}`; if (total != null) x.fillText(brl.format(total), W / 2, topo + alt - 90);
  if (codigo) { x.font = `800 34px ${fam}`; x.fillStyle = "#EDE9FF"; x.beginPath(); x.roundRect(W / 2 - 170, topo + alt - 62, 340, 56, 28); x.fill(); x.fillStyle = "#5B3DF5"; x.fillText(`CÓDIGO ${codigo}`, W / 2, topo + alt - 22); }
  x.fillStyle = "#fff"; x.font = `700 40px ${fam}`; x.fillText(igreja || "Deus abençoe!", W / 2, H - 92); x.font = `600 30px ${fam}`; x.globalAlpha = 0.8; x.fillText("Obrigado e Deus abençoe 🙏", W / 2, H - 42); x.globalAlpha = 1;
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
