import { auth, db } from "./firebase-config.js";
import { uploadImagemSinal } from "./imgbb-upload.js";
import { corDeArquivo, guardarCor, lerCorCapa } from "./cor-capa.js";
import { EventoCampos } from "./evento-campos.js";
import { oferecerWhatsApp } from "./zap-confirmacao.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  collection, query, orderBy, onSnapshot, doc, updateDoc, deleteDoc,
  getDocs, getDoc, serverTimestamp, where, runTransaction
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $ = (id) => document.getElementById(id);
const esc = (v) => { const d = document.createElement("div"); d.textContent = v ?? ""; return d.innerHTML.replace(/"/g, "&quot;").replace(/'/g, "&#39;"); };
const lista = $("adminEventosLista");
const modal = $("editarEventoModal");
let eventos = [];
let eventoEditando = null;
let pararEventos = null;

function toast(titulo, mensagem) {
  const el = $("adminEventosMsg");
  if (!el) return;
  el.innerHTML = `<b>${esc(titulo)}</b><span>${esc(mensagem)}</span>`;
  el.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { el.hidden = true; }, 4500);
}
function dataInput(ts) {
  if (!ts?.toDate) return "";
  const d = ts.toDate();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}
function dataBR(ts) {
  if (!ts?.toDate) return "Data não definida";
  return ts.toDate().toLocaleDateString("pt-BR", {day:"2-digit", month:"short", year:"numeric"});
}
function render() {
  if (!lista) return;
  if (!eventos.length) {
    lista.innerHTML = '<div class="ae-empty">Nenhum evento cadastrado ainda.</div>';
    return;
  }
  lista.innerHTML = eventos.map(e => {
    const inscritos = Number(e.inscritos || 0);
    return `<article class="ae-card">
      ${e.banner ? `<img class="ae-thumb" src="${esc(e.banner)}" alt="Banner de ${esc(e.nome)}" loading="lazy" onerror="this.hidden=true">` : '<div class="ae-thumb ae-thumb-vazio">🎉</div>'}
      <div class="ae-info"><div class="ae-data">${esc(dataBR(e.data))}${e.horario ? ` · ${esc(e.horario)}` : ""}</div>
      <h3>${esc(e.nome || "Evento sem nome")}</h3><p>${esc(e.local || "Local não informado")} · ${inscritos} inscrição(ões)</p>
      <div class="ae-actions"><button type="button" data-editar="${e.id}">Editar</button><button type="button" data-pagamentos="${e.id}">Pagamentos</button>${e.controleEntrada ? `<button type="button" data-leitor="${e.id}">Copiar link do leitor</button><button type="button" class="ae-danger" data-revogar-leitor="${e.id}">Revogar / gerar novo</button>` : ""}<button type="button" class="ae-danger" data-excluir="${e.id}">Excluir</button></div></div>
    </article>`;
  }).join("");
}
// Depois de confirmar o pagamento: oferece avisar a pessoa no WhatsApp, com imagem e mensagem prontas.
function avisarWhatsApp(ev, ps) {
  const p = ps.find((x) => x.telefone) || ps[0] || {};
  const grupos = new Map(); for (const x of ps) { const n = x.ingresso || "Inscrição"; grupos.set(n, (grupos.get(n) || 0) + 1); }
  oferecerWhatsApp({ tipo: "inscricao", titulo: ev?.nome || "o evento", nome: p.nome || "", telefone: p.telefone || "", linhas: [...grupos].map(([n, q]) => `${q}× ${n}`),
    total: ps.reduce((t, x) => t + Number(x.valor || 0), 0), codigo: p.pedido ? String(p.pedido).slice(-5).toUpperCase() : "" });
}

async function carregarInscritos(evento) {
  const area = $("pagamentosEventoLista");
  $("pagamentosEventoTitulo").textContent = `Pagamentos · ${evento.nome}`;
  area.innerHTML = '<p class="ae-loading">Carregando inscrições...</p>';
  $("pagamentosEventoModal").hidden = false;
  try {
    const snap = await getDocs(collection(db, "eventos", evento.id, "inscricoes"));
    if (!snap.size) { area.innerHTML = '<p class="ae-empty">Ainda não há inscrições.</p>'; return; }
    area.innerHTML = snap.docs.map(d => {
      const p = d.data(); const status = String(p.status || "aguardando pagamento").toLowerCase();
      const pago = status === "confirmado" || status === "pago";
      const temIngresso = !!(p.ticketId && p.ticketTokenHash);
      const entradaUsada = !!p.entradaUtilizadaEm;
      const camisaRetirada = !!p.camisaRetiradaEm;
      const primeiroDoPedido = !p.pedido || snap.docs.find(x => x.data().pedido === p.pedido)?.id === d.id;
      const resumoProdutos = Array.isArray(p.itensEntregas) && p.itensEntregas.length ? `<small>Produtos: ${p.itensEntregas.map(x => `${esc(x.nome)} (${Number(x.retirado||0)}/${Number(x.quantidade||0)})`).join(" · ")}</small>` : "";
      const statusProdutos = !p.itensEntregas?.length ? "nenhum" : p.itensEntregas.every(x=>Number(x.retirado||0)>=Number(x.quantidade||0)) ? "retirado" : "pendente";
      const somenteProdutos=p.permiteEntrada===false;
      return `<article class="ae-pagamento"><div class="ae-participante-info"><b>${esc(p.nome || "Sem nome")}</b><small>${somenteProdutos?"Pedido para retirada":"Participante"} · ${esc(p.ingresso || "Inscrição")} · ${Number(p.valor || 0).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</small>${p.telefone ? `<small>WhatsApp: ${esc(p.telefone)}</small>` : ""}${p.email ? `<small>${esc(p.email)}</small>` : ""}${p.tamanhoCamisa ? `<small>Camisa: tamanho ${esc(p.tamanhoCamisa)}${camisaRetirada ? " · retirada" : " · pendente"}</small>` : ""}${resumoProdutos}<span class="ae-status ${pago ? "ok" : "pendente"}">${pago ? "Pagamento confirmado" : "Aguardando pagamento"}</span>${entradaUsada ? '<small class="ae-participante-alerta">Entrada já utilizada</small>' : ""}</div><div class="ae-payment-actions">${p.pedido ? (primeiroDoPedido ? `<button type="button" data-status-pedido="${esc(p.pedido)}" data-novo-status="${pago ? "aguardando pagamento" : "confirmado"}" data-evento="${evento.id}">${pago ? "Desfazer pagamento do pedido" : "Confirmar pedido"}</button>` : "") : `<button type="button" data-status-inscricao="${d.id}" data-novo-status="${pago ? "aguardando pagamento" : "confirmado"}" data-evento="${evento.id}">${pago ? "Desfazer pagamento" : "Confirmar pagamento"}</button>`}${temIngresso ? `<button type="button" data-novo-codigo="${d.id}" data-evento="${evento.id}">Gerar novo código</button>` : ""}<button type="button" class="ae-participante-excluir" data-excluir-inscricao="${d.id}" data-evento="${evento.id}" data-nome="${esc(p.nome || "Sem nome")}" data-status="${esc(status)}" data-entrada="${entradaUsada ? "sim" : "nao"}" data-camisa="${camisaRetirada ? "sim" : "nao"}" data-produtos="${statusProdutos}" data-acesso="${p.permiteEntrada===false?"nao":"sim"}">${somenteProdutos?"Excluir pedido":"Excluir participante"}</button></div></article>`;
    }).join("");
  } catch (e) {
    console.error("Erro ao carregar pagamentos:", e);
    area.innerHTML = '<p class="ae-empty">Não foi possível carregar as inscrições. Verifique as permissões do Firestore.</p>';
  }
}
function abrirEdicao(e) {
  eventoEditando = e;
  $("editEventoNome").value = e.nome || "";
  $("editEventoData").value = dataInput(e.data);
  $("editEventoHorario").value = e.horario || "";
  $("editEventoLocal").value = e.local || "";
  $("editEventoDescricao").value = e.descricao || "";
  EventoCampos.set("edit", e);
  $("editEventoBanner").value = e.banner || "";
  $("editEventoGaleria").value = (e.galeria || []).join("\n");
  $("editEventoCamisa").value = e.camisa || "";
  document.querySelectorAll("#editEventoTamanhos input").forEach(x=>x.checked=(e.tamanhosCamisa||[]).includes(x.value));
  $("editEventoAvisos").value = (e.avisos || []).join("\n");
  $("editEventoControleEntrada").checked = e.controleEntrada === true;
  $("editEventoEndereco").value = e.endereco || "";
  $("editEventoVagas").value = e.vagas || "";
  $("editEventoPix").value = e.pix || "";
  $("editEventoPixNome").value = e.pixNome || "";
  $("editEventoPixCidade").value = e.pixCidade || "";
  $("editEventoZap").value = e.whatsapp || "";
  $("editEventoInscricoes").checked = e.inscricoesAbertas !== false;
  modal.hidden = false;
}

async function solicitarLinkLeitor(evento, acao = "obter") {
  try {
    const user = auth.currentUser;
    if (!user) throw new Error("Faça login novamente para gerenciar o leitor.");
    const token = await user.getIdToken();
    const resposta = await fetch("/.netlify/functions/gerenciar-leitor", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ eventoId: evento.id, acao })
    });
    const dados = await resposta.json().catch(() => ({}));
    if (!resposta.ok || !dados.ok || !dados.codigo) throw new Error(dados.erro || "Não foi possível obter o link curto do leitor.");
    const url = `${location.origin}/r/${dados.codigo}`;
    try { await navigator.clipboard.writeText(url); toast(acao === "novo" ? "Novo link gerado e copiado" : "Link do leitor copiado", "Este é o link padrão da equipe. Ele continuará funcionando até você revogá-lo."); }
    catch { prompt("Copie e envie somente aos responsáveis pela leitura:", url); }
  } catch (err) { console.error(err); toast("Erro", err.message || "Não foi possível gerenciar o link do leitor."); }
}

onAuthStateChanged(auth, user => {
  if (!user) return;
  if (pararEventos) pararEventos();
  pararEventos = onSnapshot(query(collection(db, "eventos"), orderBy("data", "asc")), async snap => {
    eventos = await Promise.all(snap.docs.map(async d => {
      let inscritos = 0;
      try { const c = await getDocs(collection(db, "eventos", d.id, "inscricoes")); inscritos = c.docs.filter(x => x.data().permiteEntrada !== false).length; } catch {}
      return { id:d.id, ...d.data(), inscritos };
    }));
    render();
  }, err => { console.error("Erro ao listar eventos:", err); toast("Erro", "Não foi possível carregar os eventos."); });
});

lista?.addEventListener("click", async e => {
  const b = e.target.closest("button"); if (!b) return;
  const ev = eventos.find(x => x.id === (b.dataset.editar || b.dataset.pagamentos || b.dataset.excluir || b.dataset.leitor || b.dataset.revogarLeitor));
  if (!ev) return;
  if (b.dataset.editar) abrirEdicao(ev);
  if (b.dataset.pagamentos) carregarInscritos(ev);
  if (b.dataset.leitor) solicitarLinkLeitor(ev, "obter");
  if (b.dataset.revogarLeitor) {
    if (confirm(`Revogar o link atual de ${ev.nome} e gerar outro? Todos que estiverem usando o link antigo perderão o acesso.`)) solicitarLinkLeitor(ev, "novo");
  }
  if (b.dataset.excluir) {
    if (!confirm(`Excluir o evento “${ev.nome}”? As inscrições vinculadas também serão removidas. Essa ação não pode ser desfeita.`)) return;
    try {
      const refs = await getDocs(collection(db, "eventos", ev.id, "inscricoes"));
      await Promise.all(refs.docs.map(d => deleteDoc(d.ref)));
      const cont = await getDocs(collection(db, "eventos", ev.id, "contagem"));
      await Promise.all(cont.docs.map(d => deleteDoc(d.ref)));
      await deleteDoc(doc(db, "eventos", ev.id));
      toast("Evento excluído", "O evento e suas inscrições foram removidos.");
    } catch (err) { console.error(err); toast("Erro", "Não foi possível excluir. Confira as regras do Firestore."); }
  }
});

$("salvarEdicaoEvento")?.addEventListener("click", async () => {
  if (!eventoEditando) return;
  const nome = $("editEventoNome").value.trim();
  const data = $("editEventoData").value;
  if (!nome || !data) return toast("Atenção", "Informe o nome e a data do evento.");
  if ($("editEventoPix").value.trim() && (!$("editEventoPixNome").value.trim() || !$("editEventoPixCidade").value.trim()))
    return toast("Dados do Pix", "Informe o nome do titular e a cidade da chave Pix para gerar o QR Code com valor.");
  const camposEvento = EventoCampos.get("edit");
  const controleQR = $("editEventoControleEntrada");
  if (camposEvento.produtos.length || camposEvento.ingressos.some(t => ["combo","produto"].includes(t.tipo))) controleQR.checked = true;
  const btn = $("salvarEdicaoEvento"); btn.disabled = true; btn.textContent = "Salvando...";
  try {
    const [y,m,d] = data.split("-").map(Number);
    const atualizacao = {
      nome, data: new Date(y,m-1,d,12,0), horario: $("editEventoHorario").value.trim() || null,
      local: $("editEventoLocal").value.trim() || null, descricao: $("editEventoDescricao").value.trim() || null,
      banner: $("editEventoBanner").value.trim() || null,
      galeria: $("editEventoGaleria").value.split("\n").map(x => x.trim()).filter(Boolean).slice(0,12),
      camisa: $("editEventoCamisa").value.trim() || null,
      tamanhosCamisa: [...document.querySelectorAll("#editEventoTamanhos input:checked")].map(x=>x.value),
      avisos: $("editEventoAvisos").value.split("\n").map(x => x.trim()).filter(Boolean).slice(0,20),
      ...camposEvento,
      controleEntrada: controleQR.checked,
      chaveLeitorHash: controleQR.checked ? (eventoEditando.chaveLeitorHash || null) : null,
      corCapa: lerCorCapa($("editEventoBanner"), eventoEditando?.corCapa || null, eventoEditando?.banner || null),
      endereco: $("editEventoEndereco").value.trim() || null,
      vagas: $("editEventoVagas").value ? Math.max(1, Number($("editEventoVagas").value)) : null,
      pix: $("editEventoPix").value.trim() || null,
      pixNome: $("editEventoPixNome").value.trim() || null,
      pixCidade: $("editEventoPixCidade").value.trim() || null,
      whatsapp: $("editEventoZap").value.replace(/\D/g,"") || null,
      inscricoesAbertas: $("editEventoInscricoes").checked, atualizadoEm: serverTimestamp()
    };
    const eventoRef = doc(db,"eventos",eventoEditando.id);
    await runTransaction(db, async tx => {
      const atual = await tx.get(eventoRef);
      if (!atual.exists()) throw new Error("Este evento não existe mais.");
      const produtosAtuais = Array.isArray(atual.data().produtos) ? atual.data().produtos : [];
      const produtosOriginais = Array.isArray(eventoEditando.produtos) ? eventoEditando.produtos : [];
      atualizacao.produtos = camposEvento.produtos.map(prod => {
        const original = produtosOriginais.find(x => String(x.id) === String(prod.id));
        const atualProduto = produtosAtuais.find(x => String(x.id) === String(prod.id));
        const estoqueFoiEditado = !original || String(prod.estoque ?? "") !== String(original.estoque ?? "");
        return original && atualProduto && !estoqueFoiEditado ? {...prod, estoque:atualProduto.estoque} : prod;
      });
      tx.update(eventoRef, atualizacao);
    });
    modal.hidden = true; toast("Alterações salvas", "O evento foi atualizado.");
  } catch (err) { console.error(err); toast("Erro", "Não foi possível salvar as alterações."); }
  finally { btn.disabled = false; btn.textContent = "Salvar alterações"; }
});

$("fecharEditarEvento")?.addEventListener("click", () => { modal.hidden = true; });
$("fecharEditarEventoTopo")?.addEventListener("click", () => { modal.hidden = true; });
modal?.addEventListener("click", e => { if (e.target === modal) modal.hidden = true; });
$("fecharPagamentosEvento")?.addEventListener("click", () => { $("pagamentosEventoModal").hidden = true; });
$("pagamentosEventoModal")?.addEventListener("click", e => { if (e.target.id === "pagamentosEventoModal") e.currentTarget.hidden = true; });
async function chamarGerenciamentoInscricao(eventoId, inscricaoId, acao) {
  const user = auth.currentUser;
  if (!user) throw new Error("Faça login novamente para continuar.");
  const token = await user.getIdToken();
  const resposta = await fetch("/.netlify/functions/gerenciar-inscricao", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ eventoId, inscricaoId, acao })
  });
  const dados = await resposta.json().catch(() => ({}));
  if (!resposta.ok || !dados.ok) throw new Error(dados.erro || "Não foi possível concluir a ação.");
  return dados;
}

$("pagamentosEventoLista")?.addEventListener("click", async e => {
  const pedidoBtn = e.target.closest("[data-status-pedido]");
  const statusBtn = e.target.closest("[data-status-inscricao]");
  const codigoBtn = e.target.closest("[data-novo-codigo]");
  const excluirBtn = e.target.closest("[data-excluir-inscricao]");
  const b = pedidoBtn || statusBtn || codigoBtn || excluirBtn;
  if (!b) return;
  const ev = eventos.find(x => x.id === b.dataset.evento);
  b.disabled = true;
  try {
    if (pedidoBtn) {
      const itens = await getDocs(query(collection(db,"eventos",b.dataset.evento,"inscricoes"),where("pedido","==",b.dataset.statusPedido)));
      await Promise.all(itens.docs.map(item=>updateDoc(item.ref,{status:b.dataset.novoStatus,pagamentoAtualizadoEm:serverTimestamp(),pagamentoAtualizadoPor:auth.currentUser?.uid||null})));
      toast("Pedido atualizado", b.dataset.novoStatus === "confirmado" ? "Pagamento confirmado para todas as pessoas e itens deste pedido." : "Pedido voltou para pendente.");
      if (b.dataset.novoStatus === "confirmado") avisarWhatsApp(ev, itens.docs.map((d) => d.data()));
      if (ev) await carregarInscritos(ev);
      return;
    }
    if (statusBtn) {
      await updateDoc(doc(db,"eventos",b.dataset.evento,"inscricoes",b.dataset.statusInscricao), { status:b.dataset.novoStatus, pagamentoAtualizadoEm:serverTimestamp(), pagamentoAtualizadoPor:auth.currentUser?.uid || null });
      toast("Pagamento atualizado", b.dataset.novoStatus === "confirmado" ? (ev?.controleEntrada ? "Inscrição confirmada. O participante já pode gerar o ingresso pelo link individual da inscrição." : "Inscrição confirmada.") : "Pagamento voltou para pendente.");
      if (b.dataset.novoStatus === "confirmado") { const sn = await getDoc(doc(db,"eventos",b.dataset.evento,"inscricoes",b.dataset.statusInscricao)); if (sn.exists()) avisarWhatsApp(ev, [sn.data()]); }
      if (ev) await carregarInscritos(ev);
      return;
    }

    if (codigoBtn) {
      const dados = await chamarGerenciamentoInscricao(b.dataset.evento, b.dataset.novoCodigo, "novo-codigo");
      const mensagem = `Olá, ${dados.nome}! Aqui está seu novo código de recuperação do ingresso de ${ev?.nome || "evento"}: ${dados.codigo}. O código anterior foi invalidado. Guarde este novo código para recuperar seu ingresso, se precisar.`;
      let copiado = false;
      try { await navigator.clipboard.writeText(mensagem); copiado = true; } catch {}
      if (copiado) toast("Novo código gerado", "Mensagem copiada! É só colar no WhatsApp do participante. O código anterior já foi invalidado.");
      else prompt(`Copie e envie esta mensagem ao participante. O código anterior foi invalidado:`, mensagem);
      return;
    }

    if (excluirBtn) {
      const alertas = [b.dataset.status === "confirmado" || b.dataset.status === "pago" ? "Pagamento está confirmado" : "Pagamento ainda não confirmado", b.dataset.entrada === "sim" ? "entrada já utilizada" : "entrada não utilizada", b.dataset.camisa === "sim" ? "camisa já retirada" : "camisa não retirada", b.dataset.produtos === "retirado" ? "produtos já retirados" : b.dataset.produtos === "pendente" ? "produtos pendentes (estoque será devolvido)" : "sem produtos vinculados"].join("; ");
      if (!confirm(`Excluir a inscrição de ${b.dataset.nome}?

Situação: ${alertas}.

O ingresso e o QR Code individual deixarão de funcionar. Essa exclusão é permanente.`)) return;
      await chamarGerenciamentoInscricao(b.dataset.evento, b.dataset.excluirInscricao, "excluir");
      if (ev) { if (b.dataset.acesso !== "nao") ev.inscritos = Math.max(0, Number(ev.inscritos || 0) - 1); render(); await carregarInscritos(ev); }
      toast("Participante excluído", "A inscrição foi removida e o ingresso individual foi invalidado.");
    }
  } catch (err) {
    console.error(err);
    toast("Erro", err.message || "Não foi possível concluir a ação.");
    b.disabled = false;
  }
});

$("editEventoBannerArquivo")?.addEventListener("change", async e => {
  const file = e.target.files?.[0]; if (!file) return;
  const status = $("editEventoBannerStatus"); status.textContent = "Enviando imagem...";
  try { const cor = await corDeArquivo(file); const r = await uploadImagemSinal(file); $("editEventoBanner").value = r.data.url; guardarCor($("editEventoBanner"), r.data.url, cor); status.textContent = "Banner enviado ✓"; }
  catch (err) { console.error(err); status.textContent = err.message || "Falha no envio do banner."; }
});

// Upload opcional do banner ao publicar evento.
$("eventoBannerArquivo")?.addEventListener("change", async e => {
  const file = e.target.files?.[0]; if (!file) return;
  const status = $("eventoBannerStatus"); status.textContent = "Enviando imagem...";
  try { const cor = await corDeArquivo(file); const r = await uploadImagemSinal(file); $("eventoBanner").value = r.data.url; guardarCor($("eventoBanner"), r.data.url, cor); status.textContent = "Banner enviado ✓"; }
  catch (err) { console.error(err); status.textContent = err.message || "Falha no envio do banner."; }
});

async function anexarUploadsEmCampo(inputId, campoId, statusId, limite = 12) {
  const input = $(inputId), campo = $(campoId), status = $(statusId);
  if (!input || !campo || !input.files?.length) return;
  const arquivos = [...input.files].slice(0, limite);
  const urls = campo.value.split("\n").map(x => x.trim()).filter(Boolean);
  status.textContent = `Enviando ${arquivos.length} imagem(ns)...`;
  try {
    for (const file of arquivos) { const r = await uploadImagemSinal(file); urls.push(r.data.url); }
    campo.value = [...new Set(urls)].slice(0, limite).join("\n");
    status.textContent = `${arquivos.length} imagem(ns) adicionada(s) ✓`;
    input.value = "";
  } catch (err) { console.error(err); status.textContent = err.message || "Falha no envio."; }
}
$("eventoGaleriaArquivos")?.addEventListener("change", () => anexarUploadsEmCampo("eventoGaleriaArquivos", "eventoGaleria", "eventoGaleriaStatus"));
$("editEventoGaleriaArquivos")?.addEventListener("change", () => anexarUploadsEmCampo("editEventoGaleriaArquivos", "editEventoGaleria", "editEventoGaleriaStatus"));
for (const [inputId, campoId, statusId] of [["eventoCamisaArquivo","eventoCamisa","eventoCamisaStatus"],["editEventoCamisaArquivo","editEventoCamisa","editEventoCamisaStatus"]]) {
  $(inputId)?.addEventListener("change", async e => { const file=e.target.files?.[0]; if(!file)return; const status=$(statusId); status.textContent="Enviando imagem..."; try { const r=await uploadImagemSinal(file); $(campoId).value=r.data.url; status.textContent="Imagem enviada ✓"; e.target.value=""; } catch(err){ console.error(err); status.textContent=err.message||"Falha no envio."; } });
}
