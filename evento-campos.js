const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const brl = value => Number(value || 0).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const num = value => Number(String(value ?? 0).replace(",",".")) || 0;
const state = {};

function uid(){return globalThis.crypto?.randomUUID?.() || `item-${Date.now()}-${Math.random().toString(36).slice(2,8)}`;}

function parseSaboresEntrada(sabores){
  if (Array.isArray(sabores)) {
    return sabores.map(item => {
      if (item && typeof item === "object") {
        const nome = String(item.nome ?? item.sabor ?? "").trim();
        const rawQtd = item.estoque ?? item.quantidade ?? item.disponivel;
        const estoque = rawQtd === "" || rawQtd == null || !Number.isFinite(Number(rawQtd)) ? null : Math.max(0, Math.floor(Number(rawQtd)));
        return { nome, estoque };
      }
      const txt = String(item ?? "").trim();
      const match = txt.match(/^(.+?)\s*[:|]\s*(\d+)\s*$/);
      if (match) {
        return { nome: match[1].trim(), estoque: Math.max(0, parseInt(match[2], 10)) };
      }
      return { nome: txt, estoque: null };
    }).filter(x => x.nome);
  }
  return String(sabores || "").split("\n").map(v => {
    const txt = String(v).trim();
    const match = txt.match(/^(.+?)\s*[:|]\s*(\d+)\s*$/);
    if (match) return { nome: match[1].trim(), estoque: Math.max(0, parseInt(match[2], 10)) };
    return { nome: txt, estoque: null };
  }).filter(x => x.nome);
}

function formatarSaboresTexto(sabores){
  const lista = parseSaboresEntrada(sabores);
  return lista.map(s => s.estoque != null ? `${s.nome}: ${s.estoque}` : s.nome).join("\n");
}

function field(label,key,value="",type="text",placeholder=""){
 const numeric=type==="number"?`min="0" step="${key==="preco"?"0.01":"1"}"`:"";
 return `<label class="evb-field"><span>${label}</span><input data-key="${key}" type="${type}" ${numeric} value="${esc(value)}" placeholder="${esc(placeholder)}"></label>`;
}

function rowCard(scope,kind,item,index){
 const remove=`<button type="button" class="evb-remove" data-remove="${index}" aria-label="Remover">Remover</button>`;
 if(kind==="tickets") return `<article class="evb-card" data-row="${index}">
  <div class="evb-card-head"><b>Opção de inscrição ${index+1}</b>${remove}</div>
  <div class="evb-grid">${field("Nome da opção","nome",item.nome)}${item.tipo==="produto"?`<div class="evb-field"><span>Preço desta opção</span><b data-product-price>${brl((item.itensInclusos||[]).reduce((sum,inc)=>{const prod=(state[scope]?.products||[]).find(p=>String(p.id)===String(inc.produtoId));return sum+(num(prod?.preco))*Math.max(1,Number(inc.quantidade)||1);},0))}</b><small>Calculado pelo preço dos produtos vinculados.</small></div>`:field("Preço (R$)","preco",item.preco ?? 0,"text","0,00")}${field(item.tipo==="produto"?"Limite por pedido":"Limite de inscrições","vagas",item.vagas ?? "","number","Sem limite")}</div>
  <label class="evb-field"><span>Descrição</span><input data-key="descricao" value="${esc(item.descricao||"")}" placeholder="Ex.: Acesso ao evento com camiseta oficial"></label>
  <label class="evb-field"><span>Tipo de opção</span><select data-key="tipo"><option value="acesso" ${(!item.tipo||item.tipo==="acesso")?"selected":""}>Inscrição (com entrada)</option><option value="produto" ${item.tipo==="produto"?"selected":""}>Só produto (sem inscrição/entrada)</option><option value="combo" ${item.tipo==="combo"?"selected":""}>Combo (inscrição + produto)</option></select></label>
  ${["combo","produto"].includes(item.tipo)?`<div class="evb-includes"><b>${item.tipo==="produto"?"Produto(s) desta opção":"Produtos incluídos no combo"}</b>${(state[scope]?.products||[]).length?(state[scope].products.map(prod=>{const inc=(item.itensInclusos||[]).find(x=>x.produtoId===prod.id);return `<label><input type="checkbox" data-include="${esc(prod.id)}" ${inc?"checked":""} ${prod.estoque===0&&!inc?"disabled":""}><span>${esc(prod.nome)}${prod.estoque===0?" · sem estoque":""}</span><input aria-label="Quantidade de ${esc(prod.nome)}" type="number" min="1" max="99" data-include-q="${esc(prod.id)}" value="${inc?.quantidade||1}" ${inc?"":"disabled"}></label>`;}).join("")):'<small>Cadastre o produto na seção Produtos do evento para vinculá-lo a esta opção.</small>'}</div>`:""}
  <small class="evb-hint">${item.tipo==="produto"?"Gera comprovante de retirada, mas não reserva vaga nem conta como participante.":item.tipo==="combo"?"Gera ingresso com acesso e vincula os produtos ao mesmo QR Code.":"Gera ingresso e conta uma vaga/participante."}</small>
 </article>`;
 if(kind==="schedule") return `<article class="evb-card" data-row="${index}">
  <div class="evb-card-head"><b>Atividade ${index+1}</b>${remove}</div>
  <div class="evb-grid">${field("Dia / data","dia",item.dia)}${field("Horário","hora",item.hora,"text","19:00")}</div>
  ${field("Nome da atividade","titulo",item.titulo)}
 </article>`;
 if(kind==="faq") return `<article class="evb-card" data-row="${index}">
  <div class="evb-card-head"><b>Pergunta ${index+1}</b>${remove}</div>
  ${field("Pergunta","p",item.p)}
  <label class="evb-field"><span>Resposta</span><textarea data-key="r" rows="2">${esc(item.r||"")}</textarea></label>
 </article>`;
 const saboresTexto = formatarSaboresTexto(item.saboresEstoque?.length ? item.saboresEstoque : item.sabores);
 return `<article class="evb-card" data-row="${index}">
  <div class="evb-card-head"><b>Item do cardápio ${index+1}</b>${remove}</div>
  <div class="evb-grid">${field("Nome do item","nome",item.nome)}${field("Preço (R$)","preco",item.preco ?? 0,"text","0,00")}${field("Estoque total (opcional)","estoque",item.estoque ?? "","number","Sem limite")}</div>
  ${field("Descrição (opcional)","descricao",item.descricao)}
  ${field("Foto do item (link da imagem)","imagem",item.imagem||"","url","https://...")}
  <label class="evb-field"><span>Ou envie uma foto do aparelho</span><input type="file" accept="image/*" data-product-image></label>
  <label class="evb-field"><span>Sabores e quantidade disponível (um por linha, opcional)</span><textarea data-key="sabores" rows="3" placeholder="Carne: 8&#10;Queijo: 5&#10;Frango com catupiry: 6">${esc(saboresTexto)}</textarea></label>
  <small class="evb-hint">Use <b>Sabor: quantidade</b> (ex.: <i>Carne: 8</i>) para limitar o disponível por sabor, ou apenas o nome do sabor se não tiver limite por sabor.</small>
 </article>`;
}

function normalize(kind,items){
 return (Array.isArray(items)?items:[]).map((x,i)=>{
   const base = {...x,id:x.id||(kind==="tickets"?`legacy-ticket-${i}`:`legacy-${kind}-${i}`),_id:x._id||uid()};
   if (kind === "products") base.sabores = formatarSaboresTexto(x.saboresEstoque?.length ? x.saboresEstoque : x.sabores);
   return base;
 });
}

function mount(scope,kind){
 const host=document.querySelector(`[data-evb="${scope}-${kind}"]`);
 if(!host)return;
 const arr=state[scope][kind];
 host.innerHTML=arr.length?arr.map((item,i)=>rowCard(scope,kind,item,i)).join(""):`<div class="evb-empty">Nenhum item adicionado ainda.</div>`;
 host.querySelectorAll("[data-remove]").forEach(btn=>btn.addEventListener("click",()=>{const removido=arr.splice(Number(btn.dataset.remove),1)[0];mount(scope,kind);if(kind==="products"){state[scope].tickets.forEach(t=>{t.itensInclusos=(t.itensInclusos||[]).filter(x=>String(x.produtoId)!==String(removido?.id));});mount(scope,"tickets");}}));
 host.querySelectorAll("[data-row]").forEach(card=>{
  const idx=Number(card.dataset.row);
  card.querySelectorAll("[data-key]").forEach(input=>input.addEventListener("input",()=>{
   const key=input.dataset.key; arr[idx][key]=input.value;
   if(kind==="products"){
     if(key==="sabores") delete arr[idx].saboresEstoque;
     mount(scope,"tickets");
   }
   if(key==="tipo"){if(!["combo","produto"].includes(input.value))arr[idx].itensInclusos=[];mount(scope,kind);}
  }));
  card.querySelectorAll("[data-include]").forEach(input=>input.addEventListener("change",()=>{
   const id=input.dataset.include, list=arr[idx].itensInclusos||[];
   const found=list.findIndex(x=>x.produtoId===id);
   if(input.checked){if(found<0)list.push({produtoId:id,quantidade:1});}
   else if(found>=0)list.splice(found,1);
   arr[idx].itensInclusos=list;mount(scope,kind);
  }));
  card.querySelectorAll("[data-include-q]").forEach(input=>input.addEventListener("input",()=>{
   const item=(arr[idx].itensInclusos||[]).find(x=>x.produtoId===input.dataset.includeQ);
   if(item)item.quantidade=Math.max(1,Math.min(99,Number(input.value)||1));
   if(arr[idx].tipo==="produto"){
    const total=(arr[idx].itensInclusos||[]).reduce((sum,inc)=>{const prod=(state[scope].products||[]).find(p=>String(p.id)===String(inc.produtoId));return sum+(num(prod?.preco))*Math.max(1,Number(inc.quantidade)||1);},0);
    const price=card.querySelector("[data-product-price]");if(price)price.textContent=brl(total);
   }
  }));
 });
}

function legacyTickets(text){
 return String(text||"").split("\n").map(x=>x.trim()).filter(Boolean).map(line=>{
  const [nome,preco,vagas]=line.split("|").map(x=>x.trim());
  return {nome,preco:Number(String(preco||0).replace(",","."))||0,vagas:vagas?Number(vagas)||null:null};
 });
}
function legacySchedule(text){
 return String(text||"").split("\n").map(x=>x.trim()).filter(Boolean).map(line=>{
  const [dia,hora,titulo]=line.split("|").map(x=>x.trim());return{dia,hora,titulo};
 });
}
function legacyFaq(text){
 return String(text||"").split("\n").map(x=>x.trim()).filter(Boolean).map(line=>{
  const i=line.indexOf("?");return{p:i>=0?line.slice(0,i+1).trim():line,r:i>=0?line.slice(i+1).replace(/^\s*\?+\s*/,"").trim():""};
 }).filter(x=>x.r);
}
function init(scope){
 if(state[scope])return;
 state[scope]={tickets:[],schedule:[],faq:[],products:[]};
 const ids=scope==="create"?["eventoIngressos","eventoProgramacao","eventoFaq"]:["editEventoIngressos","editEventoProgramacao","editEventoFaq"];
 const old=ids.map(id=>document.getElementById(id)?.value||"");
 state[scope].tickets=legacyTickets(old[0]);
 state[scope].schedule=legacySchedule(old[1]);
 state[scope].faq=legacyFaq(old[2]);
 ["tickets","schedule","faq","products"].forEach(kind=>mount(scope,kind));
}
function set(scope,data={}){
 init(scope);
 state[scope].tickets=normalize("tickets",data.ingressos||[]);
 state[scope].schedule=normalize("schedule",data.programacao||[]);
 state[scope].faq=normalize("faq",data.faq||[]);
 state[scope].products=normalize("products",data.produtos||[]);
 ["tickets","schedule","faq","products"].forEach(kind=>mount(scope,kind));
}
function add(scope,kind){
 init(scope);
 const blank={tickets:{nome:"",preco:0,vagas:null,tipo:"acesso",descricao:""},schedule:{dia:"",hora:"",titulo:""},faq:{p:"",r:""},products:{nome:"",preco:0,estoque:null,descricao:"",sabores:""}}[kind];
 state[scope][kind].push({...blank,id:uid(),_id:uid()});mount(scope,kind);if(kind==="products")mount(scope,"tickets");
}
function get(scope){
 init(scope);
 const s=state[scope];
 const tickets=s.tickets.map(({_id,...x})=>({...x,id:x.id||uid(),itensInclusos:Array.isArray(x.itensInclusos)?x.itensInclusos.map(y=>({produtoId:y.produtoId,quantidade:Math.max(1,Number(y.quantidade)||1)})):[],nome:String(x.nome||"").trim(),preco:x.tipo==="produto"?s.products.reduce((sum,p)=>{const inc=(x.itensInclusos||[]).find(y=>String(y.produtoId)===String(p.id));return sum+(inc?(num(p.preco))*Math.max(1,Number(inc.quantidade)||1):0);},0):(Number(String(x.preco??0).replace(",","."))||0),vagas:x.vagas===""||x.vagas==null?null:Math.max(0,Number(x.vagas)||0),tipo:["acesso","produto","combo"].includes(String(x.tipo).toLowerCase())?String(x.tipo).toLowerCase():"acesso"})).filter(x=>x.nome);
 const schedule=s.schedule.map(({_id,...x})=>({dia:String(x.dia||"").trim(),hora:String(x.hora||"").trim(),titulo:String(x.titulo||"").trim()})).filter(x=>x.titulo);
 const faq=s.faq.map(({_id,...x})=>({p:String(x.p||"").trim(),r:String(x.r||"").trim()})).filter(x=>x.p&&x.r);
 const products=s.products.map(({_id,...x})=>{
   const saboresDetalhados = parseSaboresEntrada(x.sabores).slice(0,20);
   const saboresNomes = saboresDetalhados.map(sb => sb.nome);
   return {
     ...x,
     id:x.id||uid(),
     nome:String(x.nome||"").trim(),
     preco:Number(String(x.preco??0).replace(",","."))||0,
     estoque:x.estoque===""||x.estoque==null?null:Math.max(0,Number(x.estoque)||0),
     descricao:String(x.descricao||"").trim(),
     imagem:String(x.imagem||"").trim(),
     sabores:saboresNomes,
     saboresEstoque:saboresDetalhados
   };
 }).filter(x=>x.nome);
 return {ingressos:tickets,programacao:schedule,faq,produtos:products};
}
function clear(scope){set(scope,{});}
document.addEventListener("click",e=>{
 const b=e.target.closest("[data-evb-add]");if(!b)return;
 add(b.dataset.scope,b.dataset.evbAdd);
});
export const EventoCampos={init,set,get,clear};
