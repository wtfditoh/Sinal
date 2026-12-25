import { db, doc, getDoc, $, formulario } from "./dep.js";
const slug = decodeURIComponent(location.pathname.split("/").filter(Boolean).pop() || "");
const s = await getDoc(doc(db, "departamentos", slug)).catch(() => null);
const d = s?.data();
if (!d?.ativo) $("#nome").textContent = "Departamento indisponível";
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
