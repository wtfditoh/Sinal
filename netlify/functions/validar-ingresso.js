const crypto=require("crypto");
const{init,corsHeaders,HttpErro,tratarErro}=require("./_shared");
const sha256=v=>crypto.createHash("sha256").update(String(v)).digest("hex");
exports.handler=async event=>{
 const headers=corsHeaders();
 if(event.httpMethod==="OPTIONS")return{statusCode:200,headers,body:""};
 if(event.httpMethod!=="POST")return{statusCode:405,headers,body:JSON.stringify({erro:"Método não permitido"})};
 try{
  const{eventoId,chaveLeitor,codigo,action="confirmar",modo="entrada"}=JSON.parse(event.body||"{}");
  if(!eventoId||!chaveLeitor)throw new HttpErro(400,"Leitura incompleta");
  if(action==="tema"){
   const{db}=init(),evRef=db.collection("eventos").doc(String(eventoId)),es=await evRef.get();
   if(!es.exists)throw new HttpErro(404,"Evento não encontrado");
   const ev=es.data();
   if(!ev.controleEntrada||!ev.chaveLeitorHash||ev.chaveLeitorHash!==sha256(chaveLeitor))throw new HttpErro(403,"Link do leitor inválido ou revogado");
   return{statusCode:200,headers,body:JSON.stringify({ok:true,nome:ev.nome||"Evento",banner:ev.banner||null,corCapa:ev.corCapa||null})};
  }
  if(!codigo)throw new HttpErro(400,"Leitura incompleta");
  if(!["consultar","confirmar"].includes(action))throw new HttpErro(400,"Operação inválida");
  if(!["entrada","camisa","produtos"].includes(modo))throw new HttpErro(400,"Tipo de operação inválido");
  let ticket=null,ticketId="";
  try{ticket=typeof codigo==="string"?JSON.parse(codigo):codigo;}catch{ticket=null;}
  if(ticket){if(String(ticket.e)!==String(eventoId)||!ticket.q)throw new HttpErro(400,"Ingresso de outro evento ou código inválido");ticketId=String(ticket.q);}
  else{ticketId=String(codigo).trim();if(!/^[a-f0-9]{24,80}$/i.test(ticketId))throw new HttpErro(400,"Código alternativo inválido");}
  const{db}=init(),evRef=db.collection("eventos").doc(String(eventoId));
  const candidatos=await evRef.collection("inscricoes").where("ticketId","==",ticketId).limit(1).get();
  if(candidatos.empty)throw new HttpErro(404,"Ingresso não encontrado");
  const inRef=candidatos.docs[0].ref;
  const dados=await db.runTransaction(async tx=>{
   const[es,is]=await Promise.all([tx.get(evRef),tx.get(inRef)]);
   if(!es.exists||!is.exists)throw new HttpErro(404,"Ingresso não encontrado");
   const ev=es.data(),p=is.data();
   if(!ev.controleEntrada||!ev.chaveLeitorHash||ev.chaveLeitorHash!==sha256(chaveLeitor))throw new HttpErro(403,"Link do leitor inválido ou revogado");
   if(!p.ticketId||p.ticketId!==ticketId)throw new HttpErro(403,"Código de ingresso inválido");
   const status=String(p.status||"").toLowerCase();
   if(!["confirmado","pago"].includes(status))throw new HttpErro(409,"Pagamento ainda não confirmado");
   const base={nome:p.nome||"Participante",ingresso:p.ingresso||"Inscrição",statusPagamento:status==="pago"?"Pago":"Confirmado",valor:Number(p.valor||0),tamanhoCamisa:p.tamanhoCamisa||p.camisaTamanho||null,inscricaoConferida:!!p.inscricaoConferidaEm,entradaUtilizada:!!p.entradaUtilizadaEm,camisaRetirada:!!p.camisaRetiradaEm,produtos:Array.isArray(p.itensEntregas)?p.itensEntregas:[]};
   if(action==="consultar")return base;
   const agora=new Date();
   if(modo==="entrada"){
    if(p.permiteEntrada===false)throw new HttpErro(409,"Este QR Code é somente para retirada de produtos. Ele não libera a entrada do evento.");
    if(p.entradaUtilizadaEm)throw new HttpErro(409,`Entrada já liberada para ${p.nome||"participante"}`);
    tx.update(inRef,{entradaUtilizadaEm:agora,entradaValidadaPor:"leitor-evento"});
    return{nome:base.nome,detalhe:"Entrada registrada. A retirada de camisa permanece independente."};
   }
   if(modo==="camisa"){
    if(!base.tamanhoCamisa)throw new HttpErro(409,"Esta inscrição não possui tamanho de camisa registrado.");
    if(p.camisaRetiradaEm)throw new HttpErro(409,`Camisa já retirada por ${p.nome||"participante"}`);
    const itensAtualizados=base.produtos.map(x=>/camis(a|eta)/i.test(String(x.nome||""))?{...x,retirado:Number(x.quantidade||0),retiradoEm:agora}:x);
    tx.update(inRef,{camisaRetiradaEm:agora,camisaRetiradaPor:"leitor-evento",...(itensAtualizados.some((x,i)=>x!==base.produtos[i])?{itensEntregas:itensAtualizados}:{})});
    return{nome:base.nome,detalhe:`Retirada da camisa tamanho ${base.tamanhoCamisa} registrada.`};
   }
   if(!base.produtos.length)throw new HttpErro(409,"Este ingresso não possui produtos vinculados para retirada.");
   if(base.produtos.every(x=>Number(x.retirado||0)>=Number(x.quantidade||0)))throw new HttpErro(409,"Todos os produtos deste pedido já foram retirados.");
   const produtosAtualizados=base.produtos.map(x=>({...x,retirado:Number(x.quantidade||0),retiradoEm:agora}));
   tx.update(inRef,{itensEntregas:produtosAtualizados,produtosRetiradosEm:agora,produtosRetiradosPor:"leitor-evento"});
   return{nome:base.nome,detalhe:"Retirada dos produtos registrada."};
  });
  return{statusCode:200,headers,body:JSON.stringify({ok:true,...dados})};
 }catch(e){if(e instanceof HttpErro)return{statusCode:e.status,headers,body:JSON.stringify({erro:e.message,codigo:e.status})};return tratarErro(e);}
};
