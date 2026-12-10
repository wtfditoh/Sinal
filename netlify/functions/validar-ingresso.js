const crypto=require("crypto");
const{init,corsHeaders,HttpErro,tratarErro}=require("./_shared");
const sha256=v=>crypto.createHash("sha256").update(String(v)).digest("hex");
exports.handler=async event=>{
 const headers=corsHeaders();
 if(event.httpMethod==="OPTIONS")return{statusCode:200,headers,body:""};
 if(event.httpMethod!=="POST")return{statusCode:405,headers,body:JSON.stringify({erro:"Método não permitido"})};
 try{
  const{eventoId,chaveLeitor,codigo}=JSON.parse(event.body||"{}");
  if(!eventoId||!chaveLeitor||!codigo)throw new HttpErro(400,"Leitura incompleta");
  let ticket=null, ticketId="";
  try{ticket=typeof codigo==="string"?JSON.parse(codigo):codigo;}catch{ticket=null;}
  if(ticket){if(String(ticket.e)!==String(eventoId)||!ticket.q)throw new HttpErro(400,"Ingresso de outro evento ou código inválido");ticketId=String(ticket.q);}
  else {ticketId=String(codigo).trim();if(!/^[a-f0-9]{24,80}$/i.test(ticketId))throw new HttpErro(400,"Código alternativo inválido");}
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
   if(!["confirmado","pago"].includes(String(p.status||"").toLowerCase()))throw new HttpErro(409,"Pagamento não confirmado");
   if(p.entradaUtilizadaEm)throw new HttpErro(409,`Ingresso já utilizado por ${p.nome||"participante"}`);
   tx.update(inRef,{entradaUtilizadaEm:new Date(),entradaValidadaPor:"leitor-evento"});
   return{nome:p.nome||"Participante",ingresso:p.ingresso||"Inscrição",evento:ev.nome||"Evento"};
  });
  return{statusCode:200,headers,body:JSON.stringify({ok:true,...dados,mensagem:"Entrada liberada"})};
 }catch(e){if(e instanceof HttpErro)return{statusCode:e.status,headers,body:JSON.stringify({erro:e.message,codigo:e.status})};return tratarErro(e);}
};
