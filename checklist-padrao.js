// Itens padrão do checklist de culto. O admin edita a lista em Admin → Configurações
// (salva em configuracoes/checklist). Se não houver lista salva, usa esta.
import { db } from "./firebase-config.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

export const CHECKLIST_PADRAO = [
  { id: "som",       texto: "Som testado" },
  { id: "projecao",  texto: "Projeção e letras prontas" },
  { id: "cameras",   texto: "Câmeras e enquadramento" },
  { id: "live",      texto: "Transmissão ao vivo iniciada" },
  { id: "fotos",     texto: "Fotos do culto feitas" },
  { id: "stories",   texto: "Stories / post do culto" },
  { id: "corte",     texto: "Corte do pregador" },
  { id: "guardar",   texto: "Equipamentos guardados" }
];

export async function carregarItensChecklist() {
  try {
    const snap = await getDoc(doc(db, "configuracoes", "checklist"));
    const itens = snap.exists() ? snap.data().itens : null;
    if (Array.isArray(itens) && itens.length) return itens;
  } catch (e) { console.warn("Checklist: usando padrão", e); }
  return CHECKLIST_PADRAO;
}
