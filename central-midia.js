import { exigirLogin } from "./auth.js";
import { chamarFuncao } from "./api.js";
import { uploadImagemSinal } from "./imgbb-upload.js";
import {
  db, doc, setDoc, updateDoc, collection, onSnapshot, serverTimestamp,
  arrayUnion, conversa, zap, $, esc, STATUS, resumo, recentes
} from "./dep.js";

let deps = [], pedidos = [], pararConversa = null, slugEditando = null;
const $all = (s, r = document) => [...r.querySelectorAll(s)];
const opcoes = (itens, valor = "") => itens.map(([v, t]) => `<option value="${esc(v)}" ${v === valor ? "selected" : ""}>${esc(t)}</option>`).join("");
const linkDep = (slug) => `${location.origin}/departamento/${encodeURIComponent(slug)}`;
const depDe = (slug) => deps.find((d) => d.id === slug) || {};
const FRASES = {
  aguardando: "Recebemos o seu pedido e já vamos analisar. 🙌",
  visualizado: "A equipe de Mídia já visualizou seu pedido. 👀",
  respondido: "A equipe de Mídia respondeu sua solicitação. 💬",
  producao: "Seu pedido está em produção. 🎨",
  concluido: "Seu pedido foi concluído! ✨"
};
const arquivos = new Map();

function toast(msg) {
  const el = document.createElement("div"); el.className = "dp-toast"; el.textContent = msg;
  document.body.append(el); setTimeout(() => el.remove(), 2800);
}
function abrir(id) { const d = document.getElementById(id); if (d && !d.open) d.showModal(); }
function fechar(id) { const d = document.getElementById(id); if (d?.open) d.close(); }
function feedback(id, msg = "") { const el = $(id); el.textContent = msg; el.hidden = !msg; }
function dataPt(v) { return v ? String(v).split("-").reverse().join("/") : ""; }

function renderStats() {
  const total = pedidos.length;
  const qtd = (s) => pedidos.filter((p) => s.includes(p.status)).length;
  $("#nums").innerHTML = [
    ["Total", total, "Solicitações recebidas"],
    ["Aguardando", qtd(["aguardando", "visualizado"]), "Precisam de atenção"],
    ["Em produção", qtd(["producao"]), "Em andamento"],
    ["Concluídos", qtd(["concluido"]), "Pedidos finalizados"]
  ].map(([t, n, d]) => `<article class="cm-stat"><span class="cm-stat-label">${t}</span><b>${n}</b><small>${d}</small></article>`).join("");
}
function renderDeps() {
  const el = $("#deps");
  if (!deps.length) { el.innerHTML = `<div class="cm-empty">Nenhum departamento cadastrado. Comece criando o primeiro.</div>`; return; }
  el.innerHTML = deps.map((d) => {
    const logo = d.logo && /^https:\/\//i.test(d.logo) ? `<img src="${esc(d.logo)}" alt="">` : esc((d.nome || "D").slice(0, 1).toUpperCase());
    const link = linkDep(d.id);
    const vinculo = d.liderUid ? `Acesso vinculado${d.lider ? ` · ${esc(d.lider)}` : ""}` : (d.lider ? `Líder: ${esc(d.lider)} · acesso ainda não criado` : "Acesso do líder não configurado");
    return `<article class="cm-dep-card">
      <div class="cm-dep-top"><div class="cm-dep-logo">${logo}</div><div class="cm-dep-title"><b>${esc(d.nome)}</b><small>${esc(d.id)}</small></div><span class="cm-status ${d.ativo ? "" : "off"}">${d.ativo ? "Ativo" : "Inativo"}</span></div>
      <div class="cm-dep-meta"><span>${vinculo}</span><span>${d.vice ? `Vice-líder: ${esc(d.vice)}` : "Sem vice-líder cadastrado"}</span>${d.whatsapp ? `<span>WhatsApp: ${esc(d.whatsapp)}</span>` : ""}</div>
      <a class="cm-dep-link" href="${esc(link)}" target="_blank" rel="noopener">${esc(link)}</a>
      <div class="cm-actions"><button class="primary" type="button" data-acao="editar" data-slug="${esc(d.id)}">Editar</button><button type="button" data-acao="copiar" data-slug="${esc(d.id)}">Copiar link</button><button type="button" data-acao="whatsapp" data-slug="${esc(d.id)}">WhatsApp</button><button type="button" data-acao="conta" data-slug="${esc(d.id)}">${d.liderUid ? "Novo acesso" : "Criar acesso"}</button></div>
    </article>`;
  }).join("");
}
function atualizarFiltros() {
  const atual = $("#fdep").value;
  $("#fdep").innerHTML = opcoes([["", "Todos os departamentos"], ...deps.map((d) => [d.id, d.nome])], atual);
  const conta = $("#conta").elements.departamento;
  const selecionado = conta.value;
  conta.innerHTML = opcoes(deps.filter((d) => d.ativo).map((d) => [d.id, d.nome]), selecionado);
}
function renderPedidos() {
  renderStats();
  const filtroDep = $("#fdep").value, filtroStatus = $("#fst").value, desde = $("#fdata").value;
  const filtrados = pedidos.filter((p) => {
    const data = p.criadoEm?.toDate?.();
    return (!filtroDep || p.dep === filtroDep) && (!filtroStatus || p.status === filtroStatus) && (!desde || (data && data >= new Date(`${desde}T00:00:00`)));
  });
  const el = $("#lista");
  if (!filtrados.length) { el.innerHTML = `<div class="cm-empty">Nenhuma solicitação encontrada com esses filtros.</div>`; return; }
  el.innerHTML = filtrados.map((p) => {
    const dep = depDe(p.dep);
    const status = STATUS[p.status] || "Status desconhecido";
    const data = p.criadoEm?.toDate?.().toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) || "Agora";
    return `<form class="cm-request" data-id="${esc(p.id)}">
      <div class="cm-request-head"><div><b>${esc(p.titulo || "Solicitação sem título")}</b><small>${esc(dep.nome || p.dep)} · ${esc(data)} · ${esc(p.tipo || "Pedido")}</small></div><span class="cm-pill ${esc(p.status)}">${esc(status)}</span></div>
      <div class="cm-request-detail">${resumo(p)}</div>
      <div class="cm-request-controls"><label class="cm-field">Status<select name="status">${opcoes(Object.entries(STATUS), p.status)}</select></label><label class="cm-field">Link do material<input name="material" type="url" maxlength="500" placeholder="https://" value="${esc(p.material || "")}"></label><label class="cm-field cm-span-2">Resposta para a liderança<textarea name="resposta" maxlength="1000" rows="2" placeholder="Escreva uma resposta ou orientação…">${esc(p.resposta || "")}</textarea></label></div>
      <div class="cm-request-buttons"><button class="save" type="submit">Salvar alterações</button><button type="button" data-acao="conversa" data-id="${esc(p.id)}">Abrir conversa</button><button type="button" data-acao="whatsapp-pedido" data-id="${esc(p.id)}">Avisar no WhatsApp</button><label><input type="file" accept="image/*" data-arte="${esc(p.id)}" hidden><span class="cm-request-buttons button">Anexar arte</span></label><button type="button" data-acao="compartilhar-arte" data-id="${esc(p.id)}" ${arquivos.has(p.id) ? "" : "hidden"}>Compartilhar arte</button></div>
    </form>`;
  }).join("");
}

exigirLogin((usuario) => {
  if (usuario.papel !== "admin") { location.replace("/inicio.html"); return; }

  $("#fst").innerHTML = opcoes([["", "Todos os status"], ...Object.entries(STATUS)]);
  onSnapshot(collection(db, "departamentos"), (snap) => {
    deps = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.nome || "").localeCompare(b.nome || "", "pt-BR"));
    atualizarFiltros(); renderDeps(); renderPedidos();
  }, (err) => { console.error(err); $("#deps").innerHTML = `<div class="cm-empty">Não foi possível carregar os departamentos. Confira as regras do Firestore.</div>`; });
  onSnapshot(collection(db, "pedidosDep"), (snap) => { pedidos = recentes(snap); renderPedidos(); }, (err) => { console.error(err); $("#lista").innerHTML = `<div class="cm-empty">Não foi possível carregar as solicitações. Confira sua conexão e as regras do Firestore.</div>`; });
});

$("#novoDep").onclick = () => {
  const f = $("#dep"); f.reset(); slugEditando = null; f.elements.slug.readOnly = false; f.elements.slug.value = ""; f.elements.ativo.checked = true;
  $("#depTitulo").textContent = "Novo departamento"; feedback("#depErro"); abrir("depDlg");
};
$("#deps").onclick = async (e) => {
  const b = e.target.closest("[data-acao]"); if (!b) return;
  const d = depDe(b.dataset.slug); if (!d.id) return;
  if (b.dataset.acao === "editar") {
    const f = $("#dep"); slugEditando = d.id;
    for (const k of ["nome", "lider", "vice", "whatsapp", "cor", "cor2"]) f.elements[k].value = d[k] || (k === "cor" ? "#5b3df5" : k === "cor2" ? "#42d6b0" : "");
    f.elements.slug.value = d.id; f.elements.slug.readOnly = true; f.elements.ativo.checked = d.ativo !== false; f.elements.arquivo.value = "";
    $("#depTitulo").textContent = `Editar ${d.nome}`; feedback("#depErro"); abrir("depDlg");
  }
  if (b.dataset.acao === "copiar") {
    try { await navigator.clipboard.writeText(linkDep(d.id)); toast("Link copiado!"); }
    catch { prompt("Copie o link do departamento:", linkDep(d.id)); }
  }
  if (b.dataset.acao === "whatsapp") zap(`A paz do Senhor! 🙏\n\nAgora os pedidos de arte, foto e vídeo do departamento *${d.nome}* podem ser enviados por este link:\n${linkDep(d.id)}\n\n_Equipe de Mídia_`, d.whatsapp);
  if (b.dataset.acao === "conta") {
    const f = $("#conta"); f.reset(); f.elements.departamento.value = d.id; f.elements.tipoAcesso.value = d.liderUid ? "vice" : "lider"; feedback("#contaErro"); abrir("contaDlg");
  }
};

$("#dep").onsubmit = async (e) => {
  e.preventDefault(); const f = e.currentTarget, btn = f.querySelector('[type="submit"]');
  feedback("#depErro"); btn.disabled = true; btn.textContent = "Salvando…";
  try {
    const slug = f.elements.slug.value.trim().toLowerCase();
    if (!/^[a-z0-9-]{2,40}$/.test(slug)) throw new Error("Use apenas letras minúsculas, números e hífen no identificador.");
    const existente = deps.find((d) => d.id === slug);
    if (existente && slugEditando !== slug && !confirm("Já existe um departamento com esse identificador. Deseja atualizar os dados dele?")) return;
    if (slugEditando && slugEditando !== slug) throw new Error("O identificador de um departamento existente não pode ser alterado.");
    const dados = Object.fromEntries(["nome", "lider", "vice", "whatsapp", "cor", "cor2"].map((k) => [k, f.elements[k].value.trim()]));
    if (!dados.nome) throw new Error("Informe o nome do departamento.");
    const arquivo = f.elements.arquivo.files?.[0];
    if (arquivo) {
      if (arquivo.size > 6 * 1024 * 1024) throw new Error("A logo precisa ter até 6 MB.");
      const up = await uploadImagemSinal(arquivo); if (!up?.success || !up?.data?.url) throw new Error("Não foi possível enviar a logo.");
      dados.logo = up.data.url;
    }
    await setDoc(doc(db, "departamentos", slug), {
      ...dados, ativo: f.elements.ativo.checked,
      ...(existente ? {} : { criadoEm: serverTimestamp() }), atualizadoEm: serverTimestamp()
    }, { merge: true });
    fechar("depDlg"); slugEditando = null; toast("Departamento salvo com sucesso.");
  } catch (err) { console.error(err); feedback("#depErro", err.message || "Não foi possível salvar o departamento."); }
  finally { btn.disabled = false; btn.textContent = "Salvar departamento"; }
};

$("#conta").onsubmit = async (e) => {
  e.preventDefault(); const f = e.currentTarget, btn = f.querySelector('[type="submit"]');
  feedback("#contaErro"); btn.disabled = true; btn.textContent = "Criando acesso…";
  const dados = Object.fromEntries(new FormData(f));
  try {
    const d = depDe(dados.departamento); if (!d.id || !d.ativo) throw new Error("Escolha um departamento ativo.");
    const resposta = await chamarFuncao("criar-usuario", { nome: dados.nome.trim(), senha: dados.senha, papel: "lider", departamento: d.id });
    const resultado = await resposta.json().catch(() => ({}));
    if (!resposta.ok || !resultado.sucesso) throw new Error(resultado.erro || "Não foi possível criar a conta.");
    try {
      const vinculo = { uid: resultado.uid, nome: dados.nome.trim(), tipo: dados.tipoAcesso || "lider", criadoEm: Date.now() };
      const atualizacao = { lideres: arrayUnion(vinculo), atualizadoEm: serverTimestamp() };
      if ((dados.tipoAcesso || "lider") === "lider" && !d.liderUid) {
        atualizacao.lider = dados.nome.trim(); atualizacao.liderUid = resultado.uid; atualizacao.liderLogin = dados.nome.trim();
      }
      if (dados.tipoAcesso === "vice" && !d.vice) atualizacao.vice = dados.nome.trim();
      await updateDoc(doc(db, "departamentos", d.id), atualizacao);
    } catch (err) { console.warn("Conta criada, mas o cadastro do departamento não foi atualizado:", err); }
    f.reset(); fechar("contaDlg");
    toast("Acesso do líder criado.");
    if (confirm("A conta foi criada. Deseja preparar o envio dos dados de acesso pelo WhatsApp do departamento?")) {
      zap(`A paz do Senhor, ${dados.nome.trim()}! 🙏\n\nSeu acesso à área da liderança do SINAL está pronto.\n\nAcesse: ${location.origin}/lider.html\nNome de acesso: ${dados.nome.trim()}\nSenha inicial: ${dados.senha}\n\nGuarde esses dados em segurança e altere a senha quando essa opção estiver disponível.\n\n_Equipe de Mídia_`, d.whatsapp);
    }
  } catch (err) { console.error(err); feedback("#contaErro", err.message || "Erro ao criar acesso."); }
  finally { btn.disabled = false; btn.textContent = "Criar acesso"; }
};

$("#fdep").onchange = $("#fst").onchange = $("#fdata").onchange = renderPedidos;
$("#lista").addEventListener("submit", async (e) => {
  const f = e.target.closest("form[data-id]"); if (!f) return;
  e.preventDefault(); const id = f.dataset.id, antes = pedidos.find((p) => p.id === id); if (!antes) return;
  const dados = Object.fromEntries(new FormData(f));
  const atualizacao = { status: dados.status, resposta: dados.resposta.trim(), material: dados.material.trim(), atualizadoEm: serverTimestamp() };
  if (antes.status !== dados.status) atualizacao.historico = arrayUnion({ s: dados.status, em: Date.now() });
  const b = f.querySelector('[type="submit"]'); b.disabled = true; b.textContent = "Salvando…";
  try {
    await updateDoc(doc(db, "pedidosDep", id), atualizacao);
    const aviso = atualizacao.material && atualizacao.material !== (antes.material || "") ? "material" : antes.status !== dados.status ? dados.status : atualizacao.resposta !== (antes.resposta || "") ? "respondido" : null;
    if (aviso && aviso !== "aguardando") chamarFuncao("notificar-lider", { pedidoId: id, aviso }).catch(() => {});
    toast("Solicitação atualizada.");
  } catch (err) { console.error(err); toast("Não foi possível salvar. Confira as permissões do Firestore."); }
  finally { b.disabled = false; b.textContent = "Salvar alterações"; }
});

$("#lista").addEventListener("click", (e) => {
  const b = e.target.closest("[data-acao]"); if (!b) return;
  const id = b.dataset.id, p = pedidos.find((x) => x.id === id); if (!p) return;
  const d = depDe(p.dep);
  if (b.dataset.acao === "conversa") {
    pararConversa?.(); $("#pedidoInfo").innerHTML = `<div class="cm-request-head"><div><b>${esc(p.titulo)}</b><small>${esc(d.nome || p.dep)}</small></div><span class="cm-pill ${esc(p.status)}">${esc(STATUS[p.status] || p.status)}</span></div>${resumo(p)}`;
    pararConversa = conversa($("#pedidoChat"), id, "midia", () => chamarFuncao("notificar-lider", { pedidoId: id, aviso: "mensagem" }).catch(() => {})); abrir("pedidoDlg");
    if (p.status === "aguardando") updateDoc(doc(db, "pedidosDep", id), { status: "visualizado", historico: arrayUnion({ s: "visualizado", em: Date.now() }), atualizadoEm: serverTimestamp() }).catch(console.warn);
  }
  if (b.dataset.acao === "whatsapp-pedido") {
    const frase = FRASES[p.status] || "A equipe de Mídia atualizou seu pedido.";
    zap(`A paz do Senhor, ${d.lider || "liderança"}! 🙏\n\n${frase}\n\n📌 *${p.titulo}*\nAcompanhe pelo SINAL: ${location.origin}/lider.html?p=${id}\n\n_Equipe de Mídia_`, d.whatsapp);
  }
  if (b.dataset.acao === "compartilhar-arte") {
    const file = arquivos.get(id); if (!file) return;
    const share = { files: [file], text: `${p.titulo}\n${location.origin}/lider.html?p=${id}` };
    if (navigator.canShare?.({ files: [file] })) navigator.share(share).catch(() => {});
    else toast("Este navegador não permite compartilhar a imagem diretamente. Baixe e anexe no WhatsApp.");
  }
});
$("#lista").addEventListener("change", (e) => {
  const id = e.target.dataset.arte, file = e.target.files?.[0]; if (!id || !file) return;
  if (!file.type.startsWith("image/")) { toast("Escolha uma imagem."); return; }
  if (file.size > 12 * 1024 * 1024) { toast("A imagem precisa ter até 12 MB."); return; }
  arquivos.set(id, file);
  const form = e.target.closest("form"); const botao = form?.querySelector(`[data-acao="compartilhar-arte"][data-id="${CSS.escape(id)}"]`); if (botao) botao.hidden = false;
  toast("Imagem pronta para compartilhar.");
});
$all("[data-fechar]").forEach((b) => b.addEventListener("click", () => fechar(b.dataset.fechar)));
$("#pedidoDlg").addEventListener("close", () => { pararConversa?.(); pararConversa = null; $("#pedidoChat").innerHTML = ""; });
