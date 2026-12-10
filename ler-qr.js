const qs=new URLSearchParams(location.search);let eventoId=qs.get("e"),chaveLeitor=qs.get("k"),codigoCurto=qs.get("c");
const result=document.getElementById("result"),start=document.getElementById("start"),video=document.getElementById("camera");
const details=document.getElementById("ticketDetails"),confirmBtn=document.getElementById("confirmAction");
let stream=null,detector=null,busy=false,frame=0,lastCode="",semLeitura=0,pendingTicket=null,currentMode="entrada";
const nomeEvento=qs.get("n");if(nomeEvento)document.getElementById("eventTitle").textContent=`Entrada · ${nomeEvento}`;
function aplicarCorSalva(cor){
 if(!cor||!Number.isFinite(Number(cor.h)))return;
 const h=((Number(cor.h)%360)+360)%360,s=Math.min(85,Math.max(45,Number(cor.s)||62));
 document.documentElement.style.setProperty("--event-accent",`hsl(${h} ${s}% 48%)`);
 document.documentElement.style.setProperty("--event-accent-soft",`hsl(${h} ${s}% 48% / .14)`);
}
function aplicarCorDaCapa(im){try{const c=document.createElement("canvas"),ctx=c.getContext("2d",{willReadFrequently:true});c.width=24;c.height=24;ctx.drawImage(im,0,0,24,24);const px=ctx.getImageData(0,0,24,24).data;let r=0,g=0,b=0,n=0;for(let i=0;i<px.length;i+=16){const a=px[i+3];if(a<100)continue;const rr=px[i],gg=px[i+1],bb=px[i+2];if(Math.max(rr,gg,bb)-Math.min(rr,gg,bb)<18&&rr+gg+bb>690)continue;r+=rr;g+=gg;b+=bb;n++;}if(!n)return;const rr=Math.round(r/n),gg=Math.round(g/n),bb=Math.round(b/n);const max=Math.max(rr,gg,bb),min=Math.min(rr,gg,bb),delta=max-min;let h=0;if(delta){if(max===rr)h=60*(((gg-bb)/delta)%6);else if(max===gg)h=60*((bb-rr)/delta+2);else h=60*((rr-gg)/delta+4);}const s=max?Math.round(delta/max*100):0;aplicarCorSalva({h:(h+360)%360,s:Math.max(45,Math.min(85,s))});}catch(e){/* Imagem pode não liberar leitura dos pixels; ela continua visível normalmente. */}}
function configurarTemaVisual(){
 const root=document.documentElement,preferencia=window.matchMedia("(prefers-color-scheme: light)");
 const aplicar=()=>{
  const claro=preferencia.matches;
  root.dataset.theme=claro?"light":"dark";
  document.querySelector('meta[name="theme-color"]').content=claro?"#F5F6FA":"#090E1A";
 };
 aplicar();
 if(typeof preferencia.addEventListener==="function")preferencia.addEventListener("change",aplicar);
 else if(typeof preferencia.addListener==="function")preferencia.addListener(aplicar);
}
configurarTemaVisual();
async function carregarTemaEvento(){
 const status=document.getElementById("accessStatus"),poster=document.getElementById("eventPoster"),placeholder=document.getElementById("posterPlaceholder");
 start.disabled=true;

 // Carrega o cartaz imediatamente pelo parâmetro b do link.
 // A imagem não deve depender da validação da chave no servidor.
 let bannerUrl=qs.get("b")||null;
 const exibirCartaz=url=>{
  if(!url)return;
  poster.onload=()=>{poster.hidden=false;placeholder.hidden=true;if(!poster.dataset.corSalva)aplicarCorDaCapa(poster);};
  poster.onerror=()=>{poster.hidden=true;placeholder.hidden=false;console.warn("Não foi possível carregar o cartaz do evento:",url);};
  poster.hidden=true;
  poster.src=url;
 };
 if(bannerUrl)exibirCartaz(bannerUrl);
 else {poster.hidden=true;placeholder.hidden=false;}

 try{
  const r=await fetch("/.netlify/functions/validar-ingresso",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({eventoId,chaveLeitor,action:"tema"})});
  const d=await r.json().catch(()=>({}));
  if(!r.ok||!d.ok){const erro=new Error(d.erro||"Não foi possível verificar o acesso do leitor.");erro.status=r.status;throw erro;}
  if(d.nome){document.getElementById("eventTitle").textContent=d.nome;document.title=`Leitor · ${d.nome} · SINAL`;}
  if(d.corCapa){aplicarCorSalva(d.corCapa);poster.dataset.corSalva="1";}
  if(window.__sinalCorCapa){aplicarCorSalva(window.__sinalCorCapa);poster.dataset.corSalva="1";}
  // Usa a capa salva no evento como alternativa caso o link antigo não tenha b=.
  if(!bannerUrl&&d.banner){bannerUrl=d.banner;exibirCartaz(bannerUrl);}
  status.className="access-status active";status.innerHTML="<i></i> Leitor ativo";start.disabled=false;
 }catch(e){
  console.warn("Validação do leitor:",e.message);
  const revoked=e.status===403||e.status===404;
  status.className=`access-status ${revoked?"revoked":"error"}`;
  status.innerHTML=`<i></i> ${revoked?"Acesso revogado":"Acesso indisponível"}`;
  start.disabled=true;document.getElementById("manualValidate").disabled=true;
  document.querySelectorAll("[data-mode]").forEach(b=>b.disabled=true);
  mostrar("bad",revoked?"Este link de leitor foi revogado ou não é mais válido. Solicite o link atualizado à liderança.":"Não foi possível verificar o acesso agora. Confira sua conexão e atualize a página.");
 }
}
async function inicializarLinkLeitor(){
 if(codigoCurto){
  try{
   const r=await fetch("/.netlify/functions/resolver-leitor",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({codigo:codigoCurto})});
   const d=await r.json().catch(()=>({}));
   if(!r.ok||!d.ok)throw new Error(d.erro||"Link curto inválido.");
   eventoId=d.eventoId;chaveLeitor=d.chave;
   if(d.nome)document.getElementById("eventTitle").textContent=`Entrada · ${d.nome}`;
   if(d.banner)qs.set("b",d.banner);
   if(d.corCapa)window.__sinalCorCapa=d.corCapa;
  }catch(e){mostrar("bad",e.message||"Não foi possível abrir este link.");start.disabled=true;return;}
 }
 if(eventoId&&chaveLeitor)carregarTemaEvento();
 else {mostrar("bad","Link incompleto. Solicite um novo link à equipe.");start.disabled=true;}
}
inicializarLinkLeitor();
const modes={
 entrada:{label:"Liberar entrada",note:"A entrada será registrada somente após conferir os dados e confirmar.",button:"Confirmar entrada",title:"Confirmar entrada"},
 camisa:{label:"Retirar camisa",note:"A retirada será registrada separadamente e não libera a entrada do evento.",button:"Confirmar retirada da camisa",title:"Confirmar retirada"},
 produtos:{label:"Retirar produtos",note:"Confira os itens e quantidades. A confirmação registra a retirada de todos os produtos deste QR Code.",button:"Confirmar retirada dos produtos",title:"Confirmar retirada de produtos"}
};
function mostrar(tipo,texto){result.className=`result ${tipo}`;result.textContent=texto;}
function setMode(mode){if(busy||pendingTicket)return;currentMode=mode;document.querySelectorAll("[data-mode]").forEach(b=>{const active=b.dataset.mode===mode;b.classList.toggle("active",active);b.setAttribute("aria-pressed",String(active));});document.getElementById("modeNote").textContent=modes[mode].note;}
document.querySelectorAll("[data-mode]").forEach(b=>b.addEventListener("click",()=>setMode(b.dataset.mode)));
function parseTicket(codigo){try{const t=typeof codigo==="string"?JSON.parse(codigo):codigo;if(t&&typeof t==="object")return t;}catch{}return String(codigo).trim();}
async function api(action,codigo){const r=await fetch("/.netlify/functions/validar-ingresso",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({eventoId,chaveLeitor,codigo,action,modo:currentMode})});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.erro||"Não foi possível processar este ingresso.");return d;}
function showDetails(d,codigo){
 pendingTicket=codigo;details.hidden=false;
 document.getElementById("detailsTitle").textContent=modes[currentMode].title;
 document.getElementById("detailsSubtitle").textContent=modes[currentMode].label+" · confira antes de confirmar";
 document.getElementById("detailName").textContent=d.nome||"Participante";
 document.getElementById("detailType").textContent=d.ingresso||"Inscrição";
 document.getElementById("detailPayment").textContent=d.statusPagamento||"Não informado";
 document.getElementById("detailShirt").textContent=d.tamanhoCamisa||"Não informado";
 document.getElementById("shirtDetail").hidden=currentMode!=="camisa";
 document.getElementById("productDetail").hidden=currentMode!=="produtos";
 document.getElementById("valueDetail").hidden=currentMode!=="entrada";
 document.getElementById("detailValue").textContent=Number(d.valor||0).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
 const products=Array.isArray(d.produtos)?d.produtos:[];
 if(currentMode==="produtos"){
  document.getElementById("detailProducts").innerHTML=products.map(x=>`<div class="reader-product-line"><b>${escHtml(x.nome||"Produto")}</b><span>${Number(x.retirado||0)} / ${Number(x.quantidade||0)} retirado(s)</span></div>`).join("");
 }
 const previous=document.getElementById("previousDetail"),prev=document.getElementById("detailPrevious"),warning=document.getElementById("detailsWarning");
 let already="";
 if(currentMode==="entrada"&&d.entradaUtilizada)already="Entrada já liberada";
 if(currentMode==="camisa"&&d.camisaRetirada)already="Camisa já retirada";
 if(currentMode==="produtos"&&products.length&&products.every(x=>Number(x.retirado||0)>=Number(x.quantidade||0)))already="Todos os produtos já foram retirados";
 previous.hidden=!already;prev.textContent=already;warning.hidden=true;
 let blocked="";
 if(currentMode==="camisa"&&!d.tamanhoCamisa)blocked="Não há tamanho de camisa registrado nesta inscrição. Confira antes de entregar uma camisa.";
 if(currentMode==="produtos"&&!products.length)blocked="Este ingresso não possui produtos vinculados para retirada.";
 if(already)blocked=already+". Não é necessário confirmar novamente.";
 if(blocked){warning.textContent=blocked;warning.hidden=false;confirmBtn.disabled=true;}else confirmBtn.disabled=false;
 confirmBtn.textContent=modes[currentMode].button;details.scrollIntoView({behavior:"smooth",block:"nearest"});
}
function escHtml(value){const d=document.createElement("div");d.textContent=String(value??"");return d.innerHTML;}
async function validar(codigo){if(busy||pendingTicket)return;busy=true;mostrar("neutral","Consultando inscrição…");try{const d=await api("consultar",codigo);if(!d.ok)throw new Error("Ingresso não encontrado.");showDetails(d,codigo);mostrar("neutral","Dados encontrados. Confira as informações e confirme a operação abaixo.");}catch(e){mostrar("bad",`✕ ${e.message}`);busy=false;if(navigator.vibrate)navigator.vibrate(220);return;}busy=false;}
confirmBtn.addEventListener("click",async()=>{if(!pendingTicket||busy)return;busy=true;confirmBtn.disabled=true;confirmBtn.textContent="Registrando…";try{const d=await api("confirmar",pendingTicket);let msg=currentMode==="entrada"?"ENTRADA LIBERADA":currentMode==="camisa"?"CAMISA RETIRADA":"PRODUTOS RETIRADOS";mostrar("ok",`✓ ${msg}\n${d.nome}\n${d.detalhe||"Registro salvo com sucesso."}`);document.getElementById("detailsTitle").textContent="Operação concluída";document.getElementById("detailsSubtitle").textContent="Registro salvo com sucesso.";confirmBtn.textContent="Concluído";if(navigator.vibrate)navigator.vibrate([100,60,100]);document.getElementById("cancelDetails").textContent="Próximo participante";confirmBtn.hidden=true;}catch(e){mostrar("bad",`✕ ${e.message}`);confirmBtn.disabled=false;confirmBtn.textContent=modes[currentMode].button;if(navigator.vibrate)navigator.vibrate(220);}finally{busy=false;}});
function resetDetails(){pendingTicket=null;details.hidden=true;confirmBtn.hidden=false;confirmBtn.disabled=false;confirmBtn.textContent=modes[currentMode].button;document.getElementById("cancelDetails").textContent="Voltar";lastCode="";mostrar("neutral","Pronto para ler o próximo ingresso.");if(stream&&detector)frame=requestAnimationFrame(lerQuadros);}
document.getElementById("cancelDetails").addEventListener("click",resetDetails);
async function lerQuadros(){if(!detector||pendingTicket||busy)return;if(video.readyState>=2){try{const encontrados=await detector.detect(video);if(encontrados.length){semLeitura=0;const codigo=encontrados[0].rawValue;if(codigo!==lastCode&&!busy&&!pendingTicket){lastCode=codigo;await validar(codigo);}}else if(++semLeitura>12)lastCode="";}catch(e){console.debug("Leitura QR:",e);}}if(!pendingTicket&&!busy)frame=requestAnimationFrame(lerQuadros);}
async function iniciar(){if(!eventoId||!chaveLeitor){mostrar("bad","Link incompleto. Solicite um novo link à equipe de mídia.");start.disabled=true;return;}if(!("BarcodeDetector" in window)){mostrar("neutral","Este navegador não oferece leitura QR integrada. Use Chrome atualizado ou digite o código alternativo abaixo.");return;}if(!navigator.mediaDevices?.getUserMedia){mostrar("bad","A câmera não está disponível. Abra este link em um navegador com HTTPS.");return;}try{detector=new BarcodeDetector({formats:["qr_code"]});stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false});video.srcObject=stream;video.hidden=false;await video.play();start.textContent="Câmera ativa";start.disabled=true;mostrar("neutral","Câmera ativa. Escolha a operação e aponte para o QR Code.");cancelAnimationFrame(frame);frame=requestAnimationFrame(lerQuadros);}catch(e){mostrar("bad",e.message||"Não foi possível acessar a câmera. Confira as permissões do navegador.");}}
start.addEventListener("click",iniciar);
const manualDialog=document.getElementById("manualDialog");
document.getElementById("openManual").addEventListener("click",()=>{if(!manualDialog.open)manualDialog.showModal();setTimeout(()=>document.getElementById("manualCode").focus(),80);});
document.getElementById("closeManual").addEventListener("click",()=>manualDialog.close());
manualDialog.addEventListener("click",e=>{if(e.target===manualDialog)manualDialog.close();});
document.getElementById("manualValidate").addEventListener("click",()=>{const input=document.getElementById("manualCode"),v=input.value.trim();if(!v){input.focus();mostrar("bad","Digite o código do ingresso primeiro.");return;}manualDialog.close();validar(v);});
if(!eventoId||!chaveLeitor){mostrar("bad","Link incompleto. Solicite um novo link à equipe de mídia.");start.disabled=true;const st=document.getElementById("accessStatus");st.className="access-status revoked";st.innerHTML="<i></i> Link inválido";document.getElementById("manualValidate").disabled=true;}
window.addEventListener("pagehide",()=>{cancelAnimationFrame(frame);stream?.getTracks().forEach(t=>t.stop());});
