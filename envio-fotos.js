// Envio das fotos do culto: prepara (corte + filtro + JPG) em segundo plano e já vai enviando enquanto
// as próximas são preparadas. Mostra o andamento de verdade (preparando, enviando, prontas).
import { LIMITE_BYTES } from "./foto-upload.js";
import { gerarFinal } from "./look-revisao.js";

const RAZAO = { original: 0, retrato: 4 / 5, quadrado: 1 };
const precisa = (i) => i.comLook || i.formato !== "original";

function suportaWorker() {
  try { return typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined" && !!new OffscreenCanvas(1, 1).getContext("2d"); } catch (e) { return false; }
}

// Um trabalhador por "faixa" de envio. Se o aparelho não suportar, usa o modo antigo (tela principal).
export function criarMotor(faixas) {
  const ws = suportaWorker() ? Array.from({ length: faixas }, () => { try { return new Worker(new URL("./look-worker.js", import.meta.url), { type: "module" }); } catch (e) { return null; } }) : [];
  let seq = 0;
  const chamar = (w, msg) => new Promise((ok, no) => {
    const id = ++seq;
    const fim = () => { w.removeEventListener("message", resp); w.removeEventListener("error", falha); };
    const resp = (e) => { if (e.data.id !== id) return; fim(); e.data.ok ? ok(e.data) : no(new Error(e.data.erro || "erro")); };
    const falha = () => { fim(); no(new Error("trabalhador indisponível")); };
    w.addEventListener("message", resp); w.addEventListener("error", falha); w.postMessage({ ...msg, id });
  });
  return {
    async gerar(faixa, item, look, intensidade) {
      const w = ws[faixa];
      if (w && !w.quebrado) {
        try {
          const r = await chamar(w, { arquivo: item.arquivo, look, intensidade, comLook: !!item.comLook, razao: RAZAO[item.formato] || 0, zoom: item.zoom || 1, cx: item.cx ?? 0.5, cy: item.cy ?? 0.5, limite: LIMITE_BYTES });
          return { arquivo: new File([r.blob], item.arquivo.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" }), largura: r.largura, altura: r.altura };
        } catch (e) { w.quebrado = true; } // cai para o modo normal
      }
      return { arquivo: await gerarFinal(item, look, intensidade) };
    },
    fechar() { ws.forEach((w) => w && w.terminate()); }
  };
}

// itens: [{ arquivo, comLook, formato, zoom, cx, cy }]. enviar(arquivo, meta, nomeOriginal) devolve { original }.
export async function enviarFotos({ itens, look, intensidade, enviar, aoMudar }) {
  const fila = [...itens], total = itens.length;
  const nucleos = navigator.hardwareConcurrency || 4, memoria = navigator.deviceMemory || 4;
  const faixas = Math.max(1, Math.min(total, memoria <= 3 ? 2 : 3, Math.max(2, nucleos - 1)));
  const motor = criarMotor(faixas);
  const est = { total, preparando: 0, enviando: 0, prontas: 0, ok: 0, otimizadas: 0, falhas: [] };
  const avisar = () => aoMudar && aoMudar({ ...est });
  avisar();
  const faixa = async (k) => {
    while (fila.length) {
      const item = fila.shift(), nome = item.arquivo.name;
      try {
        let arq = item.arquivo, meta = {};
        if (precisa(item)) {
          est.preparando++; avisar();
          try { const r = await motor.gerar(k, item, look, intensidade); arq = r.arquivo; meta = { largura: r.largura, altura: r.altura }; }
          finally { est.preparando--; }
        }
        est.enviando++; avisar();
        try { const r = await enviar(arq, meta, nome); est.ok++; if (r && r.original === false) est.otimizadas++; }
        finally { est.enviando--; }
      } catch (err) { est.falhas.push(`${nome} (${err.message || "erro"})`); }
      est.prontas++; avisar();
    }
  };
  try { await Promise.all(Array.from({ length: faixas }, (_, k) => faixa(k))); } finally { motor.fechar(); }
  return est;
}
