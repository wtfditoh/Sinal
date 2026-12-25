import { db, doc, getDoc, $, formulario } from "./dep.js";
const slug = decodeURIComponent(location.pathname.split("/").filter(Boolean).pop() || "");
const s = await getDoc(doc(db, "departamentos", slug)).catch((e) => ({ erro: e.code }));
const d = s?.data();
if (!d?.ativo) {
  $("#nome").textContent = s.erro ? "Não foi possível carregar" : d ? "Departamento desativado" : "Link não encontrado";
  $("main").innerHTML = `<div class="card">${s.erro === "permission-denied" ? "Equipe de Mídia: publiquem o arquivo firestore.rules novo no Firebase." : s.erro ? "Confira a internet e abra o link de novo." : "Peça um link atualizado à equipe de Mídia."}</div>`;
}
else {
  $("#nome").textContent = d.nome;
  document.documentElement.style.setProperty("--cor", d.cor);
  const abrir = () => formulario($("main"), slug, false, inicio);
  function inicio() {
    $("main").innerHTML = `<section class="ini-hero"><span class="proximo-culto-label">${d.nome.replace(/</g, "")}</span><div class="proximo-culto-nome">Precisa de arte, foto ou vídeo?</div><div class="proximo-culto-sub">Faça seu pedido em poucos passos.</div><button>Fazer um pedido</button></section><div class="card"><b>É líder? Acompanhe pelo app</b><p>Veja as respostas e mande fotos.</p><a class="botao" href="/lider.html">Abrir área da liderança</a></div>`;
    $("main").querySelector("button").onclick = abrir;
  }
  inicio();
}
