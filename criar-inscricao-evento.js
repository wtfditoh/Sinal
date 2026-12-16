const crypto=require("crypto");
const {init,corsHeaders,HttpErro,tratarErro}=require("./_shared");
const sha256=v=>crypto.createHash("sha256").update(String(v)).digest("hex");
const clean=v=>String(v||"").trim();

function extrairSaboresDetalhados(prod){
 if(Array.isArray(prod.saboresEstoque)&&prod.saboresEstoque.length){
  return prod.saboresEstoque.map(item=>{
   const nome=clean(item?.nome??item?.sabor);
   const raw=item?.estoque??item?.quantidade??item?.disponivel;
   const estoque=raw===""||raw==null||!Number.isFinite(Number(raw))?null:Math.max(0,Math.floor(Number(raw)));
   return{nome,estoque};
  }).filter(x=>x.nome);
 }
 if(Array.isArray(prod.sabores)&&prod.sabores.length){
  return prod.sabores.map(raw=>{
   const txt=clean(raw);
   const m=txt.match(/^(.+?)\s*[:|]\s*(\d+)\s*$/);
   if(m)return{nome:m[1].trim(),estoque:Math.max(0,parseInt(m[2],10))};
   return{nome:txt,estoque:null};
  }).filter(x=>x.nome);
 }
 return[];
}

exports.handler=async event=>{
 const headers=corsHeaders();
 if(event.httpMethod==="OPTIONS")return{statusCode:200,headers,body:""};
 if(event.httpMethod!=="POST")return{statusCode:405,headers,body:JSON.stringify({erro:"Método não permitido"})};
 try{
  const body=JSON.parse(event.body||"{}"),eventoId=clean(body.eventoId),attendees=Array.isArray(body.participantes)?body.participantes:[];
  const extras=Array.isArray(body.produtos)?body.produtos:[];
  if(!eventoId||eventoId.includes("/")||!attendees.length||attendees.length>10)throw new HttpErro(400,"Dados da inscrição inválidos.");
  const {db}=init(),evRef=db.collection("eventos").doc(eventoId),countRef=evRef.collection("contagem").doc("total");
  const ids=attendees.map((p,i)=>{
   const tel=clean(p.telefone).replace(/\D/g,"");
   if(tel.length<10||tel.length>13||clean(p.nome).length<2||clean(p.nome).length>80||clean(p.email).length>120||clean(p.obs).length>120)throw new HttpErro(400,`Confira os dados do participante ${i+1}.`);
   return tel;
  });
  const pedido=crypto.randomBytes(9).toString("hex");
  const uniqueIds=ids.map((id,i)=>ids.indexOf(id)===i?id:`${id}-${pedido}-${i}`);
  const refs=uniqueIds.map(id=>evRef.collection("inscricoes").doc(id));
  const resultado=await db.runTransaction(async tx=>{
   const [evSnap,countSnap,...insSnaps]=await Promise.all([tx.get(evRef),tx.get(countRef),...refs.map(r=>tx.get(r))]);
   if(!evSnap.exists)throw new HttpErro(404,"Evento não encontrado.");
   const ev=evSnap.data();
   if(ev.inscricoesAbertas===false)throw new HttpErro(409,ev.modo==="cantina"?"Os pedidos desta cantina estão encerrados.":"As inscrições deste evento estão encerradas.");
   if(insSnaps.some(s=>s.exists))throw new HttpErro(409,"Um dos WhatsApps informados já possui inscrição neste evento.");
   const tickets=Array.isArray(ev.ingressos)&&ev.ingressos.length?ev.ingressos:[{id:"legacy-ticket-0",nome:"Inscrição",preco:0}];
   const products=Array.isArray(ev.produtos)?ev.produtos.map(p=>({...p})):[],pById=new Map(products.map(p=>[String(p.id),p]));
   const exigeLeitor=extras.length>0||attendees.some(a=>{const t=String(a.ingressoId)==="pedido-produtos"?{tipo:"produto"}:tickets.find((x,j)=>String(x.id||`legacy-ticket-${j}`)===String(a.ingressoId))||tickets[Number(a.ingressoIndex)||0];return t?.tipo==="produto"||(t?.tipo==="combo"&&Array.isArray(t.itensInclusos)&&t.itensInclusos.length>0);});
   if(exigeLeitor&&!ev.controleEntrada&&ev.modo!=="cantina")throw new HttpErro(409,"Ative o controle por QR Code no evento para vender produtos com retirada controlada.");
   const stockUse=new Map(),flavorUse=new Map(),attendeeLines=[],ticketCounts=new Map();
   let total=0;
   for(let i=0;i<attendees.length;i++){
    const a=attendees[i],ticket=(String(a.ingressoId)==="pedido-produtos"?{id:"pedido-produtos",nome:"Somente produtos",preco:0,tipo:"produto"}:null)||tickets.find((t,j)=>String(t.id||`legacy-ticket-${j}`)===String(a.ingressoId))||tickets[Number(a.ingressoIndex)||0];
    if(!ticket)throw new HttpErro(400,"Uma opção de inscrição não existe mais. Atualize a página.");
    const quantidadeOpcao=ticket.tipo==="produto"?Math.max(1,Math.min(10,Number(a.quantidadeOpcao)||1)):1;
    const price=Math.max(0,Number(ticket.preco)||0)*quantidadeOpcao;total+=price;
    const ticketKey=String(ticket.id||`legacy-ticket-${Number(a.ingressoIndex)||0}`);
    if(ticket.tipo!=="produto")ticketCounts.set(ticketKey,(ticketCounts.get(ticketKey)||0)+1);
    const lines=[];
    const inclusos=Array.isArray(ticket.itensInclusos)?ticket.itensInclusos:[];
    if(ticket.tipo==="produto"&&inclusos.length===0)throw new HttpErro(400,"Esta opção de produto precisa ter ao menos um item vinculado.");
    if(ticket.tipo==="produto"&&ticket.vagas!=null&&quantidadeOpcao>Number(ticket.vagas))throw new HttpErro(409,"A quantidade solicitada ultrapassa o limite desta opção.");
    if(ticket.tipo==="combo"&&inclusos.length===0)throw new HttpErro(400,"Este combo está sem produtos vinculados. Atualize o evento ou escolha outra opção.");
    const incluiCamisa=inclusos.some(inc=>/camis(a|eta)/i.test(clean(pById.get(String(inc.produtoId))?.nome)));
    const legadoCamisa=!!ev.camisa&&ticket.tipo!=="produto"&&!products.some(p=>/camis(a|eta)/i.test(clean(p.nome)));
    if((incluiCamisa||legadoCamisa)&&Array.isArray(ev.tamanhosCamisa)&&ev.tamanhosCamisa.length&&!ev.tamanhosCamisa.includes(clean(a.tamanhoCamisa)))throw new HttpErro(400,"Selecione um tamanho de camisa disponível.");
    for(const inc of inclusos){
     const prod=pById.get(String(inc.produtoId));const q=Math.max(1,Math.min(99,Number(inc.quantidade)||1))*(ticket.tipo==="produto"?quantidadeOpcao:1);
     if(!prod)throw new HttpErro(409,`O produto incluído em ${ticket.nome||"um combo"} não está mais disponível.`);
     const variacao=ticket.tipo==="produto"?clean(a.variacao):"";
     const saboresDet=extrairSaboresDetalhados(prod);
     const nomesValidos=saboresDet.map(s=>s.nome);
     if(nomesValidos.length&&!variacao)throw new HttpErro(400,`Escolha um sabor/opção para ${clean(prod.nome)}.`);
     if(variacao&&nomesValidos.length&&!nomesValidos.includes(variacao))throw new HttpErro(400,`Escolha um sabor válido para ${clean(prod.nome)}.`);
     if(variacao&&saboresDet.length){
      const fKey=`${String(prod.id)}::${variacao}`;
      flavorUse.set(fKey,(flavorUse.get(fKey)||0)+q);
     }
     lines.push({produtoId:String(prod.id),nome:clean(prod.nome),...(variacao?{variacao}:{}),quantidade:q,retirado:0});
     stockUse.set(String(prod.id),(stockUse.get(String(prod.id))||0)+q);
    }
    attendeeLines.push(lines);
   }
   const extraLines=[];
   let extraTotal=0;
   for(const x of extras){
    const prod=pById.get(String(x.id)),q=Math.max(0,Math.min(50,Number(x.quantidade)||0));
    if(!q)continue;
    if(!prod)throw new HttpErro(409,"Um produto do pedido não está mais disponível. Atualize a página.");
    const lineTotal=Math.max(0,Number(prod.preco)||0)*q;
    total+=lineTotal;extraTotal+=lineTotal;
    extraLines.push({produtoId:String(prod.id),nome:clean(prod.nome),quantidade:q,retirado:0});
    stockUse.set(String(prod.id),(stockUse.get(String(prod.id))||0)+q);
   }
   for(const [fKey,q] of flavorUse){
    const sep=fKey.indexOf("::");
    const prodId=fKey.slice(0,sep),saborNome=fKey.slice(sep+2);
    const prod=pById.get(prodId);
    if(!prod)continue;
    const saboresDet=extrairSaboresDetalhados(prod);
    const alvo=saboresDet.find(s=>s.nome===saborNome);
    if(alvo&&alvo.estoque!==null){
     if(!Number.isFinite(alvo.estoque)||alvo.estoque<q)throw new HttpErro(409,`Estoque insuficiente para ${prod.nome} (${saborNome}). Atualize a página e tente novamente.`);
     alvo.estoque=alvo.estoque-q;
     prod.saboresEstoque=saboresDet;
     prod.sabores=saboresDet.map(s=>s.nome);
    }
   }
   for(const [id,q] of stockUse){
    const prod=pById.get(id),stock=prod.estoque==null?null:Number(prod.estoque);
    if(stock!==null&&(!Number.isFinite(stock)||stock<q))throw new HttpErro(409,`Estoque insuficiente para ${prod.nome||"um produto"}. Atualize a página e tente novamente.`);
    if(stock!==null)prod.estoque=stock-q;
   }
   const participantesAcesso=[...ticketCounts.values()].reduce((sum,n)=>sum+n,0);
   const ingressosVendidos={...(ev.ingressosVendidos||{})};
   for(const [id,q] of ticketCounts){
    const ticket=tickets.find((t,j)=>String(t.id||`legacy-ticket-${j}`)===id)||{};
    let atual=Number(ingressosVendidos[id])||0;
    if(!Object.prototype.hasOwnProperty.call(ingressosVendidos,id)){
     const antigos=await tx.get(evRef.collection("inscricoes").where("ingresso","==",clean(ticket.nome)));
     atual=antigos.docs.filter(d=>d.data().permiteEntrada!==false).length;
    }
    const novo=atual+q;
    if(ticket.vagas!=null&&novo>Number(ticket.vagas))throw new HttpErro(409,`As vagas da opção ${ticket.nome||"selecionada"} acabaram.`);
    ingressosVendidos[id]=novo;
   }
   if(body.valorTotal!=null&&Math.abs(Number(body.valorTotal)-total)>0.01)throw new HttpErro(409,"O preço ou os itens do evento foram atualizados. Recarregue a página.");
   const nAtual=countSnap.exists?Number(countSnap.data().n||0):0;
   if(ev.vagas!=null&&nAtual+participantesAcesso>Number(ev.vagas))throw new HttpErro(409,"As vagas acabaram. Atualize a página.");
   for(let i=0;i<attendees.length;i++){
    const a=attendees[i],ticket=(String(a.ingressoId)==="pedido-produtos"?{id:"pedido-produtos",nome:"Somente produtos",preco:0,tipo:"produto"}:null)||tickets.find((t,j)=>String(t.id||`legacy-ticket-${j}`)===String(a.ingressoId))||tickets[Number(a.ingressoIndex)||0];
    const lines=attendeeLines[i].map(x=>({...x}));
    if(i===0)for(const extra of extraLines){const existente=lines.find(x=>x.produtoId===extra.produtoId);if(existente)existente.quantidade+=extra.quantidade;else lines.push({...extra});}
    const data={
     nome:clean(a.nome),telefone:clean(a.telefone),telefoneNormalizado:clean(a.telefone).replace(/\D/g,"").replace(/^55(?=\d{10,11})/,""),
     acompanhantes:0,obs:clean(a.obs)||null,email:clean(a.email)||null,tamanhoCamisa:clean(a.tamanhoCamisa)||null,
     ingresso:clean(ticket.nome)||"Inscrição",ingressoId:String(ticket.id||`legacy-ticket-${Number(a.ingressoIndex)||0}`),permiteEntrada:ticket.tipo!=="produto",
     valor:Math.max(0,Number(ticket.preco)||0)*(ticket.tipo==="produto"?Math.max(1,Math.min(10,Number(a.quantidadeOpcao)||1)):1)+(i===0?extraTotal:0),status:total>0?"aguardando pagamento":"confirmado",
     pedido,itensEntregas:lines,criadoEm:new Date()
    };
    if(ev.controleEntrada){
     if(!/^[a-f0-9]{24,80}$/i.test(String(a.ticketId||""))||!/^[a-f0-9]{64}$/i.test(String(a.ticketTokenHash||""))||!/^[a-f0-9]{64}$/i.test(String(a.recoveryCodeHash||"")))throw new HttpErro(400,"Não foi possível gerar o ingresso individual. Atualize a página.");
     data.ticketId=String(a.ticketId);data.ticketTokenHash=String(a.ticketTokenHash);data.recoveryCodeHash=String(a.recoveryCodeHash);
    }
    tx.create(refs[i],data);
   }
   if(stockUse.size||flavorUse.size||ticketCounts.size)tx.update(evRef,{...(stockUse.size||flavorUse.size?{produtos:products}:{}),...(ticketCounts.size?{ingressosVendidos}:{})});
   if(participantesAcesso>0)tx.set(countRef,{n:nAtual+participantesAcesso});
   return{total,participantes:participantesAcesso};
  });
  return{statusCode:200,headers,body:JSON.stringify({ok:true,pedido,total:resultado.total,participantes:resultado.participantes})};
 }catch(e){
  if(e instanceof HttpErro)return{statusCode:e.status,headers,body:JSON.stringify({erro:e.message})};
  return tratarErro(e);
 }
};
