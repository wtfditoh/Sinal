/* Presentation and keyboard support only. No access to accounts or stored data. */
(() => {
  const set = (el, key, value) => {
    if (el.getAttribute(key) !== value) el.setAttribute(key, value);
  };
  function finishImage(img, failed = false) {
    const wrap = img.parentElement;
    if (!wrap) return;
    wrap.classList.remove('carregando');
    if (failed && img.classList.contains('avatar-img')) {
      const fallback = document.createElement('span');
      fallback.className = 'avatar-iniciais'; fallback.textContent = '?'; img.replaceWith(fallback);
    } else if (failed && wrap.matches('.cartaz-thumb,.galeria-thumb,.equipe-avatar')) {
      img.style.display = 'none';
      if (!wrap.querySelector('.image-fallback')) {
        const fallback = document.createElement('span'); fallback.className = 'image-fallback';
        fallback.textContent = 'Imagem indisponível'; wrap.appendChild(fallback);
      }
    }
  }
  document.addEventListener('load', event => { if (event.target instanceof HTMLImageElement) finishImage(event.target); }, true);
  document.addEventListener('error', event => { if (event.target instanceof HTMLImageElement) finishImage(event.target, true); }, true);
  let openDialog = null;
  let returnFocus = null;
  let scheduled = false;
  function refresh() {
    scheduled = false;
    document.querySelectorAll('.page-add[title]').forEach(button => {
      const label = button.querySelector('span');
      if (label && label.textContent !== button.title) label.textContent = button.title;
      set(button, 'aria-label', button.title);
    });
    document.querySelectorAll('.x-check').forEach(item => {
      if (document.body.classList.contains('modo-visitante')) return;
      set(item, 'role', 'checkbox'); set(item, 'tabindex', '0');
      set(item, 'aria-checked', String(item.classList.contains('feito')));
    });
    document.querySelectorAll('.stat-num').forEach(el => {
      el.classList.toggle('stat-texto', el.textContent.trim().length > 7);
    });
    document.querySelectorAll('.carregando img').forEach(img => {
      if (img.complete) finishImage(img, img.naturalWidth === 0);
    });
    if (document.body.classList.contains('page-admin') && !document.querySelector('.mobile-nav')) {
      const sidebar = document.querySelector('.sidebar-nav');
      if (sidebar) {
        const nav = document.createElement('nav');
        nav.className = 'mobile-nav'; nav.setAttribute('aria-label', 'Seções do painel');
        sidebar.querySelectorAll('.nav-btn').forEach(source => {
          const button = document.createElement('button');
          button.type = 'button'; button.className = 'mobile-nav-btn';
          const ico = source.querySelector('svg'); button.innerHTML = (ico ? ico.outerHTML : '') + '<span>' + source.textContent.trim() + '</span>'; button.setAttribute('aria-label', source.textContent.trim());
          button.addEventListener('click', () => source.click());
          nav.appendChild(button);
        });
        document.body.appendChild(nav);
      }
    }
    document.querySelectorAll('.mobile-nav .mobile-nav-btn').forEach((button, index) => {
      const source = document.querySelectorAll('.sidebar-nav .nav-btn')[index];
      const virouAtiva = !!source?.classList.contains('active') && !button.classList.contains('active');
      button.classList.toggle('active', !!source?.classList.contains('active'));
      if (virouAtiva) { const n = button.parentElement; n.scrollTo({ left: button.offsetLeft - n.clientWidth / 2 + button.offsetWidth / 2, behavior: 'smooth' }); }
    });
    document.querySelectorAll('.bottom-nav').forEach(nav => {
      set(nav, 'role', 'navigation'); set(nav, 'aria-label', 'Navegação principal');
      nav.querySelectorAll('.nav-item').forEach(link => {
        if (link.classList.contains('active')) set(link, 'aria-current', 'page');
        else if (link.hasAttribute('aria-current')) link.removeAttribute('aria-current');
      });
    });
    document.querySelectorAll('.solicitacoes-header').forEach(head => {
      set(head, 'role', 'button'); set(head, 'tabindex', '0');
      const body = head.parentElement.querySelector('.solicitacoes-body');
      if (body) {
        if (body.id) set(head, 'aria-controls', body.id);
        set(head, 'aria-expanded', String(getComputedStyle(body).display !== 'none'));
      }
    });
    document.querySelectorAll('.culto-card-top[data-action=abrir]').forEach(card => {
      set(card, 'role', 'button'); set(card, 'tabindex', '0');
      set(card, 'aria-label', 'Ver detalhes: ' + (card.querySelector('.culto-tipo')?.textContent || 'culto'));
    });
    document.querySelectorAll('.culto-check').forEach(button => set(button, 'aria-pressed', String(button.classList.contains('feito'))));
    const overlay = document.querySelector('.modal-overlay.active');
    const dialog = overlay?.querySelector('.modal-sheet') || null;
    if (dialog) {
      set(dialog, 'role', 'dialog'); set(dialog, 'aria-modal', 'true'); set(dialog, 'tabindex', '-1');
      const title = dialog.querySelector('.modal-title');
      if (title && title.id) set(dialog, 'aria-labelledby', title.id);
      else if (title) set(dialog, 'aria-label', title.textContent.trim());
    }
    if (dialog !== openDialog) {
      if (dialog) {
        if (!openDialog) returnFocus = document.activeElement;
        openDialog = dialog;
        // Wait for existing form setup to finish before moving focus.
        requestAnimationFrame(() => {
          if (openDialog === dialog) dialog.focus({ preventScroll: true });
        });
      } else {
        openDialog = null;
        if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
        returnFocus = null;
      }
    }
  }
  document.addEventListener('keydown', event => {
    const target = event.target.closest('.solicitacoes-header, .culto-card-top[data-action=abrir], .upload-area[role=button], .x-check[role=checkbox]');
    if (target && (event.key === 'Enter' || event.key === ' ')) {
      // Don't intercept typing or controls embedded in an upload area.
      if (event.target.matches('input,textarea,select,button,a')) return;
      event.preventDefault(); target.click();
    }
    if (!openDialog) return;
    if (event.key === 'Escape') {
      const overlay = openDialog.closest('.modal-overlay');
      if (overlay) { event.preventDefault(); overlay.click(); }
    }
    if (event.key === 'Tab') {
      const items = [...openDialog.querySelectorAll('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]')]
        .filter(el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
      if (!items.length) { event.preventDefault(); openDialog.focus(); return; }
      const first = items[0], last = items.at(-1);
      if (event.shiftKey && (document.activeElement === first || document.activeElement === openDialog)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !openDialog.contains(document.activeElement))) { event.preventDefault(); first.focus(); }
    }
  });
  new MutationObserver(() => {
    if (!scheduled) { scheduled = true; requestAnimationFrame(refresh); }
  }).observe(document.body, { subtree:true, childList:true, attributes:true, attributeFilter:['class','style','title'] });
  refresh();
})();
