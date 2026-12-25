import { exigirLogin } from "./auth.js";
import { chamarFuncao } from "./api.js";
import { uploadImagemSinal } from "./imgbb-upload.js";
import { db, doc, setDoc, updateDoc, collection, onSnapshot, serverTimestamp, arrayUnion, conversa, zap, $, esc, STATUS, resumo, recentes } from "./dep.js";
let deps = [], pedidos = [];
const opcoes = (l, v) => l.map(([k, n]) => `<option value="${esc(k)}" ${k === v ? "selected" : ""}>${esc(n)}</option>`).join("");
const link = (s) => `${location.origin}/departamento/${s}`;
const depDe = (s) => deps.find((d) => d.id === s) || {};
const FRASES = {
  aguardando: "Recebemos o seu pedido e já vamos olhar. 🙌",
  visualizado: "Já vimos o seu pedido! 👀",
  respondido: "Temos uma resposta sobre o seu pedido. 💬",
  producao: "Seu pedido já está em produção! 🎨",
  concluido: "Seu pedido ficou pronto! ✨"
};
const mensagem = (p) => [`A paz do Senhor, ${depDe(p.dep).lider || "liderança"}! 🙏`, "", FRASES[p.status] || "",
  `📌 *${p.titulo}*`, p.data ? `📅 ${p.data.split("-").reverse().join("/")} ${p.hora}` : "",
  p.resposta ? `\n${p.resposta}` : "", p.material ? `\n🎁 Material: ${p.material}` : "",
  `\nAcompanhe pelo app: ${location.origin}/lider.html?p=${p.id}`, "", "_Equipe de Mídia_"].filter((l, i) => l || i === 1).join("\n");
const arquivos = {};
function mostrar() {
  // não apaga o que a Mídia está digitando quando chega atualização
  if (document.activeElement?.matches("#lista textarea, #lista input, #lista select")) return;
  $("#nums").innerHTML = [["⏳ Novos", "aguardando", "visualizado"], ["🎨 Produzindo", "producao"], ["💬 Respondidos", "respondido"], ["✅ Concluídos", "concluido"]]
    .map(([n, ...s]) => `<div class="card"><b>${pedidos.filter((p) => s.includes(p.status)).length}</b>${n}</div>`).join("");
  $("#lista").innerHTML = pedidos.filter((p) => (!$("#fdep").value || p.dep === $("#fdep").value) && (!$("#fst").value || p.status === $("#fst").value) && (!$("#fdata").value || p.criadoEm?.toDate() >= new Date($("#fdata").value + "T00:00")))
    .map((p) => `<form class="card" data-id="${p.id}"><span class="selo ${esc(p.status)}">${STATUS[p.status] || ""}</span> <b>${esc(depDe(p.dep).nome || p.dep)}</b><br>${resumo(p)}<select name="status">${opcoes(Object.entries(STATUS), p.status)}</select><textarea name="resposta" placeholder="Resposta ao líder">${esc(p.resposta)}</textarea><input name="material" placeholder="Link do material pronto" value="${esc(p.material)}"><button>Salvar</button><button type="button" class="sec" data-conv="${p.id}">💬 Conversa</button><button type="button" class="verde" data-zap="${p.id}">📲 Avisar líder no WhatsApp</button><label class="op">🖼️ Escolher a arte (imagem)<input type="file" accept="image/*" data-arte="${p.id}" hidden></label><button type="button" class="sec" data-enviar="${p.id}" hidden>📤 Compartilhar imagem + mensagem</button></form>`).join("") || "Nenhum pedido.";
}
exigirLogin((u) => {
  if (u.papel !== "admin") return location.replace("/inicio.html");
  $("#fst").innerHTML = opcoes([["", "Todos os status"], ...Object.entries(STATUS)]);
  onSnapshot(collection(db, "departamentos"), (s) => {
    deps = s.docs.map((d) => ({ id: d.id, ...d.data() }));
    const nomes = deps.map((d) => [d.id, d.nome]);
    $("#conta").departamento.innerHTML = opcoes(nomes);
    $("#fdep").innerHTML = opcoes([["", "Todos os departamentos"], ...nomes], $("#fdep").value);
    $("#deps").innerHTML = deps.map((d) => `<div class="card"><b>${esc(d.nome)}</b>${d.ativo ? "" : " (inativo)"}<br><small>${esc(link(d.id))}</small><button data-a="editar" data-s="${d.id}">Editar</button><button data-a="copiar" data-s="${d.id}">Copiar link</button><button data-a="zap" data-s="${d.id}">WhatsApp</button></div>`).join("");
  });
  onSnapshot(collection(db, "pedidosDep"), (s) => { pedidos = recentes(s); mostrar(); });
});
$("#fdep").onchange = $("#fst").onchange = $("#fdata").onchange = mostrar;
let parar;
const avisar = (pedidoId, aviso) => chamarFuncao("notificar-lider", { pedidoId, aviso }).catch(() => {});
$("#lista").onclick = (e) => {
  const { zap: z, enviar, conv: id } = e.target.dataset;
  const p = pedidos.find((x) => x.id === (z || enviar));
  // usa o que está salvo: salve antes de enviar
  if (z && p) return zap(mensagem(p), depDe(p.dep).whatsapp);
  if (enviar && p) {
    const files = [arquivos[enviar]];
    if (navigator.canShare?.({ files })) navigator.share({ files, text: mensagem(p) }).catch(() => {});
    else alert("Este aparelho não compartilha imagens por aqui. Use o celular ou anexe a imagem direto no WhatsApp.");
    return;
  }
  if (!id) return;
  parar = conversa($("#dlg div"), id, "midia", () => avisar(id, "mensagem")); $("#dlg").showModal();
  if (pedidos.find((p) => p.id === id)?.status === "aguardando") updateDoc(doc(db, "pedidosDep", id), { status: "visualizado", historico: arrayUnion({ s: "visualizado", em: Date.now() }) });
};
$("#lista").addEventListener("change", (e) => {
  const id = e.target.dataset.arte;
  if (!id || !e.target.files[0]) return;
  arquivos[id] = e.target.files[0];
  e.target.closest("form").querySelector("[data-enviar]").hidden = false;
});
$("#dlg > button").onclick = () => $("#dlg").close();
$("#dlg").onclose = () => parar?.();
$("#deps").onclick = (e) => {
  const { a, s } = e.target.dataset, d = deps.find((x) => x.id === s), f = $("#dep");
  if (a === "copiar") navigator.clipboard.writeText(link(s));
  if (a === "zap") zap(`A paz do Senhor! 🙏\n\nAgora os pedidos de arte, foto e vídeo do departamento *${d.nome}* são feitos por aqui:\n${link(s)}\n\n_Equipe de Mídia_`, d.whatsapp);
  if (a === "editar") { for (const k of ["nome", "lider", "vice", "whatsapp", "cor", "cor2"]) f.elements[k].value = d[k] || ""; f.slug.value = s; f.ativo.checked = d.ativo; f.scrollIntoView(); }
};
$("#dep").onsubmit = async (e) => {
  e.preventDefault();
  const f = e.target, s = f.slug.value;
  if (deps.some((d) => d.id === s) && !confirm("Esse identificador já existe. Atualizar o departamento?")) return;
  const d = Object.fromEntries(["nome", "lider", "vice", "whatsapp", "cor", "cor2"].map((k) => [k, f.elements[k].value.trim()]));
  const logo = f.elements.arquivo.files[0];
  if (logo) try { d.logo = (await uploadImagemSinal(logo)).data.url; } catch (erro) { return alert(erro.message); }
  await setDoc(doc(db, "departamentos", s), { ...d, ativo: f.ativo.checked, atualizadoEm: serverTimestamp(), ...(deps.some((x) => x.id === s) ? {} : { criadoEm: serverTimestamp() }) }, { merge: true });
  f.reset();
};
$("#conta").onsubmit = async (e) => {
  e.preventDefault();
  const f = e.target, r = await chamarFuncao("criar-usuario", { ...Object.fromEntries(new FormData(f)), papel: "lider" });
  if (!r.ok) return alert((await r.json()).erro);
  const { departamento, nome, senha } = Object.fromEntries(new FormData(f)), d = depDe(departamento);
  f.reset();
  if (confirm("Conta criada! Enviar o acesso pelo WhatsApp do líder?"))
    zap(`A paz do Senhor, ${d.lider || nome}! 🙏\n\nSeu acesso ao *SINAL Líder* (${d.nome}) está pronto:\n📲 ${location.origin}/lider.html\n👤 Nome: ${nome}\n🔑 Senha: ${senha}\n\nAbra o link e toque em *Baixar o app*.\n\n_Equipe de Mídia_`, d.whatsapp);
};
$("#lista").onsubmit = async (e) => {
  e.preventDefault();
  const f = e.target;
  const dados = Object.fromEntries(new FormData(f));
  const antes = pedidos.find((p) => p.id === f.dataset.id) || {};
  const aviso = dados.material && dados.material !== antes.material ? "material"
    : dados.status !== antes.status ? dados.status
    : dados.resposta !== (antes.resposta || "") ? "respondido" : null;
  if (antes.status !== dados.status) dados.historico = arrayUnion({ s: dados.status, em: Date.now() });
  await updateDoc(doc(db, "pedidosDep", f.dataset.id), { ...dados, atualizadoEm: serverTimestamp() });
  if (aviso && aviso !== "aguardando") avisar(f.dataset.id, aviso);
};
