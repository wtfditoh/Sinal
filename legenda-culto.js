// SINAL — Legenda de culto com IA, direto do modal de cada culto (e usada também pelo Studio de IA).
import { chamarFuncao } from "./api.js";

// carrega o estilo do painel junto com o módulo
if (!document.querySelector("link[data-legenda]")) {
  const l = document.createElement("link");
  l.rel = "stylesheet"; l.href = new URL("legenda-culto.css", import.meta.url).href; l.dataset.legenda = "1";
  document.head.appendChild(l);
}

// Estilo fixo da IEADRN Parque Verde - embutido no prompt toda vez
export const ESTILO_LEGENDA_CULTO = `
Você é a pessoa responsável pelas legendas da equipe de mídia da IEADERN Parque Verde. Sua tarefa é transformar anotações reais de um culto em uma legenda marcante, específica e pronta para publicar no Instagram.

O resultado NÃO pode parecer uma legenda religiosa genérica. Ele precisa mostrar que você entendeu o que aconteceu naquela noite e qual foi a mensagem transmitida.

O usuário pode enviar frases soltas, anotações copiadas do WhatsApp, erros de digitação, referências bíblicas e comentários informais. Organize tudo sem exigir que ele escreva bonito ou em ordem.

FORMATO OBRIGATÓRIO: exatamente 3 parágrafos, cada um iniciado por "- ", com uma linha em branco entre eles:

1) TÍTULO
- Nome do culto ou evento + um emoji adequado.
- Exemplo: "- Culto de Jovens 🔥"

2) MENSAGEM PRINCIPAL
- O tamanho deve ser PROPORCIONAL ao que foi realmente informado. Poucas anotações não autorizam completar com reflexão genérica.
- Se o conjunto de informações tiver até 35 palavras: escreva somente 1 frase curta na mensagem principal (aprox. 15 a 25 palavras).
- Se tiver de 36 a 90 palavras: escreva 2 frases objetivas (aprox. 25 a 45 palavras).
- Se tiver mais de 90 palavras e vários detalhes concretos: use 3 a 5 frases, sem ultrapassar o necessário.
- Título e versículo continuam separados; não aumente a mensagem principal só para preencher espaço. Nunca repita a mesma ideia com outras palavras.
- Comece com uma ideia específica da pregação ou com uma lembrança real do culto. Evite aberturas vazias como "Uma noite abençoada", "Uma palavra poderosa" ou "Foi uma noite especial" quando não acrescentarem informação.
- Com poucas informações, não force começo, desenvolvimento e fechamento: registre apenas a ideia central com naturalidade. Só conecte vários pontos, exemplos e aplicações quando eles realmente estiverem nas anotações.
- Quando houver vários detalhes, aproveite os mais importantes. Não descarte exemplos como Sansão e Daniel, alertas sobre escolhas, momentos de louvor, oração, testemunhos ou participação especial.
- Quando as anotações descrevem algo que aconteceu no culto, escreva como recordação: "Nesta noite...", "A igreja foi lembrada...", "O louvor nos conduziu..." etc. Não transforme tudo em uma reflexão abstrata que poderia servir para qualquer culto.
- Seja caloroso, expressivo e espiritual, mas natural. Pode ter força e entusiasmo quando as anotações indicarem um culto intenso; não deixe o texto frio, burocrático ou morno.
- Não invente detalhes, reações da igreja, falas, acontecimentos ou conclusões que não estejam nas anotações. Não diga que todos choraram, que houve quebrantamento ou que a igreja foi tomada por algo se isso não foi informado.
- Não copie as mensagens do WhatsApp literalmente. Reescreva com fluidez, preservando o sentido e a identidade daquela pregação.
- Use linguagem brasileira simples e humana. Evite clichês em sequência, adjetivos exagerados e frases prontas.

3) VERSÍCULO
- É OBRIGATÓRIO escrever o texto do versículo entre aspas e depois a referência bíblica. Nunca entregue somente o nome do livro, capítulo e versículo.
- Exemplo: "- “Lembra-te também do teu Criador nos dias da tua mocidade...” – Eclesiastes 12:1 part."
- Procure referências bíblicas em TODO o conteúdo recebido: no campo de tema, nas anotações, no nome do culto e no campo separado de versículo. Uma referência escrita dentro do tema tem o mesmo valor de uma referência colocada no campo próprio.
- Se o usuário informar uma passagem ou referência em qualquer campo, use essa passagem. Nunca a substitua por outra só porque outra parece combinar mais com a mensagem.
- Se o usuário informar apenas o capítulo, escolha um versículo específico desse capítulo. Se disser "do versículo X em diante", priorize os versículos a partir desse ponto.
- Inclua uma parte textual reconhecível do versículo, não apenas uma paráfrase. Use reticências quando estiver citando somente um trecho e acrescente "part." após a referência.
- Se citar o versículo inteiro, use a referência sem "part.". Não coloque "part." automaticamente.
- Não invente texto bíblico nem misture traduções. Se não tiver segurança sobre a redação exata, peça ao usuário o texto do versículo em vez de inventar uma citação ou entregar apenas a referência.
- Se o usuário fornecer o texto do versículo, use esse texto e preserve a referência informada.
- Se não houver referência em nenhum campo, pode sugerir uma passagem conhecida e diretamente ligada ao tema, mas só cite palavras cuja redação você conheça com segurança.

EXEMPLO DE COMO TRANSFORMAR ANOTAÇÕES EM LEGENDA (use como referência de qualidade, não copie o texto):
Anotações curtas: Culto de oração; aprendemos a confiar em Deus mesmo nos dias difíceis.
Resultado esperado: título, UMA frase curta e o versículo informado. Não acrescente acontecimentos nem uma reflexão longa.

REGRAS FINAIS:
- Use exatamente três parágrafos, nesta ordem: título, mensagem e versículo. A mensagem deve respeitar rigorosamente a faixa de tamanho calculada para as anotações.
- Cada parágrafo começa com "- ".
- Os campos são independentes e opcionais: o usuário pode preencher nome, tema e versículo separadamente OU escrever tudo junto no campo de tema. Leia o conjunto como uma única anotação e identifique nele o nome do culto, o emoji e qualquer referência bíblica.
- Se o campo de nome estiver vazio, tente identificar o nome/tipo do culto nas anotações. Se não for possível, use um título simples e neutro, sem inventar um evento específico.
- Se o campo de versículo estiver vazio, isso NÃO significa que não existe referência: verifique primeiro se ela foi escrita dentro do tema ou das anotações.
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
  [/jove(m|ns)/i, "🔥"],
  [/miss(ã|a|õ|o)/i, "🌍"],
  [/doutrina/i, "📖"],
  [/campanha|ora(ç|c)(ã|a)o/i, "🙏"],
  [/ceia/i, "🍞🍷"],
  [/novo viver/i, "🌱"]
];

export function emojiParaCulto(nome) {

  for (const [regex, emoji] of MAPA_EMOJI_CULTO) {
    if (regex.test(nome)) return emoji;
  }

  return "🙏";

}




// Monta o pedido para a IA. Sem os campos extras, o texto é igual ao que o Studio sempre usou.
export function montarPromptLegenda({ nome = "", tema = "", versiculo = "", pregador = "", observacoes = "", contexto = "", anterior = "" } = {}) {
  nome = nome.trim(); versiculo = versiculo.trim();
  const anotacoes = [
    tema.trim() && (pregador || observacoes || contexto ? `Tema da pregação: ${tema.trim()}` : tema.trim()),
    pregador.trim() && `Pregador: ${pregador.trim()}`,
    observacoes.trim() && `Observações da equipe: ${observacoes.trim()}`,
    contexto.trim() && `O que aconteceu e o que foi pregado: ${contexto.trim()}`
  ].filter(Boolean).join("\n");
  const emoji = nome ? emojiParaCulto(nome) : "identifique pelo conteúdo, se possível";

  const totalPalavras = [tema, pregador, observacoes, contexto].join(" ").trim().split(/\s+/).filter(Boolean).length;
  const faixaTamanho = totalPalavras <= 35
    ? "CURTA: a mensagem principal deve ter apenas UMA frase, com cerca de 15 a 25 palavras."
    : totalPalavras <= 90
      ? "MÉDIA: a mensagem principal deve ter 2 frases objetivas, com cerca de 25 a 45 palavras no total."
      : "DETALHADA: use 3 a 5 frases, aproveitando os detalhes concretos sem ultrapassar o necessário.";

  let prompt = `${ESTILO_LEGENDA_CULTO}

INFORMAÇÕES RECEBIDAS (os campos podem estar incompletos; interprete tudo em conjunto):
${nome ? `Nome do culto: ${nome}` : "Nome do culto: não informado separadamente; tente identificá-lo nas anotações."}
${nome ? `Emoji do título: ${emoji}` : "Emoji do título: identifique pelo tipo de culto, se possível."}
${anotacoes ? `Tema / anotações: ${anotacoes}` : "Tema / anotações: não informado separadamente; confira se há informações nos outros campos."}
${versiculo ? `Versículo informado: ${versiculo}` : "Versículo separado: vazio. IMPORTANTE: procure referências bíblicas também dentro do campo de tema/anotações antes de sugerir qualquer passagem."}

O usuário pode ter colocado nome, tema e versículo todos juntos no mesmo campo. Não descarte nenhuma informação por ela estar no campo diferente do esperado.

CONTROLE DE TAMANHO OBRIGATÓRIO: foram fornecidas aproximadamente ${totalPalavras} palavras no total. ${faixaTamanho} Considere esta regra mais importante que qualquer exemplo de legenda longa acima. Não invente conteúdo, não repita ideias e não aumente a legenda apenas para parecer mais elaborada.`;
  if (anterior.trim()) prompt += `\n\nJá existe uma versão (abaixo). Escreva uma NOVA versão diferente, com outras palavras e outro ângulo, mantendo todos os fatos e o mesmo formato de 3 parágrafos:\n${anterior.trim()}`;
  return prompt;
}

// Chama a função de IA do Netlify e devolve só o texto
export async function gerarLegendaIA(prompt) {
  if (!navigator.onLine) throw new Error("Sem conexão com a internet. Confere o wifi/dados e tenta de novo.");
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 30000);
  try {
    const r = await chamarFuncao("ia", { prompt }, { signal: controller.signal });
    let d = {}; try { d = await r.json(); } catch (e) {}
    if (r.status === 429 && d.erro) throw new Error(d.erro);
    if (!r.ok || !d.resposta) throw new Error("A IA não conseguiu responder agora. Tenta de novo em instantes.");
    return d.resposta.trim();
  } catch (e) {
    if (e.name === "AbortError") throw new Error("Demorou demais pra responder. Tenta de novo em instantes.");
    throw e;
  } finally { clearTimeout(timer); }
}

// ---------- painel "Legenda com IA" de um culto ----------
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

async function copiarTexto(texto) {
  try { await navigator.clipboard.writeText(texto); return true; } catch (e) {
    const t = document.createElement("textarea"); t.value = texto; t.style.cssText = "position:fixed;opacity:0"; document.body.appendChild(t); t.select();
    try { return document.execCommand("copy"); } finally { t.remove(); }
  }
}

export function abrirLegendaCulto(culto) {
  const chave = `sinal_legenda_${culto.id || "novo"}`;
  let salvo = {}; try { salvo = JSON.parse(localStorage.getItem(chave)) || {}; } catch (e) {}
  const nomeInicial = salvo.nome ?? culto.tipo ?? "";
  const sabido = [
    culto.tema && { icone: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21V5.5Z"/><path d="M4 17a2.5 2.5 0 0 1 2.5-2.5H20"/></svg>', texto: culto.tema },
    culto.pregador && { icone: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8"/></svg>', texto: culto.pregador },
    culto.eventoParte && { icone: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h8"/></svg>', texto: culto.eventoParte }
  ].filter(Boolean);

  const el = document.createElement("div");
  el.className = "leg-fundo";
  el.innerHTML = `
    <div class="leg" role="dialog" aria-modal="true" aria-label="Legenda com IA">
      <div class="leg-cab">
        <span class="leg-ico" aria-hidden="true"><svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 1.6 5.4L19 10l-5.4 1.6L12 17l-1.6-5.4L5 10l5.4-1.6L12 3Z"/><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z"/></svg></span>
        <div class="leg-tit"><b>Legenda com IA</b><small>${esc(culto.tipo || "Culto")}${culto.dataTexto ? " · " + esc(culto.dataTexto) : ""}</small></div>
        <button class="leg-x" type="button" aria-label="Fechar">✕</button>
      </div>
      <div class="leg-corpo">
        ${sabido.length ? `<div class="leg-ja"><span>Já peguei do culto</span>${sabido.map((s) => `<i>${s.icone}<span>${esc(s.texto)}</span></i>`).join("")}</div>` : ""}
        <div class="leg-campo"><label for="legNome">Nome do culto</label>
          <div class="leg-emoji"><input id="legNome" maxlength="60" placeholder="ex: Culto de Jovens" value="${esc(nomeInicial)}"><span id="legEmoji" aria-hidden="true"></span></div></div>
        <div class="leg-campo"><label for="legVers">Versículo <em>opcional</em></label>
          <input id="legVers" maxlength="80" placeholder="ex: Eclesiastes 12:1 em diante" value="${esc(salvo.versiculo ?? culto.versiculo ?? "")}"></div>
        <div class="leg-campo"><label for="legCtx">O que aconteceu e o que o pregador falou</label>
          <textarea id="legCtx" rows="5" maxlength="3000" placeholder="ex: Louvor forte no começo. O pastor falou de Sansão e Daniel, alertou sobre atalhos e escolhas. Teve oração pelos jovens no final.">${esc(salvo.contexto || "")}</textarea>
          <small>Pode escrever solto, colar do WhatsApp, com erro e tudo. Eu organizo.</small></div>
        <div class="leg-erro" role="alert" hidden></div>
        <button class="btn btn-primary leg-gerar" type="button"><span><svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 1.6 5.4L19 10l-5.4 1.6L12 17l-1.6-5.4L5 10l5.4-1.6L12 3Z"/><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z"/></svg> Gerar legenda</span></button>
        <div class="leg-res" hidden>
          <div class="leg-res-tit"><b>Sua legenda</b><small>pode editar antes de copiar</small></div>
          <textarea class="leg-saida" aria-label="Legenda gerada"></textarea>
          <div class="leg-acoes"><button class="btn btn-primary" type="button" data-a="copiar"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg> Copiar</button><button class="btn" type="button" data-a="outra"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.6 9a7 7 0 0 1 11.6-2L20 12M4 12l2.8 5a7 7 0 0 0 11.6-2"/></svg> Gerar outra</button><button class="btn leg-excluir" type="button" data-a="excluir"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2m3 0-.8 14H5.8L5 6m4 4v6m6-6v6"/></svg> Excluir legenda</button></div>
        </div>
      </div>
    </div>`;
  document.body.appendChild(el); document.body.classList.add("leg-aberto");

  const q = (s) => el.querySelector(s);
  const nome = q("#legNome"), vers = q("#legVers"), ctx = q("#legCtx"), saida = q(".leg-saida"), res = q(".leg-res"), erro = q(".leg-erro"), gerar = q(".leg-gerar");
  const fechar = () => { el.remove(); document.body.classList.remove("leg-aberto"); document.removeEventListener("keydown", tecla); };
  const tecla = (e) => { if (e.key === "Escape") fechar(); };
  document.addEventListener("keydown", tecla);
  el.addEventListener("click", (e) => { if (e.target === el) fechar(); });
  q(".leg-x").addEventListener("click", fechar);

  const emoji = () => { q("#legEmoji").textContent = nome.value.trim() ? emojiParaCulto(nome.value) : ""; };
  const ajustar = () => { saida.style.height = "auto"; saida.style.height = Math.min(saida.scrollHeight + 4, window.innerHeight * 0.5) + "px"; };
  const guardar = () => { try { localStorage.setItem(chave, JSON.stringify({ nome: nome.value, versiculo: vers.value, contexto: ctx.value, resultado: saida.value })); } catch (e) {} };
  const mostrarErro = (t) => { erro.hidden = !t; erro.textContent = t || ""; };
  nome.addEventListener("input", () => { emoji(); guardar(); }); vers.addEventListener("input", guardar); ctx.addEventListener("input", guardar);
  saida.addEventListener("input", () => { ajustar(); guardar(); });
  emoji();
  if (salvo.resultado) { saida.value = salvo.resultado; res.hidden = false; requestAnimationFrame(ajustar); gerar.querySelector("span").innerHTML = '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 1.6 5.4L19 10l-5.4 1.6L12 17l-1.6-5.4L5 10l5.4-1.6L12 3Z"/><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z"/></svg> Gerar de novo'; }
  else setTimeout(() => ctx.focus({ preventScroll: true }), 250);

  async function criar(variar) {
    mostrarErro("");
    if (!nome.value.trim() && !ctx.value.trim() && !culto.tema && !vers.value.trim()) return mostrarErro("Escreva o que aconteceu no culto para gerar a legenda.");
    const botoes = [gerar, ...el.querySelectorAll("[data-a]")], textoOriginal = gerar.querySelector("span").textContent;
    botoes.forEach((b) => (b.disabled = true)); gerar.querySelector("span").innerHTML = '<span class="leg-spin"></span> Pensando…';
    try {
      const prompt = montarPromptLegenda({ nome: nome.value, tema: culto.tema || "", versiculo: vers.value, pregador: culto.pregador || "", observacoes: culto.eventoParte || "", contexto: ctx.value, anterior: variar ? saida.value : "" });
      saida.value = await gerarLegendaIA(prompt);
      res.hidden = false; ajustar(); guardar(); gerar.querySelector("span").innerHTML = '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 1.6 5.4L19 10l-5.4 1.6L12 17l-1.6-5.4L5 10l5.4-1.6L12 3Z"/><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z"/></svg> Gerar de novo';
      res.scrollIntoView({ behavior: "smooth", block: "nearest" });
    } catch (e) { mostrarErro(e.message); gerar.querySelector("span").textContent = textoOriginal; }
    finally { botoes.forEach((b) => (b.disabled = false)); }
  }
  gerar.addEventListener("click", () => criar(!!saida.value.trim()));
  q('[data-a="outra"]').addEventListener("click", () => criar(true));
  function confirmarExclusao() {
    if (q(".leg-confirmar")) return;
    const confirmacao = document.createElement("div");
    confirmacao.className = "leg-confirmar";
    confirmacao.innerHTML = `
      <div class="leg-confirmar-card" role="alertdialog" aria-modal="true" aria-labelledby="legConfirmarTitulo" aria-describedby="legConfirmarTexto">
        <div class="leg-confirmar-icone" aria-hidden="true"><svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2m3 0-.8 14H5.8L5 6m4 4v6m6-6v6"/></svg></div>
        <b id="legConfirmarTitulo">Excluir esta legenda?</b>
        <p id="legConfirmarTexto">A legenda gerada será apagada, mas o nome do culto, o versículo e suas anotações continuarão salvos.</p>
        <div class="leg-confirmar-acoes"><button type="button" class="leg-confirmar-cancelar">Cancelar</button><button type="button" class="leg-confirmar-ok">Excluir legenda</button></div>
      </div>`;
    el.appendChild(confirmacao);
    const cancelar = confirmacao.querySelector(".leg-confirmar-cancelar");
    const excluir = confirmacao.querySelector(".leg-confirmar-ok");
    const fecharConfirmacao = () => confirmacao.remove();
    cancelar.addEventListener("click", fecharConfirmacao);
    confirmacao.addEventListener("click", (e) => { if (e.target === confirmacao) fecharConfirmacao(); });
    excluir.addEventListener("click", () => {
      saida.value = "";
      res.hidden = true;
      guardar();
      gerar.querySelector("span").innerHTML = '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 1.6 5.4L19 10l-5.4 1.6L12 17l-1.6-5.4L5 10l5.4-1.6L12 3Z"/><path d="m19 15 .8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15Z"/></svg> Gerar legenda';
      mostrarErro("");
      fecharConfirmacao();
    });
    cancelar.focus({ preventScroll: true });
  }
  q('[data-a="excluir"]').addEventListener("click", () => {
    if (!saida.value.trim()) return;
    confirmarExclusao();
  });
  q('[data-a="copiar"]').addEventListener("click", async (e) => {
    const b = e.currentTarget, antes = b.textContent;
    b.textContent = (await copiarTexto(saida.value)) ? "✓ Copiado!" : "Não consegui copiar";
    setTimeout(() => { b.textContent = antes; }, 1800);
  });
}
