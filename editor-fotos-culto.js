// Editor simples de fotos do SINAL — preset inspirado nos ajustes reais do DNG enviado.
const PRESET = {
  exposure: -0.15, contrast: -4, highlights: -20, shadows: 12,
  whites: 20, blacks: -16, temperature: 6, clarity: -4, vibrance: 17,
  curve: [[0,0],[18,19],[122,128],[255,237]]
};

const clamp = (v, min=0, max=255) => Math.max(min, Math.min(max, v));
const mix = (a,b,t) => a + (b-a)*t;
function curva(v, pontos) {
  for (let i=1;i<pontos.length;i++) {
    const [x1,y1]=pontos[i-1], [x2,y2]=pontos[i];
    if (v <= x2) return y1 + (y2-y1) * ((v-x1)/(x2-x1 || 1));
  }
  return pontos[pontos.length-1][1];
}
function processar(canvas, img, intensidade) {
  const w=img.width, h=img.height;
  canvas.width=w; canvas.height=h;
  const ctx=canvas.getContext("2d",{willReadFrequently:true});
  ctx.drawImage(img,0,0,w,h);
  if (!intensidade) return;
  const image=ctx.getImageData(0,0,w,h), d=image.data, k=intensidade;
  const exp=Math.pow(2, PRESET.exposure*k);
  const contrast=(1+(PRESET.contrast/100)*k);
  const temp=PRESET.temperature*k;
  for(let i=0;i<d.length;i+=4){
    let r=d[i]*exp, g=d[i+1]*exp, b=d[i+2]*exp;
    const lum=.2126*r+.7152*g+.0722*b;
    const shadow=(1-lum/255), highlight=lum/255;
    const tonal=(PRESET.shadows*shadow - Math.abs(PRESET.highlights)*highlight)/100*k;
    r += tonal*38; g += tonal*38; b += tonal*38;
    r += temp*.42; b -= temp*.42;
    r=(r-128)*contrast+128; g=(g-128)*contrast+128; b=(b-128)*contrast+128;
    const avg=(r+g+b)/3;
    const satBoost=1+(PRESET.vibrance/100)*k*(1-Math.min(1,Math.abs(lum-128)/128));
    r=avg+(r-avg)*satBoost; g=avg+(g-avg)*satBoost; b=avg+(b-avg)*satBoost;
    const blackLift=PRESET.blacks*k*.16, whiteLift=PRESET.whites*k*.12;
    r=clamp(curva(clamp(r+blackLift+whiteLift*(r/255)),PRESET.curve));
    g=clamp(curva(clamp(g+blackLift+whiteLift*(g/255)),PRESET.curve));
    b=clamp(curva(clamp(b+blackLift+whiteLift*(b/255)),PRESET.curve));
    d[i]=r; d[i+1]=g; d[i+2]=b;
  }
  ctx.putImageData(image,0,0);
}
function blob(canvas) { return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error("Não foi possível preparar a foto.")),"image/jpeg",.94)); }

export function abrirEditorFotosCulto(arquivos) {
  return new Promise(resolve=>{
    const overlay=document.createElement("div");
    overlay.className="sfe-overlay";
    overlay.innerHTML=`
      <section class="sfe-modal" role="dialog" aria-modal="true" aria-label="Editar fotos">
        <header class="sfe-head">
          <div class="sfe-head-ico"><svg viewBox="0 0 24 24"><path d="M4 20h4L19 9a2.1 2.1 0 0 0-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/></svg></div>
          <div><b>Editar fotos</b><small>Estilo IEADERN · inspirado no preset do Lightroom</small></div>
          <button type="button" class="sfe-close" aria-label="Fechar">×</button>
        </header>
        <div class="sfe-body">
          <div class="sfe-preview-wrap"><canvas class="sfe-preview"></canvas><span class="sfe-preview-tag">PRÉVIA EDITADA</span></div>
          <div class="sfe-count"></div>
          <label class="sfe-toggle"><input type="checkbox" checked><span class="sfe-switch"></span><span><b>Aplicar edição IEADERN</b><small>Aplica o mesmo estilo em todas as fotos selecionadas</small></span></label>
          <div class="sfe-strength"><div><b>Intensidade</b><strong>100%</strong></div><input type="range" min="0" max="100" value="100"><small>Você pode suavizar o efeito se a foto já estiver bem iluminada.</small></div>
          <div class="sfe-note">As fotos originais do celular não são alteradas. O SINAL cria cópias editadas para enviar à galeria.</div>
        </div>
        <footer class="sfe-actions"><button type="button" class="sfe-cancel">Cancelar</button><button type="button" class="sfe-apply">Continuar para envio</button></footer>
      </section>`;
    document.body.appendChild(overlay);
    const canvas=overlay.querySelector("canvas"), toggle=overlay.querySelector('input[type="checkbox"]'), range=overlay.querySelector('input[type="range"]');
    const label=overlay.querySelector(".sfe-strength strong"), count=overlay.querySelector(".sfe-count");
    count.textContent=`${arquivos.length} ${arquivos.length===1?"foto selecionada":"fotos selecionadas"}`;
    let closed=false, previewImg=null;
    const cleanup=()=>{ if(closed)return; closed=true; previewImg?.close?.(); overlay.remove(); document.removeEventListener("keydown",onKey); };
    const finish=value=>{cleanup();resolve(value);};
    const onKey=e=>{if(e.key==="Escape")finish(null);};
    document.addEventListener("keydown",onKey);
    overlay.querySelector(".sfe-close").onclick=()=>finish(null);
    overlay.querySelector(".sfe-cancel").onclick=()=>finish(null);
    overlay.addEventListener("click",e=>{if(e.target===overlay)finish(null);});
    const atualizar=()=>{
      const intensidade=toggle.checked ? Number(range.value)/100 : 0;
      label.textContent=`${Math.round(intensidade*100)}%`;
      if(previewImg) processar(canvas,previewImg,intensidade);
      overlay.querySelector(".sfe-preview-tag").textContent=intensidade?"PRÉVIA EDITADA":"FOTO ORIGINAL";
    };
    toggle.onchange=atualizar; range.oninput=atualizar;
    createImageBitmap(arquivos[0],{imageOrientation:"from-image"}).then(img=>{previewImg=img;atualizar();}).catch(()=>{
      canvas.width=900;canvas.height=560;const c=canvas.getContext("2d");c.fillStyle="#201a35";c.fillRect(0,0,900,560);c.fillStyle="#fff";c.font="28px sans-serif";c.textAlign="center";c.fillText("Prévia indisponível para este formato",450,280);
    });
    overlay.querySelector(".sfe-apply").onclick=async()=>{
      const btn=overlay.querySelector(".sfe-apply");btn.disabled=true;btn.textContent="Preparando fotos…";
      try{
        if(!toggle.checked || Number(range.value)===0) return finish(arquivos);
        const intensidade=Number(range.value)/100, saida=[];
        for(const arquivo of arquivos){
          const img=await createImageBitmap(arquivo,{imageOrientation:"from-image"});
          const c=document.createElement("canvas");processar(c,img,intensidade);img.close?.();
          const b=await blob(c);
          const nome=arquivo.name.replace(/\.[^.]+$/,"")+"_IEADERN.jpg";
          saida.push(new File([b],nome,{type:"image/jpeg",lastModified:Date.now()}));
        }
        finish(saida);
      }catch(err){btn.disabled=false;btn.textContent="Continuar para envio";alert(err.message||"Não foi possível editar as fotos.");}
    };
  });
}
