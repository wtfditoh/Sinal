
// Nav scroll
window.addEventListener('scroll', () => {
  document.getElementById('nav').classList.toggle('scrolled', window.scrollY > 40);
});

// Formulário - salva num Google Forms ou endpoint simples
document.getElementById('btnInteresse').addEventListener('click', async () => {
  const nome = document.getElementById('fNome').value.trim();
  const igreja = document.getElementById('fIgreja').value.trim();
  const email = document.getElementById('fEmail').value.trim();

  if (!nome || !igreja || !email) {
    alert('Preenche pelo menos o nome, a igreja e o e-mail.');
    return;
  }

  const btn = document.getElementById('btnInteresse');
  btn.textContent = 'Enviando...';
  btn.disabled = true;

  // Salva no Firestore do próprio SINAL - mesma infra
  try {
    // Importa Firebase dinamicamente — funciona se a landing ficar no mesmo domínio do app
    // Se for domínio separado, trocar por um fetch pra uma Netlify Function simples
    const dados = { nome, igreja, email,
      cidade: document.getElementById('fCidade').value.trim(),
      whatsapp: document.getElementById('fWhatsapp').value.trim(),
      data: new Date().toISOString()
    };

    // Tenta salvar no Firestore via Netlify Function
    const resp = await fetch('/.netlify/functions/lista-espera', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(dados)
    });

    if (!resp.ok) throw new Error('falha ao enviar');
    document.getElementById('formCadastro').style.display = 'none';
    document.getElementById('formSucesso').style.display = 'block';

  } catch (e) {
    alert('Não conseguimos enviar agora. Confere sua internet e tenta de novo, por favor.');
  }
});
