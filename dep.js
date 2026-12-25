import { db } from "./firebase-config.js";
import { uploadImagemSinal } from "./imgbb-upload.js";
export * from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { collection, addDoc, serverTimestamp, onSnapshot, query, orderBy } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
export { db };
export const $ = (s) => document.querySelector(s);
export const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const STATUS = { aguardando: "Aguardando", visualizado: "Visualizado", respondido: "Respondido", producao: "Em produção", concluido: "Concluído" };
const TIPOS = ["Arte para divulgação", "Cartaz de programação", "Divulgação de culto", "Cobertura fotográfica", "Registro de evento", "Edição de vídeo", "Outros"];
const CAMPOS = { titulo: "Nome da programação", data: "Data", hora: "Horário", local: "Local", texto: "Texto na arte / versículo", detalhes: "Detalhes e objetivo", link: "Link de referência (Drive etc.)" };
const MAX = { titulo: 120, data: 10, hora: 5, local: 120, texto: 1000, detalhes: 2000, link: 500 };

export function formulario(el, slug, comFotos, aoFechar) {
  const d = { dep: slug, tipo: "", imagens: [] };
  for (const k in CAMPOS) d[k] = "";
  const arte = () => !/Cobertura|Registro|vídeo/.test(d.tipo);
  const PASSOS = [["tipo", "O que você precisa?"], ["titulo", "Qual o nome da programação?"], ["quando", "Quando vai ser?"], ["local", "Onde vai ser?"], ["texto", "O que escrever na arte?"], ["detalhes", "Quer explicar mais alguma coisa?"], ["fotos", "Quer mandar fotos?"], ["revisar", "Confira se está certo"]];
  let i = 0, ocupado = false;
  const campo = (k, tipo = "text") => `<label>${CAMPOS[k]}${tipo === "area" ? `<textarea rows="5" name="${k}" maxlength="${MAX[k]}">${esc(d[k])}</textarea>` : `<input type="${tipo}" name="${k}" maxlength="${MAX[k]}" value="${esc(d[k])}">`}</label>`;
  const passos = () => PASSOS.filter(([k]) => (k !== "texto" || arte()) && (k !== "fotos" || comFotos));
  function tela(aviso = "") {
    const lista = passos(), [k, pergunta] = lista[i];
    const corpo = {
      tipo: () => TIPOS.map((t) => `<button type="button" class="op" data-tipo="${t}">${t}</button>`).join(""),
      titulo: () => campo("titulo"),
      quando: () => campo("data", "date") + campo("hora", "time"),
      local: () => campo("local"),
      texto: () => campo("texto", "area"),
      detalhes: () => campo("detalhes", "area") + campo("link"),
      fotos: () => `<label class="op">📷 Escolher fotos (até 3)<input type="file" accept="image/*" multiple hidden></label>${d.imagens.map((u, n) => `<img src="${esc(u)}" alt="Foto ${n + 1}"><button type="button" class="sec" data-tirar="${n}">Tirar esta foto</button>`).join("")}`,
      revisar: () => `<p><b>${esc(d.tipo)}</b></p>` + Object.keys(CAMPOS).filter((c) => d[c] && (c !== "texto" || arte())).map((c) => `<p><small>${CAMPOS[c]}</small><br>${esc(d[c])}</p>`).join("") + d.imagens.map((u) => `<img src="${esc(u)}" alt="">`).join("")
    }[k]();
    el.innerHTML = `<form class="card" novalidate><progress max="${lista.length}" value="${i + 1}"></progress><h2>${pergunta}</h2>${corpo}<p role="alert">${aviso}</p>${k === "tipo" ? "" : `<button>${k === "revisar" ? "✅ Enviar pedido" : "Continuar ➜"}</button>`}<button type="button" class="sec" data-voltar>${i ? "Voltar" : "Cancelar"}</button></form>`;
    const f = el.firstChild;
    f.oninput = (e) => { if (e.target.type !== "file") d[e.target.name] = e.target.value; };
    f.onchange = async (e) => {
      if (e.target.type !== "file" || ocupado) return;
      ocupado = true;
      const arquivos = [...e.target.files].slice(0, 3 - d.imagens.length);
      f.querySelector("[role=alert]").textContent = "Enviando fotos, aguarde…";
      f.querySelectorAll("button").forEach((x) => (x.disabled = true));
      let erro = "";
      try { for (const a of arquivos) d.imagens.push((await uploadImagemSinal(await reduzir(a))).data.url); }
      catch { erro = "Uma foto não foi enviada. Tente de novo."; }
      ocupado = false; tela(erro);
    };
    f.onclick = (e) => {
      const b = e.target.dataset;
      if (b.tipo) { d.tipo = b.tipo; i++; tela(); }
      if (b.tirar) { d.imagens.splice(+b.tirar, 1); tela(); }
      if ("voltar" in b) { if (i) { i--; tela(); } else aoFechar(); }
    };
    f.onsubmit = async (e) => {
      e.preventDefault();
      if (ocupado) return;
      if (k === "titulo" && !d.titulo.trim()) return tela("Escreva o nome para continuar.");
      if (k !== "revisar") { i++; return tela(); }
      ocupado = true; e.submitter.disabled = true;
      try {
        const r = await addDoc(collection(db, "pedidosDep"), { ...d, texto: arte() ? d.texto : "", status: "aguardando", criadoEm: serverTimestamp() });
        el.innerHTML = `<div class="card"><h2>🎉 Pedido enviado!</h2><p>A equipe de Mídia já pode ver. Protocolo: <b>${r.id.slice(0, 6).toUpperCase()}</b></p><button>Pronto</button></div>`;
        el.querySelector("button").onclick = aoFechar;
      } catch { tela("Não foi possível enviar. Confira a internet e tente de novo."); }
      ocupado = false;
    };
    el.scrollIntoView();
  }
  tela();
}
async function reduzir(arquivo) {
  const img = await createImageBitmap(arquivo), r = Math.min(1, 1600 / Math.max(img.width, img.height));
  const c = document.createElement("canvas"); c.width = img.width * r; c.height = img.height * r;
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return new File([await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.85))], "foto.jpg", { type: "image/jpeg" });
}
export const resumo = (p) => `<b>${esc(p.titulo)}</b> · ${STATUS[p.status] || ""}<br><small>${esc(p.tipo)} · enviado ${p.criadoEm?.toDate().toLocaleDateString("pt-BR") || "agora"}</small><p>${["data", "hora", "local", "texto", "detalhes", "link"].map((k) => esc(p[k])).filter(Boolean).join("<br>")}</p>${(p.imagens || []).filter((u) => /^https:\/\//.test(u)).map((u) => `<a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="Foto enviada"></a>`).join("")}`;
export const recentes = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.criadoEm?.seconds || 9e9) - (a.criadoEm?.seconds || 9e9));
export const zap = (t, fone = "") => {
  let n = String(fone).replace(/\D/g, "");
  if (n.length === 10 || n.length === 11) n = "55" + n;
  open(`https://wa.me/${n}?text=${encodeURIComponent(t)}`);
};
export function conversa(el, id, eu, aoEnviar) {
  el.innerHTML = `<b>💬 Conversa</b><div></div><form><textarea name="t" maxlength="1000" required placeholder="Escreva sua mensagem"></textarea><button>Enviar mensagem</button></form>`;
  const c = collection(db, "pedidosDep", id, "msgs"), f = el.querySelector("form");
  f.onsubmit = async (e) => {
    e.preventDefault();
    const texto = f.elements.t.value.trim();
    if (!texto) return;
    f.reset();
    await addDoc(c, { texto, de: eu, em: serverTimestamp() }).then(() => aoEnviar?.()).catch(() => { f.elements.t.value = texto; alert("Mensagem não enviada."); });
  };
  return onSnapshot(query(c, orderBy("em")), (s) => { el.querySelector("div").innerHTML = s.docs.map((m) => `<p><small>${m.data().de === "midia" ? "Equipe de Mídia" : "Liderança"}</small><br>${esc(m.data().texto)}</p>`).join("") || "<p>Nenhuma mensagem ainda.</p>"; });
}
