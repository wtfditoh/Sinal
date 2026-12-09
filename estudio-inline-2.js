
  import { exigirLogin, sair } from "./auth.js";
  import { auth as _auth } from "./firebase-config.js";
  window.sinalToken = () => _auth.currentUser ? _auth.currentUser.getIdToken() : null;
  import { iniciarMenuMais } from "./menu-mais.js";

  // Exige login pra usar o Estúdio - se não tiver logado, manda pro login
  exigirLogin(() => {});

  document.getElementById("estudioSairBtn").addEventListener("click", sair);
  iniciarMenuMais();
