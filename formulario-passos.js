// Formulário do líder em passos (uma pergunta por tela). Não mexe no envio: isso continua no formulario.js.
const passos = [...document.querySelectorAll("#formResposta .passo")];
const barra = document.getElementById("progressoBarra");
const texto = document.getElementById("progressoTexto");
const btnVoltar = document.getElementById("btnVoltar");
const btnProximo = document.getElementById("btnProximo");
const barraBotoes = document.getElementById("barraBotoes");
const pct = document.getElementById("progressoPct");
const marcos = [...document.querySelectorAll("#listaPassos li")];
const aviso = document.getElementById("avisoNome");
let atual = 0;

const CAMPOS = [
  ["Seu nome", "rNome"], ["Quem vai pregar", "rPregador"], ["Tema", "rTema"],
  ["Versículo", "rVersiculo"], ["Algo especial", "rEventoParte"]
];

function passoVazio(i) {
  const p = passos[i];
  const campo = p.querySelector("input[type=text], textarea");
  if (campo) return !campo.value.trim();
  const area = p.querySelector(".upload-area");
  return area ? !area.classList.contains("tem-foto") : false;
}
function enviandoFoto() {
  return passos[atual].querySelector(".upload-titulo")?.textContent.includes("Enviando");
}

function ir(i) {
  atual = Math.max(0, Math.min(passos.length - 1, i));
  passos.forEach((p, n) => p.classList.toggle("ativo", n === atual));
  texto.textContent = `Passo ${atual + 1} de ${passos.length}`;
  const progresso = Math.round(((atual + 1) / passos.length) * 100);
  barra.style.width = `${progresso}%`;
  if (pct) pct.textContent = `${progresso}%`;
  marcos.forEach((li, n) => {
    li.classList.toggle("current", n === atual);
    li.classList.toggle("done", n < atual);
    if (n === atual) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
  });
  btnVoltar.style.display = atual === 0 ? "none" : "";
  btnVoltar.textContent = "Voltar";
  const ultimo = atual === passos.length - 1;
  barraBotoes.style.display = ultimo ? "none" : "flex";
  if (ultimo) montarResumo();
  atualizarBotao();
  window.scrollTo({ top: 0, behavior: "smooth" });
  // Focus the question without opening the mobile keyboard automatically.
  const pergunta = passos[atual].querySelector(".pergunta");
  if (pergunta) setTimeout(() => pergunta.focus({ preventScroll: true }), 80);
}

function atualizarBotao() {
  const obrigatorio = passos[atual].dataset.obrigatorio === "1";
  const vazio = passoVazio(atual);
  if (!obrigatorio && vazio) { btnProximo.textContent = "Pular"; btnProximo.classList.add("pular"); }
  else { btnProximo.textContent = "Próximo"; btnProximo.classList.remove("pular"); }
  btnProximo.disabled = !!enviandoFoto();
  const campoAtual = passos[atual].querySelector("input[type=text], textarea");
  if (campoAtual) campoAtual.setAttribute("aria-invalid", "false");
}

function avancar() {
  if (passos[atual].dataset.obrigatorio === "1" && passoVazio(atual)) {
    aviso.style.display = "block";
    document.getElementById("rNome").setAttribute("aria-invalid", "true");
    document.getElementById("rNome").focus();
    return;
  }
  aviso.style.display = "none";
  ir(atual + 1);
}

function montarResumo() {
  const linhas = CAMPOS.map(([rotulo, id], n) => {
    const v = document.getElementById(id).value.trim();
    const passoIdx = passos.findIndex((p) => p.contains(document.getElementById(id)));
    return item(rotulo, v, passoIdx);
  });
  linhas.splice(4, 0,
    item("Foto de quem vai pregar", document.getElementById("uploadAreaPregador").classList.contains("tem-foto") ? "✅ Foto escolhida" : "", 4),
    item("Foto do louvor", document.getElementById("uploadAreaLouvor").classList.contains("tem-foto") ? "✅ Foto escolhida" : "", 5));
  document.getElementById("resumo").innerHTML = linhas.join("");
  document.querySelectorAll("[data-corrigir]").forEach((b) => b.addEventListener("click", () => ir(+b.dataset.corrigir)));
}
function item(rotulo, valor, passoIdx) {
  const div = document.createElement("div"); div.textContent = valor; // escapa HTML
  return `<div class="resumo-item">
    <div class="resumo-rotulo">${rotulo}</div>
    <div class="resumo-valor ${valor ? "" : "vazio"}">${valor ? div.innerHTML : "não informado"}</div>
    <button type="button" class="resumo-editar" data-corrigir="${passoIdx}">Corrigir</button>
  </div>`;
}

btnProximo.addEventListener("click", avancar);
btnVoltar.addEventListener("click", () => ir(atual - 1));
document.getElementById("formResposta").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.tagName === "INPUT") { e.preventDefault(); avancar(); }
});
document.getElementById("formResposta").addEventListener("input", atualizarBotao);
// fotos mudam o texto da área sem disparar "input": observa
document.querySelectorAll(".upload-area").forEach((a) =>
  new MutationObserver(atualizarBotao).observe(a, { subtree: true, childList: true, characterData: true, attributes: true }));

document.getElementById("btnLetra").addEventListener("click", (e) => {
  const on = document.body.classList.toggle("letra-grande");
  e.currentTarget.setAttribute("aria-pressed", on);
  e.currentTarget.textContent = on ? "Aa  Letra normal" : "Aa  Letra maior";
});

ir(0);
