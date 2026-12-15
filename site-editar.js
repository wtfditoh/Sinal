import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { uploadImagemSinal } from "./imgbb-upload.js";
import { normalizar, ABREV, PRESETS, diasTxt } from "./publica.js";
import { TEMAS, fundoTema, temaPorNome } from "./temas.js";

const $ = (id) => document.getElementById(id);
const ref = doc(db, "configuracoes", "publica");
let S = normalizar({}), sujo = false, pronto = false;
let tToast;
window.alert = (m) => { $("toast").textContent = m; $("toast").hidden = false; clearTimeout(tToast); tToast = setTimeout(() => ($("toast").hidden = true), 3500); };
const el = (tag, props, ...filhos) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos); return e; };
const marcar = () => { sujo = true; $("estado").textContent = "Alterações não salvas"; $("estado").className = "sujo"; };

// Cada lista: campos de cada linha e como começa uma linha nova.
const LISTAS = {
  cultos: { novo: () => ({ dias: [0], hora: "18:00", nome: "", detalhes: "" }), campos: [
    [{ tipo: "dias" }], [{ k: "hora", tipo: "time" }, { k: "nome", ph: "Nome do culto" }], [{ k: "detalhes", ph: "Detalhes (opcional)" }]] },
  avisos: { simples: true, novo: () => "", campos: [[{ tipo: "area", ph: "Ex.: Domingo tem batismo após o culto" }]] },
  visitante: { novo: () => ({ titulo: "", texto: "" }), campos: [[{ k: "titulo", ph: "Ex.: Crianças" }], [{ k: "texto", tipo: "area", ph: "Ex.: Temos cultinho infantil durante o culto" }]] },
  ministerios: { novo: () => ({ nome: "", descricao: "", quando: "", logo: "", tema: "" }), campos: [
    [{ k: "nome", ph: "Nome (ex.: Jovens, Novo Viver, Senhoras)" }], [{ k: "descricao", ph: "Descrição curta" }], [{ k: "quando", ph: "Quando (ex.: Sextas, 20h)" }], [{ k: "logo", tipo: "foto", rotulo: "Enviar logo" }], [{ tipo: "tema" }]] },
  valores: { simples: true, novo: () => "", campos: [[{ ph: "Ex.: Amor ao próximo" }]] },
  links: { novo: () => ({ nome: "", url: "" }), campos: [[{ k: "nome", ph: "Nome (ex.: Instagram)" }, { k: "url", tipo: "url", ph: "https://" }]] },
};

function campo(lista, item, i, c) {
  const ler = () => (LISTAS[lista].simples ? S[lista][i] : item[c.k]);
  const gravar = (v) => { LISTAS[lista].simples ? (S[lista][i] = v) : (item[c.k] = v); marcar(); };
  if (c.tipo === "dias") {
    const caixa = el("div", { className: "dias-sel" });
    const pintar = () => caixa.replaceChildren(
      el("div", { className: "chips-dia" }, ...ABREV.map((ab, d) => el("button", { type: "button", className: "dia-chip" + (item.dias.includes(d) ? " on" : ""), textContent: ab, ariaPressed: String(item.dias.includes(d)),
        onclick: () => { item.dias = item.dias.includes(d) ? item.dias.filter((x) => x !== d) : [...item.dias, d].sort((a, b) => a - b); marcar(); pintar(); } }))),
      el("div", { className: "presets" }, el("small", { textContent: item.dias.length ? diasTxt(item.dias) : "Escolha os dias" }), ...PRESETS.map(([n, ds]) => el("button", { type: "button", textContent: n, onclick: () => { item.dias = [...ds].sort((a, b) => a - b); marcar(); pintar(); } }))));
    pintar(); return caixa;
  }
  if (c.tipo === "foto") return fotoCampo(ler, (v) => { gravar(v); }, c.rotulo);
  if (c.tipo === "tema") {
    const caixa = el("div", { className: "temas-sel" });
    const pintar = () => {
      const auto = temaPorNome(item.nome);
      caixa.replaceChildren(el("small", { textContent: `Fundo animado: ${TEMAS[item.tema || auto]}${item.tema ? "" : " (automático pelo nome)"}` }),
        el("div", { className: "temas-fila" }, ...[["", "Automático"], ...Object.entries(TEMAS)].map(([k, nome]) => {
          const t = el("button", { type: "button", className: "tema-op" + ((item.tema || "") === k ? " on" : ""), onclick: () => { item.tema = k; marcar(); pintar(); } }, fundoTema(k || auto), el("b", { textContent: nome }));
          return t;
        })));
    };
    caixa._pintar = pintar; pintar();
    return caixa;
  }
  let e;
  if (c.tipo === "area") e = el("textarea", { rows: 2 });
  else e = el("input", { type: c.tipo || "text" });
  if (c.ph) e.placeholder = c.ph;
  e.value = ler() || "";
  e.oninput = e.onchange = () => { gravar(e.value); if (lista === "ministerios" && c.k === "nome") e.closest(".linha-item")?.querySelector(".temas-sel")?._pintar?.(); };
  return e;
}

function desenharLista(nome) {
  const def = LISTAS[nome], alvo = $("l-" + nome), itens = S[nome];
  $("n-" + nome) && ($("n-" + nome).textContent = itens.length || "");
  alvo.replaceChildren(...itens.map((item, i) => {
    const mover = (d) => () => { const j = i + d; if (j < 0 || j >= itens.length) return; [itens[i], itens[j]] = [itens[j], itens[i]]; marcar(); desenharLista(nome); };
    return el("div", { className: "linha-item" },
      ...def.campos.map((grupo) => el("div", { className: grupo.length > 1 ? "par" : "" }, ...grupo.map((c) => campo(nome, item, i, c)))),
      el("div", { className: "acoes" },
        el("button", { type: "button", textContent: "↑", ariaLabel: "Subir", onclick: mover(-1) }),
        el("button", { type: "button", textContent: "↓", ariaLabel: "Descer", onclick: mover(1) }),
        el("button", { type: "button", className: "x", textContent: "Remover", onclick: () => { itens.splice(i, 1); marcar(); desenharLista(nome); } })));
  }));
}
document.querySelectorAll("[data-add]").forEach((b) => (b.onclick = () => {
  const n = b.dataset.add; S[n].push(LISTAS[n].novo()); marcar(); desenharLista(n);
  $("l-" + n).lastElementChild?.querySelector("input,textarea")?.focus();
}));

// Foto: envia pelo mesmo upload seguro do resto do app.
function fotoCampo(ler, gravar, rotulo = "Enviar foto") {
  const mini = el("div", { className: "mini", textContent: "Sem foto" }), entrada = el("input", { type: "file", accept: "image/*", hidden: true });
  const btn = el("label", { className: "btn" }, rotulo, entrada), rem = el("button", { type: "button", className: "btn", textContent: "Remover", hidden: true });
  const pintar = () => { const u = ler(); mini.style.backgroundImage = u ? `url(${JSON.stringify(u)})` : ""; mini.textContent = u ? "" : "Sem foto"; rem.hidden = !u; };
  entrada.onchange = async () => {
    if (!entrada.files[0]) return;
    mini.textContent = "Enviando…";
    try { gravar((await uploadImagemSinal(entrada.files[0])).data.url); } catch (e) { alert(e.message); }
    entrada.value = ""; pintar();
  };
  rem.onclick = () => { gravar(""); pintar(); };
  pintar();
  return el("div", { className: "foto" }, mini, btn, rem);
}
function fotosFixas() {
  document.querySelectorAll("[data-foto]").forEach((d) => {
    const [a, b] = d.dataset.foto.split(".");
    d.replaceChildren(fotoCampo(() => (b ? S[a][b] : S[a]), (v) => { b ? (S[a][b] = v) : (S[a] = v); marcar(); }));
  });
}

function galeria() {
  $("n-galeria").textContent = S.galeria.length || "";
  $("l-galeria").replaceChildren(...S.galeria.map((u, i) => {
    const d = el("div", {}, el("button", { type: "button", textContent: "✕", ariaLabel: "Remover foto", onclick: () => { S.galeria.splice(i, 1); marcar(); galeria(); } }));
    d.style.backgroundImage = `url(${JSON.stringify(u)})`; return d;
  }));
}
$("fGaleria").onchange = async (e) => {
  for (const f of e.target.files) {
    try { S.galeria.push((await uploadImagemSinal(f)).data.url); galeria(); marcar(); } catch (err) { alert(err.message); }
  }
  e.target.value = "";
};

$("visitas").onchange = (e) => { S.visitas = e.target.checked; marcar(); };
const SIMPLES = { missao: "missao", visao: "visao", boasVindas: "boasVindas", endereco: "endereco", whatsapp: "whatsapp" };
const ANINHADOS = { vTexto: ["versiculo", "texto"], vRef: ["versiculo", "ref"], pNome: ["pastor", "nome"], pCargo: ["pastor", "cargo"], pMsg: ["pastor", "mensagem"], pixChave: ["pix", "chave"], pixTexto: ["pix", "texto"] };
for (const [id, k] of Object.entries(SIMPLES)) $(id).oninput = (e) => { S[k] = e.target.value; marcar(); };
for (const [id, [a, b]] of Object.entries(ANINHADOS)) $(id).oninput = (e) => { S[a][b] = e.target.value; marcar(); };

function tudo() {
  for (const [id, k] of Object.entries(SIMPLES)) $(id).value = S[k];
  for (const [id, [a, b]] of Object.entries(ANINHADOS)) $(id).value = S[a][b] || "";
  $("visitas").checked = S.visitas !== false;
  Object.keys(LISTAS).forEach(desenharLista); fotosFixas(); galeria();
}

onAuthStateChanged(auth, async (u) => {
  if (!u) return location.replace("index.html");
  if ((await getDoc(doc(db, "usuarios", u.uid))).data()?.papel !== "admin") return location.replace("inicio.html");
  try { S = normalizar((await getDoc(ref)).data() || {}); tudo(); pronto = true; $("salvar").disabled = false; }
  catch { alert("Não foi possível carregar. Recarregue a página."); }
});
$("salvar").onclick = async () => {
  if (!pronto) return;
  const semDia = S.cultos.find((c) => c.nome.trim() && !c.dias.length);
  if (semDia) return alert(`Escolha o(s) dia(s) do culto "${semDia.nome}".`);
  const limpo = { ...S, cultos: S.cultos.filter((c) => c.nome.trim()), avisos: S.avisos.map((a) => a.trim()).filter(Boolean),
    visitante: S.visitante.filter((v) => v.titulo.trim()), ministerios: S.ministerios.filter((m) => m.nome.trim()), links: S.links.filter((l) => l.nome.trim() && l.url.startsWith("https://")) };
  try { await setDoc(ref, limpo); S = limpo; tudo(); sujo = false; $("estado").textContent = "Tudo salvo"; $("estado").className = ""; alert("Página salva!"); }
  catch { alert("Não foi possível salvar. Tente de novo."); }
};
window.addEventListener("beforeunload", (e) => { if (sujo) e.preventDefault(); });
