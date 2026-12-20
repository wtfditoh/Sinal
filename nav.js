// Navegação compartilhada do SINAL: dock inferior + menu lateral global.
const ICONES = {
  inicio: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
  cultos: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M9 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-3"/><path d="M9 12h6M9 16h6"/>',
  escala: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  criar: '<path d="M12 5v14M5 12h14"/>',
  eventos: '<path d="M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.3 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z"/>',
  comunidade: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  biblioteca: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="M21 15l-5-5-9 11"/>',
  metricas: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  tv: '<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
  diario: '<rect x="2" y="6" width="20" height="13" rx="3"/><path d="M2 10h20M16 15h2"/>',
  visitantes: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/>',
  controle: '<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
  admin: '<path d="M12 2l8 4v6c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6z"/>'
};

const ABAS = [
  { id: 'inicio', nome: 'Início', href: 'inicio.html', paginas: ['inicio.html'] },
  { id: 'cultos', nome: 'Cultos', href: 'dashboard.html', paginas: ['dashboard.html', 'checklist.html'] },
  { id: 'criar', nome: 'Criar', href: 'criar.html', paginas: ['criar.html', 'cartazes.html', 'estudio.html'], dot: 'dotCartazes', destaque: true },
  { id: 'escala', nome: 'Escala', href: 'escala.html', paginas: ['escala.html'], dot: 'dotEscala' },
  { id: 'eventos', nome: 'Eventos', href: 'eventos.html', paginas: ['eventos.html', 'cantinas.html'] }
];

const RECURSOS = [
  { id: 'comunidade', nome: 'Comunidade', desc: 'Mural e comunicação da equipe', href: 'comunidade.html', icon: 'comunidade', paginas: ['comunidade.html'] },
  { id: 'biblioteca', nome: 'Biblioteca', desc: 'Logos, senhas e mídias', href: 'logos.html', icon: 'biblioteca', paginas: ['logos.html', 'biblioteca.html'] },
  { id: 'metricas', nome: 'Métricas', desc: 'Presença e participação', href: 'metricas.html', icon: 'metricas', paginas: ['metricas.html'] },
  { id: 'tv', nome: 'Telão', desc: 'Apresentação e conteúdo no telão', href: 'telao.html', icon: 'tv', paginas: ['telao.html'] },
  { id: 'controle', nome: 'Controle do telão', desc: 'Comandar a apresentação ao vivo', href: 'controle.html', icon: 'controle', paginas: ['controle.html'] },
  { id: 'visitantes', nome: 'Visitantes', desc: 'Acompanhar pedidos de visita', href: 'visitantes.html', icon: 'visitantes', paginas: ['visitantes.html'] },
  { id: 'diario', nome: 'Diário', desc: 'Anotações e registros pessoais', href: 'diario.html', icon: 'diario', paginas: ['diario.html'] },
  { id: 'admin', nome: 'Painel admin', desc: 'Gerenciamento e configurações', href: 'admin.html', icon: 'admin', paginas: ['admin.html'] }
];

function svg(icon, size = 21) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONES[icon] || ''}</svg>`;
}

function montarMenuLateral(atual) {
  if (document.querySelector('.sinal-drawer')) return;
  const topbar = document.querySelector('.topbar, .linha-topo');
  if (!topbar) return;

  topbar.classList.add('has-global-menu');

  const toggle = document.createElement('button');
  toggle.className = 'menu-toggle';
  toggle.type = 'button';
  toggle.setAttribute('aria-label', 'Abrir menu');
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-controls', 'sinalDrawer');
  toggle.innerHTML = '<span></span><span></span>';
  document.body.appendChild(toggle);
  function posicionarToggle() {
    const r = topbar.getBoundingClientRect();
    toggle.style.top = `${Math.max(8, r.top + (r.height - 44) / 2)}px`;
    toggle.style.left = `${Math.max(12, r.left + 16)}px`;
  }
  posicionarToggle();
  window.addEventListener('resize', posicionarToggle, { passive: true });
  window.addEventListener('scroll', posicionarToggle, { passive: true });

  const overlay = document.createElement('div');
  overlay.className = 'sinal-drawer-overlay';
  overlay.hidden = true;
  overlay.innerHTML = `
    <aside class="sinal-drawer" id="sinalDrawer" aria-label="Menu principal" aria-hidden="true">
      <div class="drawer-top">
        <div class="drawer-brand"><img class="drawer-brand-logo" src="logo-sinal-roxo.svg" alt=""><div><b>SINAL</b><small>IEADERN Parque Verde</small></div></div>
      </div>
      <div class="drawer-eyebrow">NAVEGAÇÃO</div>
      <nav class="drawer-links" aria-label="Páginas principais">${ABAS.map(a => `<a class="drawer-link ${a.paginas.includes(atual) ? 'active' : ''}" href="${a.href}" ${a.paginas.includes(atual) ? 'aria-current="page"' : ''}>${svg(a.id)}<span>${a.nome}</span>${a.paginas.includes(atual) ? '<i></i>' : ''}</a>`).join('')}</nav>
      <div class="drawer-divider"></div>
      <div class="drawer-eyebrow">FERRAMENTAS</div>
      <nav class="drawer-links drawer-recursos" aria-label="Recursos da equipe">${RECURSOS.map(a => `<a class="drawer-link drawer-link-detail ${a.paginas.includes(atual) ? 'active' : ''}" href="${a.href}" ${a.external ? 'target="_blank" rel="noopener"' : ''} ${a.paginas.includes(atual) ? 'aria-current="page"' : ''}>${svg(a.icon)}<span><b>${a.nome}</b><small>${a.desc}</small></span>${a.paginas.includes(atual) ? '<i></i>' : ''}</a>`).join('')}</nav>
      <div class="drawer-footer"><span class="drawer-footer-dot"></span> IEADERN Parque Verde</div>
    </aside>`;
  document.body.appendChild(overlay);

  const drawer = overlay.querySelector('.sinal-drawer');
  function abrir() {
    overlay.hidden = false;
    requestAnimationFrame(() => overlay.classList.add('open'));
    drawer.setAttribute('aria-hidden', 'false');
    toggle.classList.add('is-open');
    toggle.setAttribute('aria-expanded', 'true');
    toggle.setAttribute('aria-label', 'Fechar menu');
    document.body.classList.add('drawer-aberto');
    toggle.focus();
  }
  function fechar() {
    overlay.classList.remove('open');
    drawer.setAttribute('aria-hidden', 'true');
    toggle.classList.remove('is-open');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', 'Abrir menu');
    document.body.classList.remove('drawer-aberto');
    window.setTimeout(() => { if (!overlay.classList.contains('open')) overlay.hidden = true; }, 260);
    toggle.focus();
  }
  toggle.addEventListener('click', () => toggle.getAttribute('aria-expanded') === 'true' ? fechar() : abrir());
  overlay.addEventListener('click', e => { if (e.target === overlay) fechar(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !overlay.hidden) fechar(); });
  overlay.querySelectorAll('a').forEach(a => a.addEventListener('click', () => { document.body.classList.remove('drawer-aberto'); }));
}

function montarNav() {
  const atual = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
  montarMenuLateral(atual);
  if (document.querySelector('.bottom-nav')) return;
  const nav = document.createElement('nav');
  nav.className = 'bottom-nav';
  nav.setAttribute('aria-label', 'Navegação rápida');
  nav.innerHTML = '<div class="bottom-nav-inner">' + ABAS.map(a => {
    const ativo = a.paginas.includes(atual);
    return `<a href="${a.href}" class="nav-item ${ativo ? 'active' : ''} ${a.destaque ? 'nav-criar' : ''}" ${ativo ? 'aria-current="page"' : ''} aria-label="${a.nome}">${svg(a.id, 22)}<span class="nav-label">${a.nome}</span>${a.dot ? `<span class="notif-dot" id="${a.dot}"></span>` : ''}</a>`;
  }).join('') + '</div>';
  (document.querySelector('.app-shell') || document.body).appendChild(nav);

  let ultimo = window.scrollY, ticking = false;
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      const y = window.scrollY;
      nav.classList.toggle('nav-oculta', y > ultimo && y > 140);
      ultimo = y; ticking = false;
    });
  }, { passive: true });
}

montarNav();
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
export { montarNav };
