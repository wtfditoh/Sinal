// Dados da página pública: um formato só, lido por página, editor e telão.
export const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
export const semAcento = (t) => (t || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export const diaIdx = (d) => DIAS.findIndex((x) => semAcento(x).slice(0, 3) === semAcento(d).slice(0, 3));
export const horaMin = (h) => { const m = (h || "").match(/(\d{1,2})\s*(?:[:h]\s*(\d{2})?)?/); return m ? [+m[1], +(m[2] || 0)] : [0, 0]; };
export const fmtHora = (h) => { const m = /^(\d{1,2}):(\d{2})$/.exec((h || "").trim()); return m ? (+m[2] ? `${+m[1]}h${m[2]}` : `${+m[1]}h`) : h || ""; };
const hhmm = (h) => { if (!h) return ""; const [a, b] = horaMin(h); return `${String(a).padStart(2, "0")}:${String(b).padStart(2, "0")}`; };
const L = (t) => (t || "").split("\n").map((x) => x.trim()).filter(Boolean);
const P = (l) => l.split("|").map((x) => x.trim());
const lista = (v) => (Array.isArray(v) ? v : null);

// Aceita o formato novo (listas) e o antigo (textos com "|").
export function normalizar(p = {}) {
  const [vt, vr] = P(typeof p.versiculo === "string" ? p.versiculo : "");
  const [chave, ptxt] = L(typeof p.pix === "string" ? p.pix : "");
  return {
    boasVindas: p.boasVindas || "", capa: p.capa || "", endereco: p.endereco || "", whatsapp: p.whatsapp || "",
    versiculo: typeof p.versiculo === "object" && p.versiculo ? p.versiculo : { texto: vt || "", ref: vr || "" },
    cultos: lista(p.cultos) || L(p.semana).map((l) => { const [dia, hora, nome, ...r] = P(l); return { dia: DIAS[diaIdx(dia)] || dia, hora: hhmm(hora), nome: nome || dia, detalhes: r.join(" · ") }; }),
    avisos: lista(p.avisos) || L(p.avisos),
    visitante: lista(p.visitante) || L(p.visitante).map((l) => { const [titulo, ...r] = P(l); return { titulo, texto: r.join(" | ") }; }),
    ministerios: lista(p.ministerios) || L(p.ministerios).map((l) => { const [nome, descricao, quando] = P(l); return { nome, descricao: descricao || "", quando: quando || "", foto: "" }; }),
    links: lista(p.links) || L(p.links).map((l) => { const [nome, url] = P(l); return { nome, url: url || "" }; }),
    pix: typeof p.pix === "object" && p.pix ? p.pix : { chave: chave || "", texto: ptxt || "" },
    pastor: p.pastor || { nome: "", cargo: "", foto: "", mensagem: "" },
    galeria: lista(p.galeria) || [],
  };
}
