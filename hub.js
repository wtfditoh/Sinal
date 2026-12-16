// Páginas "hub" (Criar e Equipe): só exigem login e mostram o perfil.
import { exigirLogin, sair } from "./auth.js";
import { initPerfil } from "./perfil.js";
import { aplicarModoVisitante } from "./visitante.js";

document.getElementById("logoutBtn").addEventListener("click", sair);
exigirLogin((usuario) => {
  initPerfil(usuario);
  aplicarModoVisitante(usuario);
  const admin = document.getElementById("cardAdmin");
  if (admin && usuario.papel === "admin") admin.style.display = "flex";
  const diario = document.getElementById("cardDiario");
  if (diario && usuario.papel === "admin") diario.style.display = "flex";
  const vis = document.getElementById("cardVisitantes");
  if (vis && usuario.papel === "admin") vis.style.display = "flex";
  const controle = document.getElementById("cardControle");
  if (controle && usuario.papel === "admin") controle.style.display = "flex";
});
