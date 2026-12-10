// Campos que aceitam link de imagem ganham um botão "Enviar imagem":
// a pessoa escolhe a foto no celular, ela sobe sozinha e o link entra no campo.
// Uso: <input data-aceita-imagem ...> e <script type="module" src="campo-imagem.js">.
import { uploadImagemSinal } from "./imgbb-upload.js";

function montar(input) {
  if (input.dataset.imagemPronto) return;
  input.dataset.imagemPronto = "1";

  const caixa = document.createElement("div");
  caixa.className = "campo-imagem";
  caixa.innerHTML = `
    <label class="campo-imagem-btn"><span>📷 Enviar imagem do celular</span><input type="file" accept="image/*" hidden></label>
    <span class="campo-imagem-status" role="status"></span>
    <img class="campo-imagem-previa" alt="" hidden>`;
  input.insertAdjacentElement("afterend", caixa);

  const arquivo = caixa.querySelector("input[type=file]");
  const status = caixa.querySelector(".campo-imagem-status");
  const previa = caixa.querySelector(".campo-imagem-previa");
  const texto = caixa.querySelector(".campo-imagem-btn span");

  const mostrarPrevia = () => {
    const v = input.value.trim();
    const ehImagem = /^https?:\/\//i.test(v) && /\.(png|jpe?g|webp|gif|avif)(\?|$)/i.test(v) || /i\.ibb\.co/.test(v);
    previa.hidden = !ehImagem;
    if (ehImagem) previa.src = v;
  };
  input.addEventListener("input", mostrarPrevia);

  arquivo.addEventListener("change", async () => {
    const f = arquivo.files[0];
    if (!f) return;
    status.textContent = "Enviando…";
    status.className = "campo-imagem-status";
    texto.textContent = "⏳ Enviando…";
    try {
      const dados = await uploadImagemSinal(f);
      input.value = dados.data.url;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
      status.textContent = "✓ Imagem enviada e link preenchido";
      status.classList.add("ok");
      texto.textContent = "📷 Trocar imagem";
    } catch (e) {
      status.textContent = e?.message || "Não foi possível enviar a imagem.";
      status.classList.add("erro");
      texto.textContent = "📷 Tentar de novo";
    } finally { arquivo.value = ""; }
  });
  mostrarPrevia();
}

export function ativarCamposImagem(raiz = document) { raiz.querySelectorAll("input[data-aceita-imagem]").forEach(montar); }
ativarCamposImagem();
new MutationObserver(() => ativarCamposImagem()).observe(document.body, { childList: true, subtree: true });
