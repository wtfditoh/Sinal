const qs=new URLSearchParams(location.search),eventoId=qs.get("e"),chaveLeitor=qs.get("k");
const result=document.getElementById("result"),start=document.getElementById("start"),video=document.getElementById("camera");
let stream=null,detector=null,busy=false,frame=0,lastCode="",semLeitura=0;
const nomeEvento=qs.get("n");if(nomeEvento)document.getElementById("eventTitle").textContent=`Entrada · ${nomeEvento}`;
function mostrar(tipo,texto){result.className=`result ${tipo}`;result.textContent=texto;}
async function validar(codigo){
 if(busy)return;busy=true;mostrar("neutral","Verificando ingresso…");
 try{
  const r=await fetch("/.netlify/functions/validar-ingresso",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({eventoId,chaveLeitor,codigo})});
  const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.erro||"Não foi possível validar este ingresso.");
  mostrar("ok",`✓ ENTRADA LIBERADA\n${d.nome}\n${d.ingresso}\nAfaste a câmera para ler o próximo.`);if(navigator.vibrate)navigator.vibrate([120,60,120]);
 }catch(e){mostrar("bad",`✕ ${e.message}`);if(navigator.vibrate)navigator.vibrate(250);}
 setTimeout(()=>{busy=false;},2200);
}
async function lerQuadros(){
 if(!detector)return;
 if(video.readyState>=2){
  try{
   const encontrados=await detector.detect(video);
   if(encontrados.length){semLeitura=0;const codigo=encontrados[0].rawValue;if(codigo!==lastCode&&!busy){lastCode=codigo;await validar(codigo);}}
   else if(++semLeitura>12)lastCode="";
  }catch(e){console.debug("Leitura QR:",e);}
 }
 frame=requestAnimationFrame(lerQuadros);
}
async function iniciar(){
 if(!eventoId||!chaveLeitor){mostrar("bad","Link incompleto. Solicite um novo link à equipe de mídia.");start.disabled=true;return;}
 if(!("BarcodeDetector" in window)){mostrar("neutral","Este navegador não oferece leitura QR integrada. Use Chrome atualizado ou cole abaixo o conteúdo lido pelo app de câmera.");return;}
 if(!navigator.mediaDevices?.getUserMedia){mostrar("bad","A câmera não está disponível. Abra este link em um navegador com HTTPS.");return;}
 try{
  detector=new BarcodeDetector({formats:["qr_code"]});
  stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});
  video.srcObject=stream;video.hidden=false;await video.play();
  start.textContent="Câmera ativa";start.disabled=true;mostrar("neutral","Câmera ativa. Aponte para o QR Code do ingresso.");
  cancelAnimationFrame(frame);frame=requestAnimationFrame(lerQuadros);
 }catch(e){mostrar("bad",e.message||"Não foi possível acessar a câmera. Confira as permissões do navegador.");}
}
start.addEventListener("click",iniciar);
document.getElementById("manualValidate").addEventListener("click",()=>{const v=document.getElementById("manualCode").value.trim();if(!v){mostrar("bad","Cole o conteúdo do QR Code primeiro.");return;}validar(v);});
if(!eventoId||!chaveLeitor){mostrar("bad","Link incompleto. Solicite um novo link à equipe de mídia.");start.disabled=true;}
window.addEventListener("pagehide",()=>{cancelAnimationFrame(frame);stream?.getTracks().forEach(t=>t.stop());});
