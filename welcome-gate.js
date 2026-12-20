// Primeira visita neste aparelho: mostra as boas-vindas antes do login.
// Depois de tocar em "Entrar", o login passa a abrir direto.
(function () {
  try {
    var q = new URLSearchParams(location.search);
    if (q.get("entrar") || q.get("bloqueado")) return;
    if (!localStorage.getItem("sinal_welcome")) location.replace("welcome.html");
  } catch (e) {}
})();
