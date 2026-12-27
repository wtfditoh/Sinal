// Calendário geral da Central: cultos, eventos e atividades dos departamentos.
import { db, collection, query, where, getDocs, Timestamp, esc, corValida } from "./dep.js";

let mes = new Date(new Date().getFullYear(), new Date().getMonth(), 1), itens = null, chave = "";
export const mudarMes = (n) => { mes = new Date(mes.getFullYear(), mes.getMonth() + n, 1); };

export function calendario(deps, programacoes, redesenhar) {
  const fim = new Date(mes.getFullYear(), mes.getMonth() + 1, 1), k = mes.toISOString();
  if (chave !== k) {
    chave = k; itens = null;
    const doMes = (c) => getDocs(query(collection(db, c), where("data", ">=", Timestamp.fromDate(mes)), where("data", "<", Timestamp.fromDate(fim)))).then((s) => s.docs.map((d) => d.data()));
    Promise.all([doMes("cultos"), doMes("eventos")]).then(([c, e]) => {
      if (chave !== k) return;
      itens = [...c.map((x) => ({ ...x, titulo: x.tipo || "Culto", dep: x.departamentoId, origem: "Culto" })), ...e.map((x) => ({ ...x, titulo: x.nome, dep: x.departamentoId, origem: "Evento" }))];
      redesenhar();
    }).catch(() => { if (chave === k) { itens = []; chave = ""; } });
  }
  const limpo = (t) => String(t || "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const todos = [...(itens || []), ...programacoes.map((x) => ({ ...x, origem: "Atividade" }))]
    .filter((x) => x.data?.toDate && x.data.toDate() >= mes && x.data.toDate() < fim)
    .map((x) => ({ ...x, dia: x.data.toDate().getDate(), h: x.hora || x.horario || "" }))
    .sort((a, b) => a.dia - b.dia || a.h.localeCompare(b.h));
  const choca = (x) => x.local && todos.some((y) => y !== x && y.dia === x.dia && limpo(y.local) === limpo(x.local));
  const linhas = todos.map((x) => {
    const d = deps.find((v) => v.id === x.dep);
    return `<div class="cm-cal-item" style="--cor:${corValida(d?.cor)}"><span><b>${x.dia}</b><small>${x.data.toDate().toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "")}</small></span><div><b>${esc(x.titulo)}</b><small>${esc([x.origem, d?.nome || "Geral", x.h, x.local].filter(Boolean).join(" · "))}</small>${choca(x) ? `<em>⚠️ Mesmo local neste dia</em>` : ""}</div></div>`;
  }).join("");
  return `<div class="cm-cal-mes"><button type="button" data-mes="-1" aria-label="Mês anterior">‹</button><b>${mes.toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}</b><button type="button" data-mes="1" aria-label="Próximo mês">›</button></div>${linhas || ""}${itens === null ? `<div class="cm-empty">Carregando…</div>` : linhas ? "" : `<div class="cm-empty">Nada marcado neste mês.</div>`}`;
}
