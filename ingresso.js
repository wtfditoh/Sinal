const $=id=>document.getElementById(id);
const qs=new URLSearchParams(location.search);let eventoId=qs.get("e"),token=qs.get("t");const codigoCurto=qs.get("c")||location.pathname.match(/^\/i\/([A-Za-z0-9_-]{10,14})\/?$/)?.[1]||null;
let dados=null,qrImage=null,posterImage=null,coverAccent="#7957ed";
async function post(fn,body){const r=await fetch(`/.netlify/functions/${fn}`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.erro||"Não foi possível carregar o ingresso.");return j;}
function escText(v){const d=document.createElement("div");d.textContent=String(v??"");return d.innerHTML;}
function dataBR(v){if(!v)return "";return new Date(v).toLocaleDateString("pt-BR",{dateStyle:"long"});}
function aplicarCorDaCapa(im){try{const c=document.createElement("canvas"),ctx=c.getContext("2d",{willReadFrequently:true});c.width=24;c.height=24;ctx.drawImage(im,0,0,24,24);const px=ctx.getImageData(0,0,24,24).data;let r=0,g=0,b=0,n=0;for(let i=0;i<px.length;i+=16){const a=px[i+3];if(a<100)continue;const rr=px[i],gg=px[i+1],bb=px[i+2];if(Math.max(rr,gg,bb)-Math.min(rr,gg,bb)<18&&rr+gg+bb>690)continue;r+=rr;g+=gg;b+=bb;n++;}if(!n)return; r=Math.round(r/n);g=Math.round(g/n);b=Math.round(b/n);coverAccent=`rgb(${r}, ${g}, ${b})`;const soft=`rgb(${Math.round(r*.27)}, ${Math.round(g*.27)}, ${Math.round(b*.27)})`;document.documentElement.style.setProperty("--cover-accent",coverAccent);document.documentElement.style.setProperty("--cover-accent-soft",soft);document.querySelector('meta[name="theme-color"]').content=soft;}catch(e){/* A capa pode bloquear leitura por CORS; mantém a cor padrão. */}}
async function carregar(){
 try{
  if(codigoCurto){
   const link=await post("resolver-ingresso",{codigo:codigoCurto});
   eventoId=link.eventoId;token=link.token;
  }
  if(!eventoId||!token)throw new Error("Link incompleto. Abra o link individual disponibilizado após a inscrição.");
  dados=await post("dados-ingresso",{eventoId,token});
  if(dados.aguardandoConfirmacao){$("loading").hidden=true;$("error").hidden=false;$("error").innerHTML=`<strong>Pagamento aguardando confirmação</strong><p>Sua inscrição foi registrada. Assim que a equipe confirmar o pagamento, volte a esta página para gerar e baixar seu ingresso.</p><button type="button" id="recarregarIngresso">Já confirmaram meu pagamento · Atualizar</button>`;$("recarregarIngresso").addEventListener("click",()=>location.reload());return;}
  $("eventName").textContent=dados.evento;$("ticketCode").textContent=dados.codigo||"—";
  if(dados.somenteProdutos){
   $("ticketEyebrow").textContent="COMPROVANTE DE RETIRADA";
   $("ticketHint").textContent="Apresente este QR Code para retirar seus produtos";
   $("foot").textContent="Guarde este comprovante e apresente o QR Code no balcão de retirada. A equipe confirmará a entrega dos itens.";
  }
  const box=$("ticketProducts"),items=Array.isArray(dados.produtos)?dados.produtos:[];
  box.hidden=!items.length;box.innerHTML=items.length?"<b>Itens vinculados a este QR Code</b>"+items.map(x=>`<div><span>${escText(x.nome)} × ${Number(x.quantidade||0)}</span><span>${Number(x.retirado||0)>=Number(x.quantidade||0)?"Retirado":"Pendente"}</span></div>`).join(""):"";
  if(items.length&&!dados.somenteProdutos){$("ticketHint").textContent="Use este QR Code na entrada e para retirar os produtos vinculados";$("foot").textContent="Este QR Code libera sua entrada e também permite à equipe registrar, separadamente, a retirada dos produtos listados.";}
  if(dados.banner){$("eventPoster").src=dados.banner;$("eventPoster").hidden=false;posterImage=await carregarImagem(dados.banner).catch(()=>null);if(posterImage)aplicarCorDaCapa(posterImage);}
  $("personName").textContent=dados.participante;$("ticketType").textContent=`${dados.ingresso} · ${Number(dados.valor).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}`;$("eventDate").textContent=[dataBR(dados.data),dados.horario].filter(Boolean).join(" · ");
  $("qr").crossOrigin="anonymous";$("qr").src=`https://api.qrserver.com/v1/create-qr-code/?size=560x560&ecc=H&margin=8&data=${encodeURIComponent(dados.qr)}`;
  $("ticketStatus").textContent=dados.somenteProdutos?(dados.usado?"PRODUTOS JÁ RETIRADOS":"RETIRADA PENDENTE"):(dados.usado?"INGRESSO JÁ UTILIZADO":"INGRESSO VÁLIDO");if(dados.usado)$("ticketStatus").classList.add("used");
  $("ticket").hidden=false;$("loading").hidden=true;$("download").hidden=false;$("foot").hidden=false;
  qrImage=await carregarImagem($("qr").src).catch(()=>null);
 }catch(e){$("loading").hidden=true;$("error").hidden=false;$("error").textContent=e.message||"Não foi possível abrir o ingresso.";}
}
function carregarImagem(src){return new Promise((resolve,reject)=>{const im=new Image();im.crossOrigin="anonymous";im.onload=()=>resolve(im);im.onerror=reject;im.src=src;});}
function arredondado(ctx,x,y,w,h,r){ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();}
$("copyCode").addEventListener("click",async()=>{const code=dados?.codigo||"";if(!code)return;try{await navigator.clipboard.writeText(code);$("copyCode").textContent="Copiado!";$("copyFeedback").textContent="Código copiado. Cole no leitor se precisar.";}catch(e){$("copyFeedback").textContent=`Selecione e copie o código: ${code}`;}setTimeout(()=>{$("copyCode").textContent="Copiar";},1800);});
$("download").addEventListener("click",()=>{
 try{
  if(!qrImage)throw new Error("QR Code não carregou para montar a imagem.");
  const c=$("ticketCanvas"),ctx=c.getContext("2d");ctx.fillStyle="#100e16";ctx.fillRect(0,0,c.width,c.height);
  ctx.fillStyle="#1b1822";arredondado(ctx,35,35,1010,1530,42);
  // Capa maior no topo, com o cartaz como protagonista.
  ctx.save();ctx.beginPath();ctx.roundRect(35,35,1010,545,[42,42,0,0]);ctx.clip();
  ctx.fillStyle="#29213b";ctx.fillRect(35,35,1010,545);
  if(posterImage){const scale=Math.max(1010/posterImage.width,545/posterImage.height),w=posterImage.width*scale,h=posterImage.height*scale;ctx.drawImage(posterImage,35+(1010-w)/2,35+(545-h)/2,w,h);}
  const shade=ctx.createLinearGradient(0,310,0,580);shade.addColorStop(0,"#08070b00");shade.addColorStop(1,"#08070be8");ctx.fillStyle=shade;ctx.fillRect(35,300,1010,280);ctx.restore();
  ctx.fillStyle="#ffffff";ctx.textAlign="left";ctx.font="bold 20px Arial";ctx.fillText("INGRESSO OFICIAL",82,465);
  ctx.font="bold 48px Arial";const title=dados.evento.length>34?dados.evento.slice(0,32)+"…":dados.evento;ctx.fillText(title,82,525);
  ctx.textAlign="center";ctx.fillStyle="#d8d2e2";ctx.font="bold 23px Arial";ctx.fillText(dados.somenteProdutos?"APRESENTE PARA RETIRAR SEUS PRODUTOS":"APRESENTE ESTE QR CODE NA ENTRADA",540,640);
  ctx.fillStyle="#fff";arredondado(ctx,310,675,460,460,28);ctx.drawImage(qrImage,325,690,430,430);
  ctx.fillStyle="#aaa2b7";ctx.font="bold 18px Arial";ctx.fillText("CÓDIGO ALTERNATIVO",540,1190);
  ctx.fillStyle="#fff";ctx.font="bold 27px monospace";ctx.fillText(dados.codigo||"",540,1230);
  ctx.fillStyle="#fff";ctx.font="bold 38px Arial";ctx.fillText(dados.participante.slice(0,34),540,1320);
  ctx.fillStyle="#bdb6c9";ctx.font="24px Arial";ctx.fillText(`${dados.ingresso} · ${Number(dados.valor).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}`,540,1370);
  ctx.font="22px Arial";ctx.fillText([dataBR(dados.data),dados.horario].filter(Boolean).join(" · "),540,1420);
  ctx.fillStyle=dados.usado?"#ffc2ce":"#a4f0d1";ctx.font="bold 20px Arial";ctx.fillText(dados.somenteProdutos?(dados.usado?"PRODUTOS JÁ RETIRADOS":"RETIRADA PENDENTE"):(dados.usado?"INGRESSO JÁ UTILIZADO":"INGRESSO VÁLIDO"),540,1490);
  c.toBlob(blob=>{if(!blob)throw new Error("Não foi possível gerar a imagem.");const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=`ingresso-${eventoId}.png`;a.click();URL.revokeObjectURL(a.href);},"image/png");
 }catch(e){alert("Não foi possível montar a imagem neste navegador. Você ainda pode apresentar o QR Code exibido na tela.");console.error(e);}
});
carregar();
