const ANIMADOS = new Set(["fogo", "aurora", "ceu", "oceano", "gloria", "nebulosa"]);
const controladores = new WeakMap();

function criarParticulas(qtd = 56) {
  return Array.from({ length: qtd }, (_, i) => ({
    x: Math.random(),
    y: Math.random(),
    r: 0.7 + Math.random() * 2.5,
    v: 0.0014 + Math.random() * 0.0038,
    fase: i * 0.63 + Math.random() * 1.4,
    drift: (Math.random() - 0.5) * 0.0022
  }));
}

function desenharFogo(ctx, w, h, t, pts) {
  const bg = ctx.createLinearGradient(0, h, 0, 0);
  bg.addColorStop(0, "#5c1103");
  bg.addColorStop(0.38, "#220503");
  bg.addColorStop(0.75, "#0b0202");
  bg.addColorStop(1, "#040101");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  const chamas = 10;
  for (let i = 0; i < chamas; i++) {
    const frac = (i + 0.5) / chamas;
    const osc = Math.sin(t * 3.1 + i * 1.45) * (w * 0.024) + Math.cos(t * 5.2 - i * 0.9) * (w * 0.01);
    const bx = w * frac + osc;
    const alt = h * (0.36 + 0.14 * Math.sin(t * 4.4 + i * 1.7) + 0.06 * Math.cos(t * 7.1 + i));
    const larg = w * (0.085 + 0.025 * Math.sin(t * 3.6 + i * 2.1));
    const inclinacao = Math.sin(t * 3.9 + i * 1.2) * 0.22;

    const g = ctx.createRadialGradient(bx, h + 4, 2, bx, h - alt * 0.42, alt);
    g.addColorStop(0, "rgba(255, 240, 150, 0.88)");
    g.addColorStop(0.28, "rgba(255, 132, 18, 0.68)");
    g.addColorStop(0.65, "rgba(215, 36, 4, 0.30)");
    g.addColorStop(1, "rgba(0, 0, 0, 0)");

    ctx.save();
    ctx.translate(bx, h - alt * 0.28);
    ctx.rotate(inclinacao);
    ctx.scale(larg / Math.max(1, alt * 0.48), 1);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, alt * 0.48, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const brasa = ctx.createRadialGradient(w * 0.5, h + h * 0.05, 4, w * 0.5, h, w * 0.65);
  brasa.addColorStop(0, `rgba(255, 165, 40, ${0.28 + 0.08 * Math.sin(t * 5)})`);
  brasa.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = brasa;
  ctx.fillRect(0, 0, w, h);

  for (const p of pts) {
    p.y -= p.v * 1.65;
    p.x += Math.sin(t * 3.4 + p.fase) * 0.0022 + p.drift;
    if (p.y < -0.06) {
      p.y = 1.05;
      p.x = 0.08 + Math.random() * 0.84;
    }
    if (p.x < 0) p.x += 1;
    if (p.x > 1) p.x -= 1;

    const fade = Math.sin(Math.max(0, Math.min(1, p.y)) * Math.PI);
    const brilho = 0.55 + 0.45 * Math.sin(t * 8 + p.fase);
    ctx.fillStyle = `rgba(255, ${Math.floor(175 + 65 * brilho)}, 75, ${fade * 0.9})`;
    ctx.beginPath();
    ctx.arc(p.x * w, p.y * h, p.r * (0.7 + 0.35 * brilho), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function desenharAurora(ctx, w, h, t) {
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "#020612");
  bg.addColorStop(0.55, "#071933");
  bg.addColorStop(1, "#030812");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.globalCompositeOperation = "screen";

  const fitas = [
    { yFrac: 0.34, amp: h * 0.085, freq: 0.007, vel: 1.05, corA: "rgba(22, 245, 185, 0.42)", corB: "rgba(22, 245, 185, 0)" },
    { yFrac: 0.46, amp: h * 0.075, freq: 0.009, vel: -0.82, corA: "rgba(72, 135, 255, 0.38)", corB: "rgba(72, 135, 255, 0)" },
    { yFrac: 0.56, amp: h * 0.065, freq: 0.011, vel: 1.32, corA: "rgba(182, 82, 255, 0.32)", corB: "rgba(182, 82, 255, 0)" }
  ];

  for (let idx = 0; idx < fitas.length; idx++) {
    const f = fitas[idx];
    const passo = Math.max(8, Math.floor(w / 48));
    ctx.beginPath();
    for (let x = 0; x <= w + passo; x += passo) {
      const y =
        h * f.yFrac +
        Math.sin(x * f.freq + t * f.vel + idx * 1.9) * f.amp +
        Math.cos(x * (f.freq * 1.85) - t * (f.vel * 0.65) + idx) * (f.amp * 0.42);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.lineTo(w + passo, h);
    ctx.lineTo(-passo, h);
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, h * f.yFrac - f.amp * 1.5, 0, h * (f.yFrac + 0.35));
    grad.addColorStop(0, f.corA);
    grad.addColorStop(1, f.corB);
    ctx.fillStyle = grad;
    ctx.fill();
  }

  ctx.restore();
}

function desenharCeu(ctx, w, h, t, pts) {
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "#020818");
  bg.addColorStop(0.58, "#0f2c57");
  bg.addColorStop(1, "#3b5b87");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  for (const p of pts) {
    const alfa = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * 2.4 + p.fase));
    ctx.fillStyle = `rgba(255,255,255,${alfa})`;
    ctx.beginPath();
    ctx.arc(p.x * w, p.y * h * 0.68, p.r * 0.72, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  ctx.globalCompositeOperation = "screen";
  for (let i = 0; i < 4; i++) {
    const ciclo = ((i * 0.28 + t * 0.022) % 1.35) - 0.18;
    const cx = ciclo * w;
    const cy = h * (0.52 + (i % 2) * 0.14);
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, Math.max(w, h) * 0.28);
    g.addColorStop(0, "rgba(195, 226, 255, 0.24)");
    g.addColorStop(1, "rgba(195, 226, 255, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
}

function desenharOceano(ctx, w, h, t) {
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "#021020");
  bg.addColorStop(0.52, "#063852");
  bg.addColorStop(1, "#0a6278");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.globalCompositeOperation = "screen";
  const passo = Math.max(8, Math.floor(w / 45));
  for (let i = 0; i < 5; i++) {
    const yBase = h * (0.26 + i * 0.15);
    ctx.beginPath();
    for (let x = 0; x <= w + passo; x += passo) {
      const y = yBase + Math.sin(x * 0.015 + t * (1.4 + i * 0.22) + i * 1.1) * (h * 0.025);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = `rgba(92, 232, 255, ${0.14 + i * 0.03})`;
    ctx.lineWidth = Math.max(4, h * 0.024);
    ctx.stroke();
  }
  ctx.restore();
}

function desenharGloria(ctx, w, h, t, pts) {
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "#241606");
  bg.addColorStop(0.45, "#110a04");
  bg.addColorStop(1, "#050302");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.globalCompositeOperation = "screen";

  const hx = w * (0.5 + Math.sin(t * 0.45) * 0.06);
  const hy = h * (0.22 + Math.cos(t * 0.35) * 0.04);
  const raioPrincipal = Math.max(w, h) * (0.68 + 0.05 * Math.sin(t * 0.9));
  const halo = ctx.createRadialGradient(hx, hy, 4, hx, hy, raioPrincipal);
  halo.addColorStop(0, "rgba(255, 224, 130, 0.34)");
  halo.addColorStop(0.38, "rgba(235, 165, 52, 0.15)");
  halo.addColorStop(0.75, "rgba(160, 95, 18, 0.05)");
  halo.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, w, h);

  const mx = w * (0.5 + Math.cos(t * 0.32) * 0.14);
  const my = h * (0.45 + Math.sin(t * 0.28) * 0.08);
  const mGrad = ctx.createRadialGradient(mx, my, 6, mx, my, Math.max(w, h) * 0.48);
  mGrad.addColorStop(0, "rgba(255, 200, 95, 0.16)");
  mGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = mGrad;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < Math.min(pts.length, 32); i++) {
    const p = pts[i];
    const px = (((p.x + Math.sin(t * 0.4 + p.fase) * 0.03) % 1) + 1) % 1 * w;
    const py = (((p.y - t * p.v * 0.35) % 1) + 1) % 1 * h;
    const alfa = (0.2 + 0.55 * (0.5 + 0.5 * Math.sin(t * 1.8 + p.fase))) * (1 - Math.abs(py / h - 0.35) * 0.5);
    const r = p.r * 1.35;
    const pg = ctx.createRadialGradient(px, py, 0.5, px, py, r * 2.4);
    pg.addColorStop(0, `rgba(255, 236, 168, ${Math.max(0, alfa)})`);
    pg.addColorStop(1, "rgba(255, 195, 80, 0)");
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(px, py, r * 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function desenharNebulosa(ctx, w, h, t, pts) {
  const bg = ctx.createRadialGradient(w * 0.45, h * 0.45, 8, w * 0.5, h * 0.5, Math.max(w, h) * 0.9);
  bg.addColorStop(0, "#1c103b");
  bg.addColorStop(0.58, "#090617");
  bg.addColorStop(1, "#030208");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.globalCompositeOperation = "screen";
  const nuvens = [
    { cor: "rgba(148, 78, 255, 0.30)", velX: 0.52, velY: 0.42, fase: 0 },
    { cor: "rgba(255, 78, 168, 0.24)", velX: -0.44, velY: 0.56, fase: 2.1 },
    { cor: "rgba(68, 145, 255, 0.25)", velX: 0.38, velY: -0.48, fase: 4.2 }
  ];
  for (const n of nuvens) {
    const cx = w * (0.5 + Math.cos(t * n.velX + n.fase) * 0.22);
    const cy = h * (0.5 + Math.sin(t * n.velY + n.fase) * 0.2);
    const g = ctx.createRadialGradient(cx, cy, 8, cx, cy, Math.max(w, h) * 0.42);
    g.addColorStop(0, n.cor);
    g.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();

  for (const p of pts) {
    const a = 0.28 + 0.72 * (0.5 + 0.5 * Math.sin(t * 2.1 + p.fase));
    ctx.fillStyle = `rgba(255,255,255,${a})`;
    ctx.beginPath();
    ctx.arc(p.x * w, p.y * h, p.r * 0.72, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function corrigirGradeFundos() {
  const prontos = document.getElementById("prontos");
  if (prontos) {
    prontos.style.setProperty("display", "grid", "important");
    prontos.style.setProperty("grid-template-columns", "repeat(2, minmax(0, 1fr))", "important");
    prontos.style.setProperty("gap", "10px", "important");
    prontos.style.setProperty("align-items", "stretch", "important");
  }
  document.querySelectorAll("#prontos .mini, .mini").forEach((el) => {
    el.style.setProperty("height", "68px", "important");
    el.style.setProperty("min-height", "68px", "important");
    el.style.setProperty("max-height", "68px", "important");
    el.style.setProperty("display", "flex", "important");
    el.style.setProperty("align-items", "center", "important");
    el.style.setProperty("justify-content", "center", "important");
    el.style.setProperty("padding", "8px 10px", "important");
    el.style.setProperty("border-radius", "12px", "important");
    el.style.setProperty("font-size", "13px", "important");
    el.style.setProperty("line-height", "1.2", "important");
    el.style.setProperty("color", el.classList.contains("f-branco") ? "#111111" : "#ffffff", "important");
    el.querySelectorAll("canvas.fx-anim").forEach((c) => c.remove());
  });
}

if (typeof document !== "undefined") {
  const rodarCorrecao = () => {
    corrigirGradeFundos();
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", rodarCorrecao, { once: true });
  } else {
    rodarCorrecao();
  }
  if (typeof MutationObserver !== "undefined" && document.documentElement) {
    const mo = new MutationObserver(() => {
      corrigirGradeFundos();
    });
    mo.observe(document.documentElement, { childList: true, subtree: true });
  }
}

export function pararAnimacaoFundo(container) {
  if (!container) return;
  const ctrl = controladores.get(container);
  if (ctrl) {
    ctrl.parar();
    controladores.delete(container);
  }
  container.querySelectorAll("canvas.fx-anim").forEach((c) => c.remove());
}

export function aplicarFundoPronto(container, id) {
  if (!container) return;
  pararAnimacaoFundo(container);
  container.className = "";
  container.style.backgroundImage = "";
  container.replaceChildren();

  if (!id) return;
  container.className = "f-" + id;

  if (container.classList.contains("mini") || container.tagName === "BUTTON") {
    corrigirGradeFundos();
    return;
  }

  if (!ANIMADOS.has(id)) return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

  const cv = document.createElement("canvas");
  cv.className = "fx-anim";
  cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;z-index:0;pointer-events:none;display:block";
  container.prepend(cv);

  const ctx = cv.getContext("2d");
  if (!ctx) return;

  let w = 0, h = 0, rafId = 0, ativo = true;
  let t = Math.random() * 20;
  const pts = criarParticulas(56);

  const redimensionar = () => {
    const rect = container.getBoundingClientRect();
    if (rect.width < 4 || rect.height < 4) return;
    const nw = Math.min(2000, Math.floor(rect.width));
    const nh = Math.min(2000, Math.floor(rect.height));
    if (nw !== w || nh !== h) {
      w = cv.width = nw;
      h = cv.height = nh;
    }
  };

  redimensionar();
  const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(redimensionar) : null;
  ro?.observe(container);

  const loop = () => {
    if (!ativo) return;
    if (w < 4 || h < 4) redimensionar();
    t += 0.016;
    if (w >= 4 && h >= 4) {
      if (id === "fogo") desenharFogo(ctx, w, h, t, pts);
      else if (id === "aurora") desenharAurora(ctx, w, h, t);
      else if (id === "ceu") desenharCeu(ctx, w, h, t, pts);
      else if (id === "oceano") desenharOceano(ctx, w, h, t);
      else if (id === "gloria") desenharGloria(ctx, w, h, t, pts);
      else if (id === "nebulosa") desenharNebulosa(ctx, w, h, t, pts);
    }
    rafId = requestAnimationFrame(loop);
  };

  rafId = requestAnimationFrame(loop);

  controladores.set(container, {
    parar() {
      ativo = false;
      cancelAnimationFrame(rafId);
      ro?.disconnect();
    }
  });
}
