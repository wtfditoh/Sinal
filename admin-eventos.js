import { auth, db } from "./firebase-config.js";
import { uploadImagemSinal } from "./imgbb-upload.js";
import { corDeArquivo, guardarCor, lerCorCapa } from "./cor-capa.js";
import { EventoCampos } from "./evento-campos.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  collection, query, orderBy, onSnapshot, doc, updateDoc, deleteDoc,
  getDoc, getDocs, serverTimestamp, where, runTransaction
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $ = (id) => document.getElementById(id);
const esc = (v) => { const d = document.createElement("div"); d.textContent = v ?? ""; return d.innerHTML.replace(/"/g, "&quot;").replace(/'/g, "&#39;"); };
const lista = $("adminEventosLista");
const modal = $("editarEventoModal");
let eventos = [];
let eventoEditando = null;
let pararEventos = null;

function atualizarModoCriacao() {
  const modo = document.querySelector('input[name="eventoModo"]:checked')?.value || "evento";
  const cantina = modo === "cantina";
  const ajuda = $("eventoModoAjuda");
  if (ajuda) ajuda.textContent = cantina
    ? "Monte um cardápio simples: cadastre os produtos, coloque fotos e informe o Pix. A data não é necessária."
    : "Preencha as informações do evento. Os campos opcionais podem ser abertos quando precisar.";
  const data = $("eventoData")?.closest(".field");
  const horario = $("eventoHorario")?.closest(".field");
  if (data) data.hidden = cantina;
  if (horario) horario.hidden = cantina;
  const camisa = $("eventoCamisa")?.closest(".field");
  if (camisa) camisa.hidden = cantina;
  const opcoesIngresso = document.querySelector('[data-evb="create-tickets"]')?.closest(".field");
  if (opcoesIngresso) opcoesIngresso.hidden = cantina;
  ["eventoControleEntrada","eventoEndereco","eventoVagas","eventoAvisos"].forEach(id=>{
    const campo=$(id)?.closest(".field"); if(campo) campo.hidden=cantina;
  });
  const secaoExtra = $("eventoProgramacao")?.closest(".ae-form-section");
  if (secaoExtra) secaoExtra.hidden = cantina;
  const controle=$("eventoControleEntrada"); if(cantina&&controle) controle.checked=false;
  const titulo = $("btnPublicarEvento")?.querySelector("span");
  if (titulo) titulo.textContent = cantina ? "Publicar cantina" : "Publicar evento";
  const nome = $("eventoNome");
  if (nome) nome.placeholder = cantina ? "Ex.: Cantina do Culto de Jovens" : "Ex.: Congresso de Jovens";
  const localLabel = $("eventoLocal")?.previousElementSibling;
  if (localLabel) localLabel.textContent = cantina ? "Local de retirada (opcional)" : "Local";
  const desc = $("eventoDescricao");
  if (desc) desc.placeholder = cantina ? "Ex.: Faça seu pedido antecipado e retire na igreja." : "Conte um pouco sobre o evento...";
  const produtosField=document.querySelector('[data-evb="create-products"]')?.closest(".field");
  const produtosHead=produtosField?.querySelector(".evb-section-head small");
  const produtosLabel=produtosField?.querySelector(".evb-section-head label");
  const addProduto=produtosField?.querySelector("[data-evb-add=products]");
  if (produtosHead) produtosHead.textContent = cantina ? "Cadastre cada item do cardápio com preço, estoque e uma foto para deixar a escolha mais convidativa." : "Camisas, chaveiros, garrafas e outros itens.";
  if (produtosLabel) produtosLabel.textContent=cantina?"Cardápio":"Produtos do evento";
  if (addProduto) addProduto.textContent=cantina?"+ Adicionar item":"+ Adicionar produto";
}
document.querySelectorAll('input[name="eventoModo"]').forEach(r => r.addEventListener("change", atualizarModoCriacao));
atualizarModoCriacao();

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
      <div class="ae-info"><div class="ae-data">${e.modo === "cantina" ? "CANTINA / VENDAS" : esc(dataBR(e.data))}${e.horario && e.modo !== "cantina" ? ` · ${esc(e.horario)}` : ""}</div>
      <h3>${esc(e.nome || "Evento sem nome")}</h3><p>${e.modo === "cantina" ? `${inscritos} pedido(s) · ${e.inscricoesAbertas === false ? "Vendas encerradas" : "Pedidos abertos"}` : `${esc(e.local || "Local não informado")} · ${inscritos} inscrição(ões)`}</p>
      <div class="ae-actions"><button type="button" data-editar="${e.id}">Editar</button><button type="button" data-pagamentos="${e.id}">${e.modo === "cantina" ? "Pedidos" : "Pagamentos"}</button><button type="button" data-compartilhar-admin="${e.id}">WhatsApp</button><button type="button" data-copiar-admin="${e.id}">Copiar link</button>${e.controleEntrada ? `<button type="button" data-leitor="${e.id}">Copiar link do leitor</button><button type="button" class="ae-danger" data-revogar-leitor="${e.id}">Revogar / gerar novo</button>` : ""}<button type="button" class="ae-danger" data-excluir="${e.id}">Excluir</button></div></div>
    </article>`;
  }).join("");
}
async function carregarInscritos(evento) {
  const area = $("pagamentosEventoLista");
  $("pagamentosEventoTitulo").textContent = `${evento.modo === "cantina" ? "Pedidos da cantina" : "Pagamentos"} · ${evento.nome}`;
  area.innerHTML = '<p class="ae-loading">Carregando inscrições...</p>';
  $("pagamentosEventoModal").hidden = false;
  try {
    const snap = await getDocs(collection(db, "eventos", evento.id, "inscricoes"));
    if (!snap.size) { area.innerHTML = '<p class="ae-empty">Ainda não há inscrições.</p>'; return; }
    if (evento.modo === "cantina") {
      const grupos=new Map();
      snap.docs.forEach(d=>{const p=d.data();const chave=p.pedido||d.id;if(!grupos.has(chave))grupos.set(chave,[]);grupos.get(chave).push({id:d.id,...p});});
      area.innerHTML=[...grupos.entries()].map(([pedido,itens])=>{
        const primeiro=itens[0],pago=itens.every(x=>["confirmado","pago"].includes(String(x.status||"").toLowerCase()));
        const linhas=itens.flatMap(x=>x.itensEntregas||[]);
        const valor=itens.reduce((s,x)=>s+Number(x.valor||0),0);
        const retirado=linhas.length>0&&linhas.every(x=>Number(x.retirado||0)>=Number(x.quantidade||0));
        const resumo=linhas.map(x=>`${Number(x.quantidade||0)}x ${esc(x.nome)}${x.variacao?` · ${esc(x.variacao)}`:""}`).join(" · ");
        const telefone=String(primeiro.telefone||"").replace(/\D/g,"").replace(/^55/,"");
        return `<article class="ae-pagamento ae-order-card"><div class="ae-participante-info"><div class="ae-order-top"><b>${esc(primeiro.nome||"Sem nome")}</b><span class="ae-order-total">${valor.toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</span></div><small>Pedido ${esc(String(pedido).slice(0,8).toUpperCase())} · ${telefone?`WhatsApp: ${esc(primeiro.telefone)}`:"Sem telefone"}</small><div class="ae-order-items">${resumo||"Itens do pedido"}</div><span class="ae-status ${pago?"ok":"pendente"}">${pago?"Pagamento confirmado":"Aguardando pagamento"}</span><span class="ae-status ${retirado?"ok":"pendente"}">${retirado?"Pedido retirado":"Aguardando retirada"}</span>${pago&&telefone?`<button type="button" class="ae-whatsapp-confirm" data-share-confirm="1" data-tipo="cantina" data-nome="${esc(primeiro.nome||"")}" data-evento="${esc(evento.nome||"")}" data-telefone="${telefone}" data-itens="${esc(linhas.map(x=>`${x.quantidade}x ${x.nome}${x.variacao?` · ${x.variacao}`:""}`).join(" | "))}" data-valor="${valor.toFixed(2)}">Enviar confirmação pelo WhatsApp ↗</button>`:""}</div><div class="ae-payment-actions"><button type="button" data-status-pedido="${esc(String(pedido))}" data-novo-status="${pago?"aguardando pagamento":"confirmado"}" data-evento="${evento.id}">${pago?"Desfazer confirmação":"Confirmar pagamento"}</button>${pago&&!retirado&&linhas.length?`<button type="button" data-marcar-retirada="${primeiro.id}" data-evento="${evento.id}">Marcar como retirado</button>`:""}<button type="button" class="ae-participante-excluir" data-excluir-pedido="${esc(String(pedido))}" data-evento="${evento.id}" data-nome="${esc(primeiro.nome||"Sem nome")}">Excluir pedido</button></div></article>`;
      }).join("");
      return;
    }
    area.innerHTML = snap.docs.map(d => {
      const p = d.data(); const status = String(p.status || "aguardando pagamento").toLowerCase();
      const pago = status === "confirmado" || status === "pago";
      const temIngresso = !!(p.ticketId && p.ticketTokenHash);
      const entradaUsada = !!p.entradaUtilizadaEm;
      const camisaRetirada = !!p.camisaRetiradaEm;
      const primeiroDoPedido = !p.pedido || snap.docs.find(x => x.data().pedido === p.pedido)?.id === d.id;
      const resumoProdutos = Array.isArray(p.itensEntregas) && p.itensEntregas.length ? `<small>Produtos: ${p.itensEntregas.map(x => `${esc(x.nome)}${x.variacao?` · ${esc(x.variacao)}`:""} (${Number(x.retirado||0)}/${Number(x.quantidade||0)})`).join(" · ")}</small>` : "";
      const statusProdutos = !p.itensEntregas?.length ? "nenhum" : p.itensEntregas.every(x=>Number(x.retirado||0)>=Number(x.quantidade||0)) ? "retirado" : "pendente";
      const somenteProdutos=p.permiteEntrada===false;
      return `<article class="ae-pagamento"><div class="ae-participante-info"><b>${esc(p.nome || "Sem nome")}</b><small>${somenteProdutos?"Pedido para retirada":"Participante"} · ${esc(p.ingresso || "Inscrição")} · ${Number(p.valor || 0).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</small>${p.telefone ? `<small>WhatsApp: ${esc(p.telefone)}</small>` : ""}${p.email ? `<small>${esc(p.email)}</small>` : ""}${p.tamanhoCamisa ? `<small>Camisa: tamanho ${esc(p.tamanhoCamisa)}${camisaRetirada ? " · retirada" : " · pendente"}</small>` : ""}${resumoProdutos}<span class="ae-status ${pago ? "ok" : "pendente"}">${pago ? "Pagamento confirmado" : "Aguardando pagamento"}</span>${pago && p.telefone ? `<button type="button" class="ae-whatsapp-confirm" data-share-confirm="1" data-tipo="${evento.modo === "cantina" ? "cantina" : "evento"}" data-nome="${esc(p.nome||"")}" data-evento="${esc(evento.nome||"")}" data-telefone="${String(p.telefone).replace(/\D/g,"").replace(/^55/,"")}" data-itens="${esc((p.itensEntregas||[]).map(x=>`${x.quantidade}x ${x.nome}${x.variacao?` · ${x.variacao}`:""}`).join(" | "))}" data-valor="${Number(p.valor||0).toFixed(2)}">Enviar confirmação pelo WhatsApp ↗</button>` : ""}${entradaUsada ? '<small class="ae-participante-alerta">Entrada já utilizada</small>' : ""}</div><div class="ae-payment-actions">${p.pedido ? (primeiroDoPedido ? `<button type="button" data-status-pedido="${esc(p.pedido)}" data-novo-status="${pago ? "aguardando pagamento" : "confirmado"}" data-evento="${evento.id}">${pago ? "Desfazer pagamento do pedido" : "Confirmar pedido"}</button>` : "") : `<button type="button" data-status-inscricao="${d.id}" data-novo-status="${pago ? "aguardando pagamento" : "confirmado"}" data-evento="${evento.id}">${pago ? "Desfazer pagamento" : "Confirmar pagamento"}</button>`}${temIngresso ? `<button type="button" data-novo-codigo="${d.id}" data-evento="${evento.id}">Gerar novo código</button>` : ""}${evento.modo === "cantina" && pago && p.itensEntregas?.length && statusProdutos !== "retirado" ? `<button type="button" data-marcar-retirada="${d.id}" data-evento="${evento.id}">Marcar como retirado</button>` : evento.modo === "cantina" && statusProdutos === "retirado" ? `<span class="ae-status ok">Pedido retirado ✓</span>` : ""}<button type="button" class="ae-participante-excluir" data-excluir-inscricao="${d.id}" data-evento="${evento.id}" data-nome="${esc(p.nome || "Sem nome")}" data-status="${esc(status)}" data-entrada="${entradaUsada ? "sim" : "nao"}" data-camisa="${camisaRetirada ? "sim" : "nao"}" data-produtos="${statusProdutos}" data-acesso="${p.permiteEntrada===false?"nao":"sim"}">${somenteProdutos?"Excluir pedido":"Excluir participante"}</button></div></article>`;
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
  $("editEventoControleEntrada").checked = e.modo !== "cantina" && e.controleEntrada === true;
  const cantina=e.modo === "cantina";
  $("editarEventoTitulo").textContent=cantina?"Editar cantina":"Editar evento";
  ["editEventoControleEntrada","editEventoEndereco","editEventoVagas","editEventoAvisos","editEventoCamisa"].forEach(id=>{const campo=$(id)?.closest(".field");if(campo)campo.hidden=cantina;});
  const checkEntrada=$("editEventoControleEntrada")?.closest(".ae-check");if(checkEntrada)checkEntrada.hidden=cantina;
  ["edit-tickets","edit-schedule","edit-faq"].forEach(kind=>{const campo=document.querySelector(`[data-evb="${kind}"]`)?.closest(".field");if(campo)campo.hidden=cantina;});
  const dataCampo=$("editEventoData")?.closest(".field"),horaCampo=$("editEventoHorario")?.closest(".field");
  if(dataCampo)dataCampo.hidden=cantina;if(horaCampo)horaCampo.hidden=cantina;
  const localLabel=$("editEventoLocal")?.previousElementSibling;if(localLabel)localLabel.textContent=cantina?"Local de retirada (opcional)":"Local";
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

document.addEventListener("change", async e => {
  const fileInput=e.target.closest("[data-product-image]");
  if(!fileInput?.files?.[0]) return;
  const file=fileInput.files[0];
  const card=fileInput.closest("[data-row]");
  const urlInput=card?.querySelector('[data-key="imagem"]');
  const label=fileInput.closest("label");
  const original=label?.querySelector("span")?.textContent || "Ou envie uma foto do aparelho";
  try {
    if(label?.querySelector("span")) label.querySelector("span").textContent="Enviando foto...";
    const result=await uploadImagemSinal(file);
    if(!result?.data?.url) throw new Error("O envio não retornou um link de imagem.");
    if(urlInput){urlInput.value=result.data.url;urlInput.dispatchEvent(new Event("input",{bubbles:true}));}
    if(label?.querySelector("span")) label.querySelector("span").textContent="Foto enviada ✓";
    fileInput.value="";
  } catch(err){
    console.error("Falha ao enviar foto do produto:",err);
    if(label?.querySelector("span")) label.querySelector("span").textContent=original;
    toast("Não foi possível enviar a foto",err.message||"Tente novamente.");
  }
});

function desenharConfirmacao(dados){
  const canvas=document.createElement("canvas"); canvas.width=1080; canvas.height=1350;
  const ctx=canvas.getContext("2d");
  const grad=ctx.createLinearGradient(0,0,1080,1350); grad.addColorStop(0,"#17112f"); grad.addColorStop(.55,"#33216d"); grad.addColorStop(1,"#151b3a");
  ctx.fillStyle=grad; ctx.fillRect(0,0,1080,1350);
  ctx.fillStyle="rgba(255,255,255,.06)"; ctx.beginPath(); ctx.arc(950,140,300,0,Math.PI*2); ctx.fill(); ctx.beginPath(); ctx.arc(70,1190,260,0,Math.PI*2); ctx.fill();
  ctx.fillStyle="#c8b8ff"; ctx.font="700 30px Arial"; ctx.fillText("SINAL  ·  IEADERN PARQUE VERDE",80,105);
  ctx.fillStyle="#ffffff"; ctx.font="800 68px Arial"; ctx.fillText(dados.tipo==="cantina"?"RESERVA CONFIRMADA":"INSCRIÇÃO CONFIRMADA",80,270);
  ctx.fillStyle="#d8d0f5"; ctx.font="400 38px Arial"; ctx.fillText(`Olá, ${dados.nome}!`,80,350);
  ctx.fillStyle="#ffffff"; ctx.font="700 46px Arial"; ctx.fillText(dados.evento.slice(0,30),80,475);
  ctx.fillStyle="#d8d0f5"; ctx.font="400 30px Arial"; ctx.fillText(dados.tipo==="cantina"?"Seu pedido foi confirmado com sucesso.":"Seu pagamento foi confirmado com sucesso.",80,545);
  let y=665;
  if(dados.itens){ctx.fillStyle="#bca8ff";ctx.font="700 26px Arial";ctx.fillText("RESUMO DO PEDIDO",80,y);y+=58;ctx.fillStyle="#ffffff";ctx.font="400 29px Arial";for(const line of dados.itens.split(" | ").slice(0,7)){ctx.fillText(line.slice(0,48),90,y);y+=48;}}
  if(dados.valor>0){ctx.fillStyle="#ffffff";ctx.font="700 36px Arial";ctx.fillText(`Total: R$ ${dados.valor.toFixed(2).replace(".",",")}`,80,Math.min(1080,y+65));}
  ctx.fillStyle="#d8d0f5";ctx.font="400 28px Arial";ctx.fillText("Obrigado por fazer parte! ✨",80,1190);
  ctx.fillStyle="rgba(255,255,255,.55)";ctx.font="400 22px Arial";ctx.fillText("Esta mensagem confirma o recebimento do pagamento.",80,1260);
  return new Promise(resolve=>canvas.toBlob(resolve,"image/png",.94));
}
$("pagamentosEventoLista")?.addEventListener("click",async e=>{
  const btn=e.target.closest("[data-share-confirm]"); if(!btn)return;
  const popup=window.open("about:blank","_blank");
  const dados={tipo:btn.dataset.tipo,nome:btn.dataset.nome,evento:btn.dataset.evento,itens:btn.dataset.itens,valor:Number(btn.dataset.valor)||0};
  const texto=dados.tipo==="cantina"?`Olá, ${dados.nome}! 🥟\n\nSua reserva da cantina *${dados.evento}* foi confirmada!\n${dados.itens?`\n${dados.itens.replace(/ \| /g,"\n")}`:""}\n\nObrigado por apoiar nossa igreja! ✨`:`Olá, ${dados.nome}! ✨\n\nSeu pagamento da inscrição em *${dados.evento}* foi confirmado. Sua inscrição está reservada!\n\nNos vemos lá!`;
  try{
    const blob=await desenharConfirmacao(dados);
    if(blob&&navigator.canShare&&navigator.share){
      const file=new File([blob],"confirmacao-sinal.png",{type:"image/png"});
      if(navigator.canShare({files:[file]})){popup?.close();await navigator.share({files:[file],text});return;}
    }
    const url=`https://wa.me/55${btn.dataset.telefone}?text=${encodeURIComponent(texto)}`;
    if(popup) popup.location.href=url; else window.location.href=url;
    if(blob){const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="confirmacao-sinal.png";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500);toast("Imagem de confirmação pronta","A imagem foi baixada. Anexe-a na conversa do WhatsApp.");}
  }catch(err){if(err?.name!=="AbortError"){console.error(err);const url=`https://wa.me/55${btn.dataset.telefone}?text=${encodeURIComponent(texto)}`;if(popup)popup.location.href=url;else window.location.href=url;}else popup?.close();}
});

onAuthStateChanged(auth, user => {
  if (!user) return;
  if (pararEventos) pararEventos();
  pararEventos = onSnapshot(query(collection(db, "eventos"), orderBy("data", "asc")), async snap => {
    eventos = await Promise.all(snap.docs.map(async d => {
      let inscritos = 0;
      const dados=d.data();
      try { const c = await getDocs(collection(db, "eventos", d.id, "inscricoes")); inscritos = dados.modo === "cantina" ? c.docs.length : c.docs.filter(x => x.data().permiteEntrada !== false).length; } catch {}
      return { id:d.id, ...dados, inscritos };
    }));
    render();
  }, err => { console.error("Erro ao listar eventos:", err); toast("Erro", "Não foi possível carregar os eventos."); });
});

lista?.addEventListener("click", async e => {
  const b = e.target.closest("button"); if (!b) return;
  const ev = eventos.find(x => x.id === (b.dataset.editar || b.dataset.pagamentos || b.dataset.excluir || b.dataset.leitor || b.dataset.revogarLeitor || b.dataset.compartilharAdmin || b.dataset.copiarAdmin));
  if (!ev) return;
  const linkPublico=`${location.origin}/evento/${encodeURIComponent(ev.id)}`;
  if(b.dataset.compartilharAdmin){const texto=ev.modo==="cantina"?`🥟 *${ev.nome}*\n\nTem coisa gostosa te esperando! 😋\nConfira o cardápio, escolha seus produtos e faça sua reserva:\n${linkPublico}\n\nCompartilhe com a família! ✨`:`🎉 *${ev.nome}*\n\nConfira as informações e faça sua inscrição:\n${linkPublico}`;window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`,"_blank","noopener");return;}
  if(b.dataset.copiarAdmin){try{await navigator.clipboard.writeText(linkPublico);toast("Link copiado","A prévia já inclui a capa do evento ou da cantina.");}catch{prompt("Copie o link público:",linkPublico);}return;}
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
  const ehCantina = eventoEditando.modo === "cantina";
  if (!nome || (!ehCantina && !data)) return toast("Atenção", ehCantina ? "Informe o nome da cantina." : "Informe o nome e a data do evento.");
  if ($("editEventoPix").value.trim() && (!$("editEventoPixNome").value.trim() || !$("editEventoPixCidade").value.trim()))
    return toast("Dados do Pix", "Informe o nome do titular e a cidade da chave Pix para gerar o QR Code com valor.");
  const camposEvento = EventoCampos.get("edit");
  if(eventoEditando.modo === "cantina") camposEvento.ingressos=camposEvento.produtos.map(prod=>({id:`venda-${prod.id}`,nome:prod.nome,descricao:prod.descricao||"",preco:Number(prod.preco)||0,vagas:null,tipo:"produto",itensInclusos:[{produtoId:prod.id,quantidade:1}]}));
  const controleQR = $("editEventoControleEntrada");
  if (eventoEditando.modo !== "cantina" && (camposEvento.produtos.length || camposEvento.ingressos.some(t => ["combo","produto"].includes(t.tipo)))) controleQR.checked = true;
  const btn = $("salvarEdicaoEvento"); btn.disabled = true; btn.textContent = "Salvando...";
  try {
    const [y,m,d] = data.split("-").map(Number);
    const atualizacao = {
      nome, ...(ehCantina ? {} : {data: new Date(y,m-1,d,12,0)}), horario: ehCantina ? null : ($("editEventoHorario").value.trim() || null),
      local: $("editEventoLocal").value.trim() || null, descricao: $("editEventoDescricao").value.trim() || null,
      banner: $("editEventoBanner").value.trim() || null,
      galeria: $("editEventoGaleria").value.split("\n").map(x => x.trim()).filter(Boolean).slice(0,12),
      camisa: $("editEventoCamisa").value.trim() || null,
      tamanhosCamisa: [...document.querySelectorAll("#editEventoTamanhos input:checked")].map(x=>x.value),
      avisos: $("editEventoAvisos").value.split("\n").map(x => x.trim()).filter(Boolean).slice(0,20),
      ...camposEvento,
      controleEntrada: eventoEditando.modo !== "cantina" && controleQR.checked,
      chaveLeitorHash: eventoEditando.modo !== "cantina" && controleQR.checked ? (eventoEditando.chaveLeitorHash || null) : null,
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
  const btn=e.target.closest("[data-marcar-retirada]"); if(!btn)return;
  if(!confirm("Confirmar que todos os produtos deste pedido foram entregues?"))return;
  btn.disabled=true;
  try{
    const ref=doc(db,"eventos",btn.dataset.evento,"inscricoes",btn.dataset.marcarRetirada);
    const principal=await getDoc(ref); if(!principal.exists())throw new Error("Pedido não encontrado.");
    const pedido=principal.data().pedido;
    const snap=pedido?await getDocs(query(collection(db,"eventos",btn.dataset.evento,"inscricoes"),where("pedido","==",pedido))):null;
    const docs=snap?.docs?.length?snap.docs:[principal];
    await Promise.all(docs.map(item=>{
      const data=item.data();
      const linhas=(data.itensEntregas||[]).map(x=>({...x,retirado:Number(x.quantidade)||0}));
      return updateDoc(item.ref,{itensEntregas:linhas,produtosRetiradosEm:serverTimestamp(),produtosRetiradosPor:auth.currentUser?.uid||null});
    }));
    const ev=eventos.find(x=>x.id===btn.dataset.evento); if(ev)await carregarInscritos(ev);
    toast("Retirada registrada","O pedido foi marcado como entregue.");
  }catch(err){console.error(err);toast("Erro",err.message||"Não foi possível registrar a retirada.");btn.disabled=false;}
});

$("pagamentosEventoLista")?.addEventListener("click", async e => {
  const pedidoBtn = e.target.closest("[data-status-pedido]");
  const statusBtn = e.target.closest("[data-status-inscricao]");
  const codigoBtn = e.target.closest("[data-novo-codigo]");
  const excluirBtn = e.target.closest("[data-excluir-inscricao]");
  const excluirPedidoBtn = e.target.closest("[data-excluir-pedido]");
  const b = pedidoBtn || statusBtn || codigoBtn || excluirBtn || excluirPedidoBtn;
  if (!b) return;
  const ev = eventos.find(x => x.id === b.dataset.evento);
  b.disabled = true;
  try {
    if (pedidoBtn) {
      const itens = await getDocs(query(collection(db,"eventos",b.dataset.evento,"inscricoes"),where("pedido","==",b.dataset.statusPedido)));
      await Promise.all(itens.docs.map(item=>updateDoc(item.ref,{status:b.dataset.novoStatus,pagamentoAtualizadoEm:serverTimestamp(),pagamentoAtualizadoPor:auth.currentUser?.uid||null})));
      toast("Pedido atualizado", b.dataset.novoStatus === "confirmado" ? "Pagamento confirmado. Você já pode enviar a confirmação pelo WhatsApp." : "Pedido voltou para pendente.");
      if (ev) await carregarInscritos(ev);
      return;
    }
    if (statusBtn) {
      await updateDoc(doc(db,"eventos",b.dataset.evento,"inscricoes",b.dataset.statusInscricao), { status:b.dataset.novoStatus, pagamentoAtualizadoEm:serverTimestamp(), pagamentoAtualizadoPor:auth.currentUser?.uid || null });
      toast("Pagamento atualizado", b.dataset.novoStatus === "confirmado" ? "Pagamento confirmado. Você já pode enviar a confirmação pelo WhatsApp." : "Pagamento voltou para pendente.");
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

    if (excluirPedidoBtn) {
      if(!confirm(`Excluir o pedido de ${b.dataset.nome}? Os itens ainda não retirados voltarão ao estoque. Essa ação não pode ser desfeita.`)){b.disabled=false;return;}
      const itens=await getDocs(query(collection(db,"eventos",b.dataset.evento,"inscricoes"),where("pedido","==",b.dataset.excluirPedido)));
      await Promise.all(itens.docs.map(item=>chamarGerenciamentoInscricao(b.dataset.evento,item.id,"excluir")));
      if(ev)await carregarInscritos(ev);
      toast("Pedido excluído","O estoque dos produtos não retirados foi devolvido.");
      return;
    }
    if (excluirBtn) {
      const alertas = [b.dataset.status === "confirmado" || b.dataset.status === "pago" ? "Pagamento está confirmado" : "Pagamento ainda não confirmado", b.dataset.entrada === "sim" ? "entrada já utilizada" : "entrada não utilizada", b.dataset.camisa === "sim" ? "camisa já retirada" : "camisa não retirada", b.dataset.produtos === "retirado" ? "produtos já retirados" : b.dataset.produtos === "pendente" ? "produtos pendentes (estoque será devolvido)" : "sem produtos vinculados"].join("; ");
      if (!confirm(`Excluir a inscrição de ${b.dataset.nome}?

Situação: ${alertas}.

O ingresso e o QR Code individual deixarão de funcionar. Essa exclusão é permanente.`)) { b.disabled=false; return; }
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
