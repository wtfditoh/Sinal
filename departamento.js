import { db, doc, getDoc, $, formulario, esc, aplicarCores } from "./dep.js";
const slug = decodeURIComponent(location.pathname.split("/").filter(Boolean).pop() || "");
const s = await getDoc(doc(db, "departamentos", slug)).catch((e) => ({ erro: e.code }));
const d = s?.data();
if (!d?.ativo) {
  $("#nome").textContent = s.erro ? "Não foi possível carregar" : d ? "Departamento desativado" : "Link não encontrado";
  $("main").innerHTML = `<div class="card">${s.erro === "permission-denied" ? "Equipe de Mídia: publiquem o arquivo firestore.rules novo no Firebase." : s.erro ? "Confira a internet e abra o link de novo." : "Peça um link atualizado à equipe de Mídia."}</div>`;
}
else {
  $("#nome").textContent = d.nome;
  aplicarCores(d);
  const main = $("main");
  const abrir = () => formulario(slug, true, () => inicio());
  function inicio() {
    const logo = d.logo && /^https:\/\//.test(d.logo) ? `<img class="dp-avatar-img" src="${esc(d.logo)}" alt="Logo de ${esc(d.nome)}">` : `<span class="dp-avatar-fallback">${esc((d.nome || "D").slice(0,1).toUpperCase())}</span>`;
    main.innerHTML = `<div class="dp-public-wrap">
      <section class="dp-public-hero">
        <div class="dp-public-brand">${logo}<div><span>IEADERN PARQUE VERDE</span><b>${esc(d.nome)}</b></div></div>
        <div class="dp-public-copy"><span class="dp-public-kicker">CENTRAL DE SOLICITAÇÕES</span><h2>Como podemos ajudar?</h2><p>Envie seu pedido para a equipe de Mídia. É simples, rápido e você pode acompanhar tudo pelo painel da liderança.</p></div>
        <button class="dp-btn dp-public-cta" id="fazerPedido" type="button">Fazer uma solicitação <span aria-hidden="true">→</span></button>
      </section>
      <section class="dp-public-info"><div class="dp-public-info-icon">✦</div><div><b>Seu pedido chega direto à Mídia</b><p>Informe o que precisa, envie referências e acompanhe o andamento com a equipe.</p></div></section>
      <section class="dp-public-login"><div><b>Você é líder deste departamento?</b><p>Acesse seu painel para acompanhar pedidos, conversar com a Mídia e fazer novas solicitações.</p></div><a class="dp-btn dp-btn-sec" href="/lider.html">Entrar na área do líder</a></section>
      <footer class="dp-public-footer">SINAL · Comunicação da IEADERN Parque Verde</footer>
    </div>`;
    $("#fazerPedido", main).onclick = abrir;
  }
  inicio();
}
