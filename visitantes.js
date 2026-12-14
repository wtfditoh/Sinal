import { exigirLogin } from "./auth.js";
import { db } from "./firebase-config.js";
import { collection, doc, query, orderBy, onSnapshot, updateDoc, deleteDoc, getDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { confirmarExclusao } from "./confirm.js";

const $ = (id) => document.getElementById(id);
const el = (tag, props, ...filhos) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos); return e; };
let lista = [], filtro = "novo", igreja = "nossa igreja", quem = "";
let tToast;
window.alert = (m) => { $("toast").textContent = m; $("toast").hidden = false; clearTimeout(tToast); tToast = setTimeout(() => ($("toast").hidden = true), 3000); };

const ha = (ts) => {
  const s = (Date.now() - (ts?.toMillis?.() || Date.now())) / 1000;
  return s < 90 ? "agora há pouco" : s < 3600 ? `há ${Math.round(s / 60)} min` : s < 86400 ? `há ${Math.round(s / 3600)} h` : `há ${Math.round(s / 86400)} dia${Math.round(s / 86400) > 1 ? "s" : ""}`;
};
const zap = (tel) => { const d = tel.replace(/\D/g, ""); return d.length <= 11 ? "55" + d : d; };

function desenhar() {
  const novos = lista.filter((v) => v.status !== "contatado").length;
  $("resumo").textContent = lista.length ? `${novos} novo${novos === 1 ? "" : "s"} · ${lista.length - novos} já contatado${lista.length - novos === 1 ? "" : "s"}` : "Ninguém pediu visita ainda.";
  const vistos = lista.filter((v) => filtro === "todos" || (filtro === "novo" ? v.status !== "contatado" : v.status === "contatado"));
  $("lista").replaceChildren(...(vistos.length ? vistos.map((v) => {
    const primeiro = v.nome.split(" ")[0], contatado = v.status === "contatado";
    const msg = `Olá, ${primeiro}! Aqui é da ${igreja}. Vimos que você quer nos visitar, será uma alegria te receber! Posso te ajudar com alguma informação?`;
    return el("article", { className: "vis" + (contatado ? "" : " novo") },
      el("div", { className: "vis-topo" }, el("div", { className: "avatar", textContent: primeiro[0]?.toUpperCase() }), el("div", {}, el("b", { textContent: v.nome }), el("small", { textContent: `${v.telefone} · ${ha(v.criadoEm)}` })),
        el("span", { className: "tag" + (contatado ? " ok" : ""), textContent: contatado ? "Contatado" : "Novo" })),
      ...(v.culto ? [el("span", { className: "culto", textContent: v.culto })] : []), ...(v.mensagem ? [el("p", { textContent: v.mensagem })] : []),
      el("div", { className: "vis-acoes" },
        el("a", { className: "btn wa", textContent: "Chamar no WhatsApp", target: "_blank", rel: "noopener", href: `https://wa.me/${zap(v.telefone)}?text=${encodeURIComponent(msg)}` }),
        el("a", { className: "btn", textContent: "Ligar", href: "tel:" + v.telefone.replace(/[^\d+]/g, "") }),
        el("button", { className: "btn full", textContent: contatado ? "Voltar para novos" : "✓ Marcar como contatado", onclick: () => updateDoc(doc(db, "visitas", v.id), contatado ? { status: "novo" } : { status: "contatado", contatadoEm: serverTimestamp(), contatadoPor: quem }).catch(() => alert("Não foi possível atualizar.")) }),
        el("button", { className: "btn full perigo", textContent: "Excluir", onclick: async () => { if (await confirmarExclusao(`Excluir o contato de ${v.nome}?`)) deleteDoc(doc(db, "visitas", v.id)).catch(() => alert("Não foi possível excluir.")); } })));
  }) : [el("div", { className: "vazio", textContent: filtro === "novo" ? "Nenhum visitante novo. Quando alguém pedir visita pela página pública, aparece aqui." : "Nada por aqui." })]));
}

document.querySelectorAll("[data-f]").forEach((b) => (b.onclick = () => { filtro = b.dataset.f; document.querySelectorAll("[data-f]").forEach((x) => x.classList.toggle("ativo", x === b)); desenhar(); }));
$("exportar").onclick = () => {
  const q = (t) => `"${String(t || "").replace(/"/g, '""')}"`;
  const csv = ["nome,telefone,culto,mensagem,status,data", ...lista.map((v) => [v.nome, v.telefone, v.culto, v.mensagem, v.status, v.criadoEm?.toDate?.().toLocaleString("pt-BR")].map(q).join(","))].join("\r\n");
  const a = el("a", { href: URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv" })), download: "visitantes.csv" });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};

exigirLogin(async (u) => {
  if (u.papel !== "admin") return location.replace("inicio.html");
  quem = u.nome || "";
  try { igreja = (await getDoc(doc(db, "configuracoes", "app"))).data()?.nomeIgreja || igreja; } catch {}
  onSnapshot(query(collection(db, "visitas"), orderBy("criadoEm", "desc")), (s) => { lista = s.docs.map((d) => ({ ...d.data(), id: d.id })); desenhar(); },
    () => ($("resumo").textContent = "Sem permissão. Publique as regras do Firestore."));
});
