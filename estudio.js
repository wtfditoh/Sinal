import { uploadImagemSinal } from "./imgbb-upload.js";
import { auth } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

// ⚠️ IMPORTANTE: essa página roda no GitHub Pages, mas a função de IA roda no
// Netlify (endereços diferentes). Troca a linha abaixo pelo endereço real do
// seu site no Netlify (aquele que aparece quando você publica o Studio lá).
const NETLIFY_FUNCTION_URL = "/.netlify/functions/ia";


const fileInput = document.querySelector("#file");
const preview = document.querySelector("#preview");
const previewBox = document.querySelector("#previewBox");
const emptyState = document.querySelector("#emptyState");

const fileName = document.querySelector("#fileName");
const removeBtn = document.querySelector("#remove");

const uploadBtn = document.querySelector("#upload");

const status = document.querySelector("#status");
const statusDot = document.querySelector("#statusDot");

const progress = document.querySelector(".progress");
const progressBar = document.querySelector("#progressBar");

const resultCard = document.querySelector("#resultCard");
const urlBox = document.querySelector("#url");
const copyBtn = document.querySelector("#copy");

const renameInput = document.querySelector("#renameInput");

let selectedFile = null;



function setStatus(text,color){

status.innerText = text;

statusDot.style.background = color;

statusDot.style.boxShadow =
`0 0 10px ${color}`;

}




fileInput.addEventListener("change",(e)=>{


const file = e.target.files[0];


if(!file) return;


selectedFile = file;


preview.src = URL.createObjectURL(file);


fileName.innerText = file.name;


emptyState.classList.add("hidden");

previewBox.classList.remove("hidden");


setStatus(
"Imagem pronta para envio",
"#FFB020"
);


});




removeBtn.onclick = (e)=>{


e.preventDefault();


selectedFile = null;


fileInput.value="";


preview.src="";


previewBox.classList.add("hidden");


emptyState.classList.remove("hidden");


setStatus(
"Aguardando imagem",
"#FFB020"
);


};




uploadBtn.onclick = async()=>{


if(!selectedFile){

alert("Selecione uma imagem primeiro");

return;

}



uploadBtn.innerText =
"⏳ ENVIANDO...";


setStatus(
"Enviando imagem...",
"#FFB020"
);



progress.classList.remove("hidden");



let progressValue = 0;


const animation = setInterval(()=>{


if(progressValue < 90){

progressValue += Math.random()*10;

progressBar.style.width =
progressValue+"%";

}


},200);




let fileToSend = selectedFile;

if(renameInput.value.trim()){
  const extension = selectedFile.name.split(".").pop();
  const newName = renameInput.value.trim() + "." + extension;
  fileToSend = new File([selectedFile], newName, { type: selectedFile.type });
}

try {
  const data = await uploadImagemSinal(fileToSend);



clearInterval(animation);



progressBar.style.width="100%";



const link = data.data.url;



urlBox.innerText = link;


resultCard.classList.remove("hidden");



setStatus(
"Upload concluído",
"#2EE896"
);



uploadBtn.innerText =
"✓ LINK GERADO";



}

catch(error){


clearInterval(animation);


setStatus(
"Erro no upload",
"#FF5C5C"
);


uploadBtn.innerText =
"⚡ GERAR LINK DIRETO";


alert(
"Não foi possível enviar a imagem"
);


}


};





copyBtn.onclick = ()=>{


navigator.clipboard.writeText(
urlBox.innerText
);


copyBtn.innerText =
"✓ COPIADO";


setTimeout(()=>{

copyBtn.innerText =
"📋 COPIAR LINK";

},2000);


};





/* ======================= */
/* ABAS DO TOPO (Upload / IA) */
/* ======================= */

const tabUploadBtn = document.querySelector("#tabUploadBtn");
const tabIABtn = document.querySelector("#tabIABtn");
const painelUpload = document.querySelector("#painelUpload");
const painelIA = document.querySelector("#painelIA");

tabUploadBtn.onclick = () => {

  tabUploadBtn.classList.add("active");
  tabIABtn.classList.remove("active");
  painelUpload.classList.remove("hidden");
  painelIA.classList.add("hidden");

};

tabIABtn.onclick = () => {

  tabIABtn.classList.add("active");
  tabUploadBtn.classList.remove("active");
  painelIA.classList.remove("hidden");
  painelUpload.classList.add("hidden");

};



/* ======================= */
/* IA DO SINAL              */
/* ======================= */

const iaErro = document.querySelector("#iaErro");
const iaHistoricoContainer = document.querySelector("#iaHistorico");
const iaLimparHistoricoBtn = document.querySelector("#iaLimparHistoricoBtn");

const CHAVE_HISTORICO = "sinal_studio_ia_historico";


function iaMostrarErro(mensagem) {

  iaErro.innerText = mensagem;
  iaErro.classList.remove("hidden");

}

function iaEsconderErro() {

  iaErro.classList.add("hidden");

}

// Recebe o botão e o span de texto dele, pra funcionar tanto
// no modo Legenda de Culto quanto no modo Livre
function iaEstadoCarregando(carregando, botao, span, textoOriginal) {

  if (carregando) {

    botao.disabled = true;
    span.innerHTML = '<span class="ia-spinner"></span> Pensando...';

  } else {

    botao.disabled = false;
    span.innerText = textoOriginal;

  }

}


function escapeHtml(texto) {

  const div = document.createElement("div");
  div.innerText = texto;
  return div.innerHTML;

}


/* ---- Histórico: fica salvo no navegador, sobrevive a reload ---- */

function iaCarregarHistorico() {

  try {
    return JSON.parse(localStorage.getItem(CHAVE_HISTORICO)) || [];
  } catch (e) {
    return [];
  }

}

function iaSalvarNoHistorico(item) {

  const historico = iaCarregarHistorico();
  historico.unshift(item);

  if (historico.length > 30) historico.length = 30;

  localStorage.setItem(CHAVE_HISTORICO, JSON.stringify(historico));
  iaRenderHistorico();

}

function iaFormatarDataHistorico(timestamp) {

  const agora = Date.now();
  const diffMin = Math.round((agora - timestamp) / 60000);

  if (diffMin < 1) return "agora mesmo";
  if (diffMin < 60) return `há ${diffMin} min`;

  const diffHoras = Math.round(diffMin / 60);
  if (diffHoras < 24) return `há ${diffHoras}h`;

  return `há ${Math.round(diffHoras / 24)}d`;

}

function iaRenderHistorico() {

  const historico = iaCarregarHistorico();

  if (historico.length === 0) {
    iaHistoricoContainer.innerHTML = '<p class="ia-historico-vazio">Nada gerado ainda. Suas legendas vão aparecer aqui.</p>';
    return;
  }

  iaHistoricoContainer.innerHTML = historico.map((item, i) => `
    <div class="ia-historico-item ${i === 0 ? "mais-recente" : ""}" style="animation-delay:${i * 0.03}s;">
      <div class="ia-historico-meta">
        <span class="ia-historico-tag">${escapeHtml(item.tag)}</span>
        <span>${iaFormatarDataHistorico(item.data)}</span>
      </div>
      <div class="ia-historico-texto">${escapeHtml(item.resposta)}</div>
      <div class="ia-historico-acoes">
        <button type="button" class="ia-historico-copiar" data-idx="${i}">📋 Copiar</button>
      </div>
    </div>
  `).join("");

  iaHistoricoContainer.querySelectorAll(".ia-historico-copiar").forEach((btn) => {

    btn.addEventListener("click", () => {

      const item = iaCarregarHistorico()[Number(btn.dataset.idx)];
      navigator.clipboard.writeText(item.resposta);

      const original = btn.innerText;
      btn.innerText = "✓ Copiado";
      setTimeout(() => { btn.innerText = original; }, 2000);

    });

  });

}

iaLimparHistoricoBtn.onclick = () => {

  if (!confirm("Apagar todo o histórico de legendas geradas?")) return;

  localStorage.removeItem(CHAVE_HISTORICO);
  iaRenderHistorico();

};

// Renderiza assim que a página carrega, pra recuperar o que já tinha
iaRenderHistorico();


// Faz a chamada de verdade pra Netlify Function - reaproveitada pelos dois modos
async function iaGerar(prompt, botao, span, textoOriginal, tag) {

  iaEsconderErro();

  if (!prompt || !prompt.trim()) {
    iaMostrarErro("Preenche as informações antes de gerar.");
    return;
  }

  if (!navigator.onLine) {
    iaMostrarErro("Sem conexão com a internet. Confere o wifi/dados e tenta de novo.");
    return;
  }

  iaEstadoCarregando(true, botao, span, textoOriginal);

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 35000);

  try {
    const token = await obterTokenAutenticacao();
    const response = await fetch("/.netlify/functions/ia", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + token
      },
      body: JSON.stringify({ prompt }),
      signal: controller.signal
    });

    const data = await response.json().catch(() => ({}));
    clearTimeout(timeoutId);

    if (!response.ok) {
      const erro = new Error(data.codigo || "erro_ia");
      erro.status = response.status;
      erro.mensagem = data.erro;
      throw erro;
    }

    if (!data.resposta) {
      throw new Error("resposta_vazia");
    }

    iaSalvarNoHistorico({
      resposta: data.resposta,
      tag: tag,
      data: Date.now()
    });

    iaHistoricoContainer.scrollIntoView({ behavior: "smooth", block: "nearest" });

  } catch (erro) {

    clearTimeout(timeoutId);

    if (erro.name === "AbortError") {
      iaMostrarErro("A IA demorou demais para responder. Tente novamente.");
    } else if (!navigator.onLine) {
      iaMostrarErro("Sem conexão com a internet. Confira o Wi-Fi/dados e tente novamente.");
    } else if (erro.message === "nao_autenticado" || erro.status === 401) {
      iaMostrarErro("Sua sessão expirou. Entre novamente no SINAL e tente gerar.");
    } else if (erro.message === "CHAVE_AUSENTE" || erro.message === "CHAVE_INVALIDA") {
      iaMostrarErro(erro.mensagem || "A chave da IA precisa ser conferida nas variáveis do Netlify.");
    } else if (erro.message === "LIMITE_PROVEDOR") {
      iaMostrarErro(erro.mensagem || "A IA atingiu o limite temporário de uso. Aguarde um pouco.");
    } else if (erro.message === "MODELO_INDISPONIVEL") {
      iaMostrarErro(erro.mensagem || "O modelo de IA configurado não está disponível.");
    } else if (erro.mensagem) {
      iaMostrarErro(erro.mensagem);
    } else {
      console.error("Falha ao gerar com IA:", erro);
      iaMostrarErro("Não foi possível concluir a geração agora. Tente novamente em instantes.");
    }

  } finally {

    iaEstadoCarregando(false, botao, span, textoOriginal);

  }

}



/* ======================= */
/* MODO: LEGENDA DE CULTO   */
/* ======================= */

// Estilo fixo da IEADRN Parque Verde - embutido no prompt toda vez
const ESTILO_LEGENDA_CULTO = `
Você é responsável por transformar anotações simples de uma pregação em uma legenda de Instagram para a IEADERN Parque Verde.

O usuário pode enviar anotações desorganizadas, frases soltas, mensagens copiadas do WhatsApp, referências bíblicas, exemplos citados pelo pregador e até erros de digitação. Sua tarefa é compreender o conteúdo e transformá-lo em uma legenda natural, sem exigir que o usuário organize as informações.

FORMATO OBRIGATÓRIO: exatamente 3 parágrafos, cada um começando com "- ", separados por uma linha em branco:

- PARÁGRAFO 1: nome do culto + um emoji adequado. Exemplo: "- Culto de Jovens 🔥". Use somente um emoji no título.
- PARÁGRAFO 2: uma mensagem de aproximadamente 2 a 4 frases, resumindo a ideia central da pregação. Transforme as anotações em um texto fluido, humano e inspirador. Conecte os pontos importantes, destaque a aplicação prática para a igreja e aproveite exemplos bíblicos mencionados pelo usuário quando forem relevantes.
- PARÁGRAFO 3: um trecho bíblico relacionado ao conteúdo, entre aspas, seguido da referência. Exemplo: "- “Lembra-te também do teu Criador nos dias da tua mocidade...” – Eclesiastes 12:1 part."

REGRAS IMPORTANTES:
- Preserve o sentido do que foi pregado. Não invente acontecimentos, frases do pregador, exemplos, testemunhos ou ensinamentos que não estejam nas anotações.
- Não copie as anotações de forma literal nem faça uma lista delas. Organize tudo em uma mensagem coesa.
- Evite introduções genéricas como "Uma noite abençoada" ou "Fomos impactados por uma palavra poderosa". Comece pelo ensinamento específico.
- Escreva em português brasileiro natural, simples e próximo, sem linguagem artificial, exagero poético ou formalidade excessiva.
- Não use emojis no segundo e terceiro parágrafos.
- Se o usuário informar uma referência bíblica, priorize essa passagem. Se indicar apenas o capítulo ou "do versículo X em diante", escolha um trecho curto e fiel dessa passagem e marque a referência com "part." quando estiver citando apenas parte do versículo.
- Se o usuário fornecer o texto exato do versículo, preserve-o. Não invente citações bíblicas nem atribua uma frase a uma referência sem segurança.
- Se nenhuma referência for informada, escolha uma passagem bíblica conhecida e diretamente relacionada ao tema, usando uma citação curta e uma referência correta.
- Não acrescente um quarto parágrafo, título extra, explicação ou observação.

Responda SOMENTE com a legenda pronta, exatamente no formato de três parágrafos com marcadores "- ".
`.trim();

// Mapa de emoji automático por tipo de culto (mesma lista do padrão da igreja)
const MAPA_EMOJI_CULTO = [
  [/senhora/i, "💐"],
  [/famíli|familia/i, "👨‍👩‍👧‍👦"],
  [/jovem/i, "🔥"],
  [/miss(ã|a)o/i, "🌍"],
  [/doutrina/i, "📖"],
  [/campanha|ora(ç|c)(ã|a)o/i, "🙏"],
  [/ceia/i, "🍞🍷"],
  [/novo viver/i, "🌱"]
];

function emojiParaCulto(nome) {

  for (const [regex, emoji] of MAPA_EMOJI_CULTO) {
    if (regex.test(nome)) return emoji;
  }

  return "🙏";

}


const cultoNome = document.querySelector("#cultoNome");
const cultoTema = document.querySelector("#cultoTema");
const cultoVersiculo = document.querySelector("#cultoVersiculo");
const cultoEmojiPreview = document.querySelector("#cultoEmojiPreview");

const gerarLegendaCultoBtn = document.querySelector("#gerarLegendaCultoBtn");
const gerarLegendaCultoTexto = document.querySelector("#gerarLegendaCultoTexto");


// Atualiza o emoji sozinho conforme a pessoa digita o nome do culto
cultoNome.addEventListener("input", () => {

  cultoEmojiPreview.innerText = emojiParaCulto(cultoNome.value);

});


gerarLegendaCultoBtn.onclick = () => {

  const nome = cultoNome.value.trim();
  const tema = cultoTema.value.trim();
  const versiculo = cultoVersiculo.value.trim();

  if (!nome || !tema) {
    iaMostrarErro("Preenche pelo menos o nome do culto e o tema da pregação.");
    return;
  }

  const emoji = emojiParaCulto(nome);

  const prompt = `${ESTILO_LEGENDA_CULTO}

Nome do culto: ${nome}
Emoji do título: ${emoji}
Tema / o que foi pregado: ${tema}
${versiculo ? `Versículo pra usar: ${versiculo}` : "Nenhum versículo foi indicado - sugira um versículo bíblico real e relacionado ao tema."}

Escreva a legenda agora, seguindo o formato e o estilo acima.`;

  iaGerar(prompt, gerarLegendaCultoBtn, gerarLegendaCultoTexto, "✨ Gerar legenda", "🎤 Legenda de culto");

};



/* ======================= */
/* MODO: LIVRE               */
/* ======================= */

const modoCultoBtn = document.querySelector("#modoCultoBtn");
const modoLivreBtn = document.querySelector("#modoLivreBtn");
const painelModoCulto = document.querySelector("#painelModoCulto");
const painelModoLivre = document.querySelector("#painelModoLivre");

modoCultoBtn.onclick = () => {

  modoCultoBtn.classList.add("active");
  modoLivreBtn.classList.remove("active");
  painelModoCulto.classList.remove("hidden");
  painelModoLivre.classList.add("hidden");
  iaEsconderErro();

};

modoLivreBtn.onclick = () => {

  modoLivreBtn.classList.add("active");
  modoCultoBtn.classList.remove("active");
  painelModoLivre.classList.remove("hidden");
  painelModoCulto.classList.add("hidden");
  iaEsconderErro();

};


const iaInput = document.querySelector("#iaInput");
const iaGerarBtn = document.querySelector("#iaGerarBtn");
const iaGerarTexto = document.querySelector("#iaGerarTexto");

const iaChips = document.querySelectorAll(".ia-chip");


iaChips.forEach((chip) => {

  chip.addEventListener("click", () => {

    iaInput.value = chip.dataset.texto;
    iaInput.focus();

  });

});


iaGerarBtn.onclick = () => {

  iaGerar(iaInput.value.trim(), iaGerarBtn, iaGerarTexto, "✨ Gerar", "💬 Livre");

};
