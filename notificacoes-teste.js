import { auth } from "./firebase-config.js";
import { exigirLogin } from "./auth.js";
import { chamarFuncao } from "./api.js";
import { registrarTokenNotificacao } from "./notificacoes.js";

const $ = (id) => document.getElementById(id);
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const card = (estado, ico, titulo, texto, extra = "") => `<div class="item ${estado}"><span class="ico">${ico}</span><div><b>${titulo}</b><p>${texto}</p>${extra}</div></div>`;

async function checar() {
  const itens = [];
  const brave = !!(navigator.brave && (await navigator.brave.isBrave().catch(() => false)));
  const instalado = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  itens.push(card(brave ? "aviso" : "ok", brave ? "🦁" : "🌐", "Navegador",
    brave ? "Você está no <b>Brave</b>. Ele bloqueia notificações por padrão: ligue \"Usar serviços do Google para mensagens push\" em <b>brave://settings/privacy</b>, ou use o Chrome."
          : `${instalado ? "App instalado na tela inicial." : "Aberto no navegador."} Tudo certo por aqui.`));

  const suporta = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  itens.push(card(suporta ? "ok" : "erro", suporta ? "✅" : "❌", "Suporte a notificações", suporta ? "Este navegador sabe receber notificações." : "Este navegador não recebe notificações. No iPhone, instale o app na tela inicial primeiro."));

  let perm = suporta ? Notification.permission : "denied";
  const textoPerm = { granted: "Permitido.", denied: "Bloqueado. Abra as configurações do site/app e permita Notificações.", default: "Ainda não permitido." }[perm];
  itens.push(card(perm === "granted" ? "ok" : perm === "denied" ? "erro" : "aviso", perm === "granted" ? "✅" : "🔕", "Permissão", textoPerm,
    perm === "default" ? '<button class="btn btn-primary" id="permitir" type="button">Permitir notificações</button>' : ""));

  let token = null;
  if (perm === "granted") {
    token = await registrarTokenNotificacao(auth.currentUser).catch(() => null);
    itens.push(card(token ? "ok" : "erro", token ? "✅" : "❌", "Este aparelho está registrado", token ? "O SINAL sabe para onde enviar os avisos." : "Não consegui registrar este aparelho. Recarregue a página e tente de novo."));
  }
  $("itens").innerHTML = itens.join("");
  $("enviar").disabled = !token;
  $("permitir")?.addEventListener("click", async () => { await Notification.requestPermission(); checar(); });
}

$("enviar").addEventListener("click", async () => {
  const b = $("enviar"); b.disabled = true; b.textContent = "Enviando…"; $("resultado").innerHTML = "";
  try {
    const r = await chamarFuncao("testar-push", {}); const d = await r.json();
    if (!r.ok) throw new Error(d.erro || "Falhou");
    let html;
    if (!d.aparelhos) html = card("erro", "❌", "Nenhum aparelho registrado", "Permita as notificações acima e tente de novo.");
    else if (d.enviados) html = card("ok", "📨", "Teste enviado", `Mandei para <b>${d.enviados}</b> de ${d.aparelhos} aparelho(s) seu(s). Deve aparecer em poucos segundos. Se não aparecer, veja as dicas abaixo.`);
    else html = card("erro", "⚠️", "O envio falhou", `${esc([...new Set(d.motivos)].join(", "))}. ${d.removidos ? "O registro tinha expirado e foi limpo: recarregue esta página para registrar de novo." : ""}`);
    $("resultado").innerHTML = html;
  } catch (e) { $("resultado").innerHTML = card("erro", "❌", "Não consegui enviar", esc(e.message)); }
  finally { b.disabled = false; b.textContent = "🔔 Enviar notificação de teste"; }
});

exigirLogin(() => checar());
