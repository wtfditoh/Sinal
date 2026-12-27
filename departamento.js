// Página pública de um departamento (link que o departamento compartilha): qualquer pessoa pede à Mídia.
import { db, doc, getDoc, collection, query, where, onSnapshot, $, esc, aplicarCores, formulario, toast } from "./dep.js";

const slug = decodeURIComponent(location.pathname.split("/").filter(Boolean).pop() || "").replace(/\.html$/, "").toLowerCase();

function erro(emoji, titulo, texto, tentar) {
  $("#carregando").hidden = true; $("#pagina").hidden = true; $("#erro").hidden = false;
  $("#erroEmoji").textContent = emoji; $("#erroTitulo").textContent = titulo; $("#erroTexto").textContent = texto;
  const b = $("#erroBotao"); b.hidden = !tentar; b.onclick = () => location.reload();
}

async function abrir() {
  if (!/^[a-z0-9-]{2,40}$/.test(slug)) return erro("🔗", "Link incompleto", "Peça para o seu departamento mandar o link de novo.");
  let d;
  try { d = (await getDoc(doc(db, "departamentos", slug))).data(); }
  catch (e) { return erro("📶", "Não foi possível abrir", "Confira a internet e tente de novo.", true); }
  if (!d || d.ativo === false) return erro("🔗", "Link indisponível", "Esse departamento não está recebendo pedidos agora. Fale com a Equipe de Mídia.");

  aplicarCores(d); document.title = `${d.nome} · Pedido para a Mídia`;
  const logo = d.logo && /^https:\/\//.test(d.logo) ? `<img src="${esc(d.logo)}" alt="">` : esc((d.nome || "?").trim().charAt(0).toUpperCase());
  $("#hero").innerHTML = `<div class="dp-top"><span class="dp-avatar ${d.logo && /^https:\/\//.test(d.logo) ? "dp-dept-logo-avatar" : ""}">${logo}</span><div class="dp-quem"><b>${esc(d.nome)}</b><small>Equipe de Mídia</small></div></div><h1>Precisa de arte, foto ou vídeo?</h1><p>Faça o seu pedido em poucos passos. A Mídia responde por aqui.</p><button class="dp-btn claro" id="pedir">＋ Fazer um pedido</button>`;
  $("#corpo").innerHTML = `
    <div class="dp-card"><h2>Como funciona</h2><ol style="margin:12px 0 0;padding:0;list-style:none;display:grid;gap:14px">
      <li style="display:flex;gap:12px"><span class="dp-ico" style="width:40px;height:40px;flex:none;font-size:1.1rem">1</span><span><b>Você faz o pedido</b><br><small style="color:var(--dim)">Escolhe o que precisa e conta os detalhes.</small></span></li>
      <li style="display:flex;gap:12px"><span class="dp-ico" style="width:40px;height:40px;flex:none;font-size:1.1rem">2</span><span><b>A Mídia recebe na hora</b><br><small style="color:var(--dim)">A equipe vê, produz e responde.</small></span></li>
      <li style="display:flex;gap:12px"><span class="dp-ico" style="width:40px;height:40px;flex:none;font-size:1.1rem">3</span><span><b>Você recebe o material</b><br><small style="color:var(--dim)">Pronto para divulgar.</small></span></li></ol></div>
    <div class="dp-card"><h2>📲 É líder deste departamento?</h2><p>Use o app do líder para acompanhar os pedidos e conversar com a Mídia.</p><a class="dp-btn sec" href="/lider.html" style="margin-top:12px">Abrir o app do líder</a></div>
    <section class="dp-card dp-public-updates" id="muralPublico" hidden><h2>📣 Avisos do departamento</h2><div id="listaAvisosPublicos"></div></section>
    <section class="dp-card dp-public-updates" id="agendaPublica" hidden><h2>📅 Próximas programações</h2><div id="listaProgramacoesPublicas"></div></section>
    <p style="text-align:center;font-size:.8rem;color:var(--faint);margin:2px 0">Feito com ❤️ pelo SINAL</p>`;
  $("#carregando").hidden = true; $("#erro").hidden = true; $("#pagina").hidden = false;
  onSnapshot(query(collection(db, "comunicadosDept"), where("dep", "==", slug), where("publicado", "==", true)), (snap) => {
    const itens = snap.docs.map((x) => ({ id: x.id, ...x.data() })).filter((x) => x.ativo !== false && x.publicado === true).sort((a,b) => (b.criadoEm?.seconds || 0) - (a.criadoEm?.seconds || 0));
    $("#muralPublico").hidden = !itens.length;
    $("#listaAvisosPublicos").innerHTML = itens.map((x) => `<article class="dp-public-update"><b>${esc(x.titulo)}</b><p>${esc(x.texto)}</p><small>${esc(x.autorNome || "Liderança")}</small></article>`).join("");
  }, () => {});
  onSnapshot(query(collection(db, "programacoesDept"), where("dep", "==", slug), where("publicado", "==", true)), (snap) => {
    const hoje = new Date(); hoje.setHours(0,0,0,0);
    const itens = snap.docs.map((x) => ({ id: x.id, ...x.data() })).filter((x) => x.publicado === true && x.data?.toDate && x.data.toDate() >= hoje).sort((a,b) => a.data.toMillis() - b.data.toMillis());
    $("#agendaPublica").hidden = !itens.length;
    $("#listaProgramacoesPublicas").innerHTML = itens.map((x) => `<article class="dp-public-update"><b>${esc(x.titulo)}</b><p>${x.data.toDate().toLocaleDateString("pt-BR",{weekday:"long",day:"2-digit",month:"long"})}${x.hora ? ` · ${esc(x.hora)}` : ""}${x.local ? ` · ${esc(x.local)}` : ""}</p>${x.detalhes ? `<small>${esc(x.detalhes)}</small>` : ""}</article>`).join("");
  }, () => {});
  $("#pedir").onclick = () => formulario(slug, false, (enviado) => { if (enviado) toast("Pedido enviado! A Mídia já foi avisada."); });
}
abrir();
