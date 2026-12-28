// Membros (com aniversários) e fotos dos cultos no app do líder.
import { db, collection, query, where, orderBy, getDocs, addDoc, updateDoc, deleteDoc, doc, serverTimestamp, onSnapshot, startAfter, limit, arrayUnion, $, esc, zap, toast, abrirSheet, TIPOS } from "./dep.js";
import { baixarImagem } from "./baixar.js";
import { uploadImagemSinal } from "./imgbb-upload.js";
import { prepararFoto } from "./foto-upload.js";

export function ouvirMembros(dep, receber) {
  return onSnapshot(query(collection(db, "membrosDept"), where("dep", "==", dep)), (s) => receber(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => receber([]));
}
function faltam(m) {
  const h = new Date(); h.setHours(0, 0, 0, 0);
  let d = new Date(h.getFullYear(), m.mes - 1, m.dia);
  if (d < h) d = new Date(h.getFullYear() + 1, m.mes - 1, m.dia);
  return Math.round((d - h) / 86400000);
}
const quandoFaz = (n) => (n === 0 ? "Hoje" : n === 1 ? "Amanhã" : `Em ${n} dias`);
const dm = (m) => `${String(m.dia).padStart(2, "0")}/${String(m.mes).padStart(2, "0")}`;
const linha = (m, botao) => `<div class="leader-library-row"><span>🎂</span><div><b>${esc(m.nome)}</b><small>${dm(m)} · ${quandoFaz(faltam(m))}</small></div>${botao}</div>`;

export function cardAniversarios(membros) {
  const prox = membros.filter((m) => faltam(m) <= 14).sort((a, b) => faltam(a) - faltam(b));
  return prox.length ? `<section class="dp-card leader-panel"><h2>Aniversários chegando</h2><div>${prox.map((m) => linha(m, `<button type="button" class="leader-download-button" data-parabens="${esc(m.id)}">Parabéns</button>`)).join("")}</div></section>` : "";
}
export function painelMembros(membros) {
  const lista = [...membros].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  return `<section class="dp-card leader-panel"><div class="leader-panel-head"><h2>Membros (${lista.length})</h2><button type="button" class="leader-text-button" data-membro="novo">＋ Adicionar</button></div>${lista.length ? `<div>${lista.map((m) => linha(m, `<button type="button" class="leader-download-button" data-membro="${esc(m.id)}">Editar</button>`)).join("")}</div>` : `<div class="leader-soft-empty">Cadastre os membros para lembrar dos aniversários.</div>`}</section>`;
}
export function parabens(m) {
  zap(`A paz do Senhor, ${m.nome.split(" ")[0]}! 🎉 Feliz aniversário! Que Deus te abençoe muito.`, m.whatsapp || "");
}
export function editarMembro(m, dep, uid) {
  const s = abrirSheet({ titulo: m ? "Editar membro" : "Novo membro", html: `<form class="dp-card">
    <label class="dp-campo"><span>Nome</span><input name="nome" required minlength="2" maxlength="60" value="${esc(m?.nome || "")}"></label>
    <div class="dp-dois"><label class="dp-campo"><span>Dia</span><input name="dia" type="number" inputmode="numeric" min="1" max="31" required value="${m?.dia || ""}"></label><label class="dp-campo"><span>Mês</span><input name="mes" type="number" inputmode="numeric" min="1" max="12" required value="${m?.mes || ""}"></label></div>
    <label class="dp-campo"><span>WhatsApp (opcional)</span><input name="whatsapp" inputmode="tel" maxlength="20" value="${esc(m?.whatsapp || "")}"></label>
    <p class="dp-erro" hidden></p><button class="dp-btn">Salvar</button>${m ? `<button type="button" class="dp-btn perigo" style="margin-top:8px">Remover</button>` : ""}</form>` });
  const f = $("form", s.el), erro = $(".dp-erro", s.el);
  const falhou = (t) => { erro.textContent = t; erro.hidden = false; };
  f.onsubmit = async (e) => {
    e.preventDefault();
    const dados = { nome: f.elements.namedItem("nome").value.trim(), dia: +f.dia.value, mes: +f.mes.value, whatsapp: f.whatsapp.value.trim() };
    if (dados.nome.length < 2 || new Date(2024, dados.mes - 1, dados.dia).getDate() !== dados.dia) return falhou("Confira o nome e a data de aniversário.");
    try {
      if (m) await updateDoc(doc(db, "membrosDept", m.id), dados);
      else await addDoc(collection(db, "membrosDept"), { ...dados, dep, autorUid: uid, criadoEm: serverTimestamp() });
      s.fechar(); toast("Membro salvo.");
    } catch { falhou("Não foi possível salvar. Confira a internet e as permissões."); }
  };
  $(".perigo", s.el)?.addEventListener("click", async () => {
    if (!confirm(`Remover ${m.nome}?`)) return;
    try { await deleteDoc(doc(db, "membrosDept", m.id)); s.fechar(); } catch { falhou("Não foi possível remover."); }
  });
}

export function editarPedido(p, aoSalvar) {
  let imagens = (p.imagens || []).filter((u) => /^https?:\/\//.test(u));
  const tipos = TIPOS.map((t) => `<option value="${esc(t.id)}" ${p.tipo === t.id ? "selected" : ""}>${esc(t.id)}</option>`).join("");
  const s = abrirSheet({ titulo: "Editar pedido", html: `<form class="dp-card leader-edit-request" id="editarPedidoForm">
    <p class="leader-form-intro">Atualize os dados enviados à Mídia. O tipo, as informações, o texto e as fotos de referência podem ser corrigidos.</p>
    <label class="dp-campo"><span>Tipo de pedido</span><select name="tipo" required>${tipos}</select></label>
    <label class="dp-campo"><span>Nome da programação / pedido</span><input name="titulo" maxlength="120" required value="${esc(p.titulo || "")}"></label>
    <div class="dp-dois"><label class="dp-campo"><span>Data</span><input name="data" type="date" value="${esc(p.data || "")}"></label><label class="dp-campo"><span>Horário</span><input name="hora" type="time" value="${esc(p.hora || "")}"></label></div>
    <label class="dp-campo"><span>Local</span><input name="local" maxlength="120" value="${esc(p.local || "")}"></label>
    <label class="dp-campo" id="editTextoWrap"><span>Texto que deve aparecer na arte</span><textarea name="texto" maxlength="1000">${esc(p.texto || "")}</textarea></label>
    <label class="dp-campo"><span>Detalhes para a Mídia</span><textarea name="detalhes" maxlength="2000">${esc(p.detalhes || "")}</textarea></label>
    <label class="dp-campo"><span>Link de referência (opcional)</span><input name="link" type="url" inputmode="url" placeholder="https://" maxlength="500" value="${esc(p.link || "")}"></label>
    <div class="dp-campo"><span>Fotos de referência</span><div class="leader-edit-images" id="editPedidoImages"></div><label class="dp-btn sec leader-edit-upload">＋ Adicionar fotos<input type="file" id="editPedidoFiles" accept="image/*" multiple hidden></label><small>Até 3 fotos no total.</small></div>
    <p class="dp-erro" id="editPedidoErro" hidden></p><button class="dp-btn" id="salvarPedidoEditado">Salvar alterações</button>
  </form>` });
  const f=$("#editarPedidoForm",s.el), erro=$("#editPedidoErro",s.el), files=$("#editPedidoFiles",s.el), salvar=$("#salvarPedidoEditado",s.el), textoWrap=$("#editTextoWrap",s.el);
  let enviando=false;
  const renderImagens=()=>{$("#editPedidoImages",s.el).innerHTML=imagens.length?imagens.map((url,i)=>`<label class="leader-edit-image"><img src="${esc(url)}" alt="Foto ${i+1}"><input type="checkbox" checked data-remover-img="${i}"><small>Manter</small></label>`).join(""):`<small class="leader-edit-muted">Nenhuma foto anexada.</small>`;};
  const ajustarTexto=()=>{textoWrap.hidden=/Cobertura|Registro|vídeo/i.test(f.elements.namedItem("tipo").value);};
  renderImagens(); ajustarTexto(); f.elements.namedItem("tipo").addEventListener("change",ajustarTexto);
  $("#editPedidoImages",s.el).addEventListener("change",e=>{const c=e.target.closest("[data-remover-img]");if(c&&!c.checked){imagens.splice(+c.dataset.removerImg,1);renderImagens();}});
  files.addEventListener("change",async()=>{const selecionadas=[...files.files].slice(0,Math.max(0,3-imagens.length));files.value="";if(!selecionadas.length)return;enviando=true;salvar.disabled=true;salvar.textContent="Enviando fotos…";
    for(const file of selecionadas){try{const prep=await prepararFoto(file);const up=await uploadImagemSinal(prep.arquivo);const url=up?.data?.url;if(url)imagens.push(url);else throw new Error("upload");}catch{erro.textContent="Uma foto não foi enviada. Tente novamente.";erro.hidden=false;}}
    renderImagens();enviando=false;salvar.disabled=false;salvar.textContent="Salvar alterações";
  });
  f.onsubmit=async(e)=>{e.preventDefault();erro.hidden=true;if(enviando)return;const link=f.elements.namedItem("link").value.trim();if(link&&!/^https?:\/\//i.test(link)){erro.textContent="O link precisa começar com http:// ou https://";erro.hidden=false;return;}
    const tipo=f.elements.namedItem("tipo").value;const dados={tipo:tipo.slice(0,40),titulo:f.elements.namedItem("titulo").value.trim().slice(0,120),data:f.elements.namedItem("data").value.slice(0,10),hora:f.elements.namedItem("hora").value.slice(0,5),local:f.elements.namedItem("local").value.trim().slice(0,120),texto:textoWrap.hidden?"":f.elements.namedItem("texto").value.trim().slice(0,1000),detalhes:f.elements.namedItem("detalhes").value.trim().slice(0,2000),link:link.slice(0,500),imagens:imagens.slice(0,3)};
    if(!dados.titulo){erro.textContent="Informe o nome do pedido.";erro.hidden=false;return;}salvar.disabled=true;salvar.textContent="Salvando…";
    try{await updateDoc(doc(db,"pedidosDep",p.id),{...dados,atualizadoEm:serverTimestamp(),historico:arrayUnion({s:"editado",em:Date.now()})});toast("Pedido atualizado. A Mídia poderá ver as correções.");s.fechar();aoSalvar?.();}
    catch{erro.textContent="Não foi possível salvar. Confira a conexão e as permissões do Firestore.";erro.hidden=false;salvar.disabled=false;salvar.textContent="Salvar alterações";}
  };
}

export function cancelarPedido(p, aoCancelar) {
  const s=abrirSheet({titulo:"Cancelar pedido",html:`<form class="dp-card leader-cancel-request" id="cancelarPedidoForm">
    <div class="leader-cancel-symbol">!</div><h2>Cancelar este pedido?</h2><p><b>${esc(p.titulo)}</b> será marcado como cancelado. A Mídia receberá o aviso e o registro continuará disponível no histórico.</p>
    <label class="dp-campo"><span>Motivo do cancelamento</span><textarea name="motivo" required maxlength="500" placeholder="Conte brevemente por que o pedido será cancelado…"></textarea></label>
    <p class="dp-erro" id="cancelarPedidoErro" hidden></p><button class="dp-btn perigo" id="confirmarCancelamento">Confirmar cancelamento</button><button class="dp-btn contorno" type="button" id="voltarCancelamento">Manter pedido</button>
  </form>`});
  const f=$("#cancelarPedidoForm",s.el),erro=$("#cancelarPedidoErro",s.el),b=$("#confirmarCancelamento",s.el);
  $("#voltarCancelamento",s.el).onclick=()=>s.fechar();
  f.onsubmit=async(e)=>{e.preventDefault();const motivo=f.elements.namedItem("motivo").value.trim();if(!motivo){erro.textContent="Informe o motivo do cancelamento.";erro.hidden=false;return;}b.disabled=true;b.textContent="Cancelando…";
    try{await updateDoc(doc(db,"pedidosDep",p.id),{cancelado:true,cancelamentoMotivo:motivo.slice(0,500),canceladoEm:serverTimestamp(),atualizadoEm:serverTimestamp(),historico:arrayUnion({s:"cancelado",em:Date.now(),motivo:motivo.slice(0,500)})});toast("Pedido cancelado. O histórico foi preservado.");s.fechar();aoCancelar?.();}
    catch{erro.textContent="Não foi possível cancelar. Confira a conexão e as permissões.";erro.hidden=false;b.disabled=false;b.textContent="Confirmar cancelamento";}
  };
}

export async function abrirFotos(culto) {
  const PAGE = 12; let cursor = null, fotos = [], carregando = false, acabou = false;
  const s = abrirSheet({ titulo: `Fotos · ${culto.tipo || "Culto"}`, html: `<div class="dp-card leader-photo-loading">Carregando fotos…</div>` });
  const render = () => {
    s.corpo.innerHTML = fotos.length ? `<div class="lid-fotos">${fotos.map((f,i)=>`<figure><a href="${esc(f.url)}" target="_blank" rel="noopener"><img src="${esc(f.thumb || f.url)}" alt="Foto ${i+1}" loading="lazy"></a><button type="button" class="leader-download-button" data-i="${i}">Baixar</button></figure>`).join("")}</div>${!acabou?`<button type="button" class="dp-btn sec leader-load-photos" data-carregar>Carregar mais fotos</button>`:`<p class="leader-photo-end">Todas as fotos foram carregadas.</p>`}` : `<div class="leader-soft-empty">A Mídia ainda não enviou fotos deste culto.</div>`;
  };
  async function carregar(inicial=false) {
    if (carregando || acabou) return; carregando=true;
    const botao=$("[data-carregar]",s.corpo); if(botao){botao.disabled=true;botao.textContent="Carregando…";}
    try {
      const base=query(collection(db,"cultos",culto.id,"fotos"),orderBy("criadoEm","desc"),...(cursor?[startAfter(cursor)]:[]),limit(PAGE));
      const snap=await getDocs(base); cursor=snap.docs.at(-1)||cursor;
      const lote=snap.docs.map(d=>d.data()).filter(f=>/^https?:\/\//.test(f.url||""));
      if(inicial) lote.push(...[culto.fotoPregador,culto.fotoLouvor].filter(Boolean).map(url=>({url})));
      fotos.push(...lote); acabou=snap.size<PAGE; render();
    } catch { if(!fotos.length)s.corpo.innerHTML=`<div class="leader-soft-empty">Não foi possível carregar as fotos.</div>`; else toast("Não foi possível carregar mais fotos."); }
    finally{carregando=false;}
  }
  s.corpo.onclick=async(e)=>{const b=e.target.closest("[data-i],[data-carregar]");if(!b)return;if(b.hasAttribute("data-carregar"))return carregar();baixarImagem(fotos[+b.dataset.i].url,`foto-${+b.dataset.i+1}`,b);};
  await carregar(true);
}
