const crypto=require("crypto");
const {init,corsHeaders,HttpErro,tratarErro}=require("./_shared");
const sha256=v=>crypto.createHash("sha256").update(String(v)).digest("hex");
exports.handler=async event=>{
 const headers=corsHeaders();
 if(event.httpMethod==="OPTIONS")return{statusCode:200,headers,body:""};
 if(event.httpMethod!=="POST")return{statusCode:405,headers,body:JSON.stringify({erro:"Método não permitido"})};
 try{
  const{eventoId,token}=JSON.parse(event.body||"{}");
  if(!eventoId||!token)throw new HttpErro(400,"Dados do ingresso incompletos");
  const{db}=init(),base=db.collection("eventos").doc(String(eventoId));
  const[es,registros]=await Promise.all([base.get(),base.collection("inscricoes").where("ticketTokenHash","==",sha256(token)).limit(1).get()]);
  if(!es.exists||registros.empty)throw new HttpErro(404,"Ingresso não encontrado");
  const ev=es.data(),p=registros.docs[0].data();
  if(!p.ticketTokenHash||p.ticketTokenHash!==sha256(token)||!p.ticketId)throw new HttpErro(403,"Link do ingresso inválido ou expirado");
  const confirmado=["confirmado","pago"].includes(String(p.status||"").toLowerCase());
  if(!confirmado)return{statusCode:200,headers,body:JSON.stringify({ok:true,aguardandoConfirmacao:true,evento:ev.nome||"Evento",participante:p.nome||"Participante"})};
  const produtos=Array.isArray(p.itensEntregas)?p.itensEntregas:[];
  const somenteProdutos=p.permiteEntrada===false;
  const produtosRetirados=produtos.length>0&&produtos.every(x=>Number(x.retirado||0)>=Number(x.quantidade||0));
  return{statusCode:200,headers,body:JSON.stringify({ok:true,evento:ev.nome||"Evento",banner:ev.banner||null,participante:p.nome||"Participante",codigo:p.ticketId,ingresso:p.ingresso||"Inscrição",valor:Number(p.valor||0),data:ev.data?.toDate?ev.data.toDate().toISOString():null,horario:ev.horario||"",somenteProdutos,produtos,usado:somenteProdutos?produtosRetirados:!!p.entradaUtilizadaEm,qr:JSON.stringify({e:String(eventoId),q:String(p.ticketId || "")})})};
 }catch(e){if(e instanceof HttpErro)return{statusCode:e.status,headers,body:JSON.stringify({erro:e.message})};return tratarErro(e);}
};
