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
    $("main").innerHTML = `<button>➕ Fazer um pedido</button><div class="card"><b>📲 Líder, baixe o app para acompanhar</b><p>Com sua conta, você vê as respostas e também manda fotos.</p><a href="/lider.html">Baixar o app</a></div>`;
    $("main").querySelector("button").onclick = abrir;
  }
  inicio();
}
