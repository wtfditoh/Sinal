
    const canvas = document.getElementById('canvas');
    const ctx = canvas.getContext('2d');
    const escalaSlider = document.getElementById('escalaSlider');
    const escalaValor = document.getElementById('escalaValor');
    const anguloSlider = document.getElementById('anguloSlider');
    const anguloValor = document.getElementById('anguloValor');
    const btnBaixar = document.getElementById('btnBaixar');

    let escala = 0.70;
    let angulo = 0;
    let tamanho = 512;
    let fundo = 'solido';

    const COR_VERDE = '#2EE896';
    const COR_AMBAR = '#FFB020';
    const COR_VERMELHO = '#FF5C5C';
    const COR_FUNDO = '#08090D';

      function desenhar() {
      const S = tamanho;
      canvas.width = S;
      canvas.height = S;

      const CX = S / 2;
      const CY = S / 2;
      const RAIO_EXTERNO = (S / 2) * escala;
      const RAIO_INTERNO = RAIO_EXTERNO * (2 / 3);

      ctx.clearRect(0, 0, S, S);
      ctx.globalCompositeOperation = 'source-over';

      // Função que desenha o fundo (sólido ou degradê)
      function desenharFundo() {
        if (fundo === 'solido') {
          ctx.fillStyle = COR_FUNDO;
          ctx.fillRect(0, 0, S, S);
        } else if (fundo === 'gradiente') {
          ctx.fillStyle = COR_FUNDO;
          ctx.fillRect(0, 0, S, S);

          // Radial laranja (topo-esquerda)
          const g1 = ctx.createRadialGradient(0, 0, 0, 0, 0, S * 0.9);
          g1.addColorStop(0, 'rgba(255, 176, 32, 0.22)');
          g1.addColorStop(1, 'rgba(255, 176, 32, 0)');
          ctx.fillStyle = g1;
          ctx.fillRect(0, 0, S, S);

          // Radial verde (base-direita)
          const g2 = ctx.createRadialGradient(S, S, 0, S, S, S * 0.9);
          g2.addColorStop(0, 'rgba(46, 232, 150, 0.16)');
          g2.addColorStop(1, 'rgba(46, 232, 150, 0)');
          ctx.fillStyle = g2;
          ctx.fillRect(0, 0, S, S);

          // Radial vermelho (topo-direita)
          const g3 = ctx.createRadialGradient(S, 0, 0, S, 0, S * 0.75);
          g3.addColorStop(0, 'rgba(255, 92, 92, 0.10)');
          g3.addColorStop(1, 'rgba(255, 92, 92, 0)');
          ctx.fillStyle = g3;
          ctx.fillRect(0, 0, S, S);
        }
      }

      // 1. Fundo base
      desenharFundo();

      // 2. Anel externo com gradiente cônico
      const rad = (angulo * Math.PI) / 180;
      const gradiente = ctx.createConicGradient(Math.PI + rad, CX, CY);
      gradiente.addColorStop(0, COR_VERDE);
      gradiente.addColorStop(1 / 3, COR_AMBAR);
      gradiente.addColorStop(2 / 3, COR_VERMELHO);
      gradiente.addColorStop(1, COR_VERDE);

      ctx.beginPath();
      ctx.arc(CX, CY, RAIO_EXTERNO, 0, Math.PI * 2);
      ctx.fillStyle = gradiente;
      ctx.fill();

      // 3. Miolo
      if (fundo === 'transparente') {
        // Fura de verdade (transparente)
        ctx.globalCompositeOperation = 'destination-out';
        ctx.beginPath();
        ctx.arc(CX, CY, RAIO_INTERNO, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      } else if (fundo === 'gradiente') {
        // Fura o miolo, depois redesenha o fundo só na área do miolo
        ctx.globalCompositeOperation = 'destination-out';
        ctx.beginPath();
        ctx.arc(CX, CY, RAIO_INTERNO, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';

        // Recorta pra desenhar só dentro do círculo interno
        ctx.save();
        ctx.beginPath();
        ctx.arc(CX, CY, RAIO_INTERNO, 0, Math.PI * 2);
        ctx.clip();
        desenharFundo();
        ctx.restore();
      } else {
        // Sólido: pinta o miolo com a cor de fundo
        ctx.beginPath();
        ctx.arc(CX, CY, RAIO_INTERNO, 0, Math.PI * 2);
        ctx.fillStyle = COR_FUNDO;
        ctx.fill();
      }
    }

    function baixar() {
      canvas.toBlob((blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `sinal-icon-${tamanho}x${tamanho}-${fundo}-${angulo}deg.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      }, 'image/png');
    }

    // Eventos
    escalaSlider.addEventListener('input', () => {
      escala = parseInt(escalaSlider.value, 10) / 100;
      escalaValor.textContent = escalaSlider.value + '%';
      desenhar();
    });

    anguloSlider.addEventListener('input', () => {
      angulo = parseInt(anguloSlider.value, 10);
      anguloValor.textContent = angulo + '°';
      desenhar();
    });

    document.querySelectorAll('[data-tam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-tam]').forEach((b) => b.classList.remove('ativo'));
        btn.classList.add('ativo');
        tamanho = parseInt(btn.dataset.tam, 10);
        desenhar();
      });
    });

    document.querySelectorAll('[data-fundo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-fundo]').forEach((b) => b.classList.remove('ativo'));
        btn.classList.add('ativo');
        fundo = btn.dataset.fundo;
        desenhar();
      });
    });

    btnBaixar.addEventListener('click', baixar);

    desenhar();
  