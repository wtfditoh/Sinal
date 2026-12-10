const $=id=>document.getElementById(id);
const qs=new URLSearchParams(location.search),eventoId=qs.get("e"),token=qs.get("t");
let dados=null,qrImage=null,logoImage=null;
async function post(fn,body){const r=await fetch(`/.netlify/functions/${fn}`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.erro||"Não foi possível carregar o ingresso.");return j;}
function dataBR(v){if(!v)return "";return new Date(v).toLocaleDateString("pt-BR",{dateStyle:"long"});}
async function carregar(){
 try{
  if(!eventoId||!token)throw new Error("Link incompleto. Abra o link individual disponibilizado após a inscrição.");
  dados=await post("dados-ingresso",{eventoId,token});
  if(dados.aguardandoConfirmacao){$("loading").hidden=true;$("error").hidden=false;$("error").innerHTML=`<strong>Pagamento aguardando confirmação</strong><p>Sua inscrição foi registrada. Assim que a equipe confirmar o pagamento, volte a esta página para gerar e baixar seu ingresso.</p><button type="button" id="recarregarIngresso">Já confirmaram meu pagamento · Atualizar</button>`;$("recarregarIngresso").addEventListener("click",()=>location.reload());return;}
  $("eventName").textContent=dados.evento;$("personName").textContent=dados.participante;$("ticketType").textContent=`${dados.ingresso} · ${Number(dados.valor).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}`;$("eventDate").textContent=[dataBR(dados.data),dados.horario].filter(Boolean).join(" · ");
  $("qr").crossOrigin="anonymous";
  $("qr").src=`https://api.qrserver.com/v1/create-qr-code/?size=560x560&ecc=H&margin=8&data=${encodeURIComponent(dados.qr)}`;
  $("ticketStatus").textContent=dados.usado?"INGRESSO JÁ UTILIZADO":"INGRESSO VÁLIDO";if(dados.usado)$("ticketStatus").classList.add("used");
  $("ticket").hidden=false;$("loading").hidden=true;$("download").hidden=false;$("foot").hidden=false;
  qrImage=await carregarImagem($("qr").src).catch(()=>null);logoImage=await carregarImagem("icon-512.png").catch(()=>null);
 }catch(e){$("loading").hidden=true;$("error").hidden=false;$("error").textContent=e.message||"Não foi possível abrir o ingresso.";}
}
function carregarImagem(src){return new Promise((resolve,reject)=>{const im=new Image();im.crossOrigin="anonymous";im.onload=()=>resolve(im);im.onerror=reject;im.src=src;});}
function arredondado(ctx,x,y,w,h,r){ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();}
$("download").addEventListener("click",()=>{
 try{
  if(!qrImage)throw new Error("QR Code não carregou para montar a imagem.");
  const c=$("ticketCanvas"),ctx=c.getContext("2d");ctx.fillStyle="#f4f2fb";ctx.fillRect(0,0,c.width,c.height);
  ctx.fillStyle="#fff";arredondado(ctx,50,40,980,1270,48);
  const g=ctx.createLinearGradient(50,40,1030,350);g.addColorStop(0,"#5b3df5");g.addColorStop(1,"#8a6cff");ctx.fillStyle=g;ctx.beginPath();ctx.roundRect(50,40,980,340,[48,48,0,0]);ctx.fill();
  if(logoImage)ctx.drawImage(logoImage,465,78,150,150);
  ctx.fillStyle="#fff";ctx.textAlign="center";ctx.font="bold 26px Arial";ctx.fillText("SINAL · INGRESSO OFICIAL",540,275);
  ctx.font="bold 48px Arial";ctx.fillText(dados.evento.slice(0,32),540,340);
  ctx.fillStyle="#716d89";ctx.font="28px Arial";ctx.fillText("APRESENTE ESTE QR CODE NA ENTRADA",540,455);
  if(qrImage){ctx.drawImage(qrImage,300,490,480,480);ctx.fillStyle="#fff";ctx.beginPath();ctx.arc(540,730,62,0,Math.PI*2);ctx.fill();if(logoImage)ctx.drawImage(logoImage,495,685,90,90);}
  ctx.fillStyle="#17142d";ctx.font="bold 48px Arial";ctx.fillText(dados.participante.slice(0,34),540,1060);
  ctx.fillStyle="#716d89";ctx.font="28px Arial";ctx.fillText(`${dados.ingresso} · ${Number(dados.valor).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}`,540,1110);
  ctx.font="24px Arial";ctx.fillText([dataBR(dados.data),dados.horario].filter(Boolean).join(" · "),540,1165);
  ctx.fillStyle="#5b3df5";ctx.font="bold 22px Arial";ctx.fillText("CÓDIGO INDIVIDUAL · SINAL",540,1235);
  c.toBlob(blob=>{if(!blob)throw new Error("Não foi possível gerar a imagem.");const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=`ingresso-${eventoId}.png`;a.click();URL.revokeObjectURL(a.href);},"image/png");
 }catch(e){alert("Não foi possível montar a imagem neste navegador. Você ainda pode apresentar o QR Code exibido na tela.");console.error(e);}
});
carregar();
