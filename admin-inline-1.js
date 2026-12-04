
  const navBtns = document.querySelectorAll('[data-secao]');
  const secoes = document.querySelectorAll('.secao');

  navBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const alvo = btn.dataset.secao;

      secoes.forEach(s => s.classList.remove('ativa'));
      document.getElementById('secao-' + alvo).classList.add('ativa');

      navBtns.forEach(b => {
        if (b.dataset.secao === alvo) b.classList.add('active');
        else b.classList.remove('active');
      });
    });
  });
