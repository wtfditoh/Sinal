
  import { db, auth } from "./firebase-config.js";
  import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
  import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

  document.getElementById("btnTentarNovamente").addEventListener("click", async () => {
    const btn = document.getElementById("btnTentarNovamente");
    btn.textContent = "Verificando...";
    btn.disabled = true;

    try {
      const snap = await getDoc(doc(db, "configuracoes", "app"));
      const emManutencao = snap.exists() && snap.data().modoManutencao === "on";

      if (emManutencao) {
        btn.textContent = "Ainda em manutenção...";
        setTimeout(() => {
          btn.textContent = "Tentar novamente";
          btn.disabled = false;
        }, 2000);
      } else {
        // Manutenção desativada! Verifica se está logado
        onAuthStateChanged(auth, (user) => {
          if (user) {
            window.location.href = "dashboard.html";
          } else {
            window.location.href = "index.html";
          }
        });
      }
    } catch (erro) {
      console.error("Erro ao verificar:", erro);
      btn.textContent = "Tentar novamente";
      btn.disabled = false;
    }
  });
