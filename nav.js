// Menu inferior único do app (todas as páginas usam este arquivo).
// Início · Cultos · Escala · Criar · Equipe
const ICONES = {
  inicio: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
  cultos: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M9 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-3"/><path d="M9 12h6"/><path d="M9 16h6"/>',
  escala: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  criar:  '<path d="M12 2l2.4 7.2H22l-6 4.4 2.3 7.1-6.3-4.4-6.3 4.4 2.3-7.1-6-4.4h7.6z"/>',
  equipe: '<circle cx="9" cy="8" r="3.5"/><path d="M2 21v-1a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v1"/><circle cx="18" cy="9" r="2.5"/><path d="M18 14a4.5 4.5 0 0 1 4 4.5V20"/>'
};

const ABAS = [
  { id: "inicio", nome: "Início", href: "inicio.html",    paginas: ["inicio.html"] },
  { id: "cultos", nome: "Cultos", href: "dashboard.html", paginas: ["dashboard.html", "checklist.html"] },
  { id: "escala", nome: "Escala", href: "escala.html",    paginas: ["escala.html"], dot: "dotEscala" },
  { id: "criar",  nome: "Criar",  href: "criar.html",     paginas: ["criar.html", "cartazes.html", "estudio.html"], dot: "dotCartazes" },
  { id: "equipe", nome: "Equipe", href: "equipe.html",    paginas: ["equipe.html", "metricas.html", "logos.html", "biblioteca.html", "eventos.html", "comunidade.html"] }
];

function montarNav() {
  if (document.querySelector(".bottom-nav")) return;
  const atual = (location.pathname.split("/").pop() || "index.html").toLowerCase();
  const nav = document.createElement("div");
  nav.className = "bottom-nav";
  nav.innerHTML = `<div class="bottom-nav-inner">` + ABAS.map((a) => `
    <a href="${a.href}" class="nav-item ${a.paginas.includes(atual) ? "active" : ""}">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONES[a.id]}</svg> ${a.nome}
      ${a.dot ? `<span class="notif-dot" id="${a.dot}"></span>` : ""}
    </a>`).join("") + `</div>`;
  const shell = document.querySelector(".app-shell") || document.body;
  shell.appendChild(nav);
}

montarNav();

// Modo offline: guarda o app no aparelho (sw.js). Dados do Firestore ficam em cache local (firebase-config.js).
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}
export { montarNav };
