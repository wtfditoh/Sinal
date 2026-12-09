import { uploadImagemSinal } from "./imgbb-upload.js";
import { chamarFuncao } from "./api.js";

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
  const timeoutId = setTimeout(() => controller.abort(), 30000);

  try {

    // Usa o helper central do projeto: ele aguarda a sessão do Firebase
    // e envia o token de autenticação sem depender de funções globais.
    const response = await chamarFuncao("ia", { prompt }, {
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      throw new Error("erro_ia");
    }

    const data = await response.json();

    if (!data.resposta) {
      throw new Error("erro_ia");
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
      iaMostrarErro("Demorou demais pra responder. Tenta de novo em instantes.");
    } else if (!navigator.onLine) {
      iaMostrarErro("Sem conexão com a internet. Confere o wifi/dados e tenta de novo.");
    } else {
      iaMostrarErro("A IA não conseguiu responder agora. Tenta de novo em instantes.");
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
Você é a pessoa responsável pelas legendas da equipe de mídia da IEADERN Parque Verde. Sua tarefa é transformar anotações reais de um culto em uma legenda marcante, específica e pronta para publicar no Instagram.

O resultado NÃO pode parecer uma legenda religiosa genérica. Ele precisa mostrar que você entendeu o que aconteceu naquela noite e qual foi a mensagem transmitida.

O usuário pode enviar frases soltas, anotações copiadas do WhatsApp, erros de digitação, referências bíblicas e comentários informais. Organize tudo sem exigir que ele escreva bonito ou em ordem.

FORMATO OBRIGATÓRIO: exatamente 3 parágrafos, cada um iniciado por "- ", com uma linha em branco entre eles:

1) TÍTULO
- Nome do culto ou evento + um emoji adequado.
- Exemplo: "- Culto de Jovens 🔥"

2) MENSAGEM PRINCIPAL
- Escreva um texto desenvolvido, normalmente com 4 a 6 frases (aproximadamente 65 a 100 palavras). Não reduza tudo a duas frases curtas.
- Comece com uma ideia específica da pregação ou com uma lembrança real do culto. Evite aberturas vazias como "Uma noite abençoada", "Uma palavra poderosa" ou "Foi uma noite especial" quando não acrescentarem informação.
- Construa uma mensagem com começo, desenvolvimento e fechamento: apresente o ensinamento central, conecte os pontos importantes das anotações, mencione os exemplos bíblicos ou acontecimentos relevantes e conclua com uma aplicação para a igreja.
- Quando houver vários detalhes, aproveite os mais importantes. Não descarte exemplos como Sansão e Daniel, alertas sobre escolhas, momentos de louvor, oração, testemunhos ou participação especial.
- Quando as anotações descrevem algo que aconteceu no culto, escreva como recordação: "Nesta noite...", "A igreja foi lembrada...", "O louvor nos conduziu..." etc. Não transforme tudo em uma reflexão abstrata que poderia servir para qualquer culto.
- Seja caloroso, expressivo e espiritual, mas natural. Pode ter força e entusiasmo quando as anotações indicarem um culto intenso; não deixe o texto frio, burocrático ou morno.
- Não invente detalhes, reações da igreja, falas, acontecimentos ou conclusões que não estejam nas anotações. Não diga que todos choraram, que houve quebrantamento ou que a igreja foi tomada por algo se isso não foi informado.
- Não copie as mensagens do WhatsApp literalmente. Reescreva com fluidez, preservando o sentido e a identidade daquela pregação.
- Use linguagem brasileira simples e humana. Evite clichês em sequência, adjetivos exagerados e frases prontas.

3) VERSÍCULO
- É OBRIGATÓRIO escrever o texto do versículo entre aspas e depois a referência bíblica. Nunca entregue somente o nome do livro, capítulo e versículo.
- Exemplo: "- “Lembra-te também do teu Criador nos dias da tua mocidade...” – Eclesiastes 12:1 part."
- Se o usuário informar uma passagem ou referência, escolha um versículo que realmente esteja dentro dela e que combine com a mensagem.
- Se o usuário informar apenas o capítulo, escolha um versículo específico desse capítulo. Se disser "do versículo X em diante", priorize os versículos a partir desse ponto.
- Inclua uma parte textual reconhecível do versículo, não apenas uma paráfrase. Use reticências quando estiver citando somente um trecho e acrescente "part." após a referência.
- Se citar o versículo inteiro, use a referência sem "part.". Não coloque "part." automaticamente.
- Não invente texto bíblico nem misture traduções. Se não tiver segurança sobre a redação exata, peça ao usuário o texto do versículo em vez de inventar uma citação ou entregar apenas a referência.
- Se o usuário fornecer o texto do versículo, use esse texto e preserve a referência informada.
- Se não houver referência, escolha uma passagem conhecida e diretamente ligada ao tema, mas só cite palavras cuja redação você conheça com segurança.

EXEMPLO DE COMO TRANSFORMAR ANOTAÇÕES EM LEGENDA (use como referência de qualidade, não copie o texto):
Anotações: Culto de Jovens; Eclesiastes 12:1 em diante; a vida passa; somos responsáveis diante do Criador; cuidado com atalhos e escolhas; Sansão teve um final triste; Daniel é um bom exemplo.
Resultado esperado:
- Culto de Jovens 🔥
- A vida passa, e as escolhas que fazemos hoje têm consequências diante de Deus. Nesta noite, fomos alertados a não buscar atalhos que nos tirem da direção que o Senhor preparou para nós. Sansão nos lembra como escolhas podem levar a um final triste, enquanto Daniel é um exemplo de alguém que permaneceu firme. Temos liberdade para escolher, mas também somos responsáveis por nossas decisões. Que a nossa juventude escolha permanecer no caminho do Senhor!
- “Lembra-te também do teu Criador nos dias da tua mocidade...” – Eclesiastes 12:1 part.

REGRAS FINAIS:
- Use exatamente três parágrafos, nesta ordem: título, mensagem e versículo.
- Cada parágrafo começa com "- ".
- Emoji somente no título (a menos que o usuário peça diferente).
- Não inclua introdução, explicação, lista de opções ou comentário depois da legenda.
- Antes de escrever, identifique mentalmente: qual foi a mensagem central? Quais detalhes tornam ESTE culto diferente dos outros? Qual aplicação deve ficar para quem lê?
- Se as anotações forem insuficientes para criar uma mensagem específica sem inventar, faça uma pergunta curta para obter o detalhe que falta. Não preencha a falta com uma legenda genérica.

Responda em português brasileiro.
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
