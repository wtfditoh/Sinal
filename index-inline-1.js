
  // Checa manutenção antes de mostrar o login
  import { db } from "./firebase-config.js";
  import { doc, getDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

  try {
    const snap = await getDoc(doc(db, "configuracoes", "app"));
   if (snap.exists() && snap.data().modoManutencao === "on") {
      window.location.href = "manutencao.html";
    }
  } catch (e) {
    console.warn("Não foi possível verificar manutenção:", e);
  }
