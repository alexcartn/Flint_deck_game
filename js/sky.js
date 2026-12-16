// Ciel d'Andromède : étoiles qui scintillent et dérivent lentement, filantes rares.
export function startSky(canvas) {
  const ctx = canvas.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let w = 0; let h = 0; let dpr = 1; let stars = []; let comet = null; let last = 0;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.clientWidth; h = canvas.clientHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round((w * h) / 5200);
    stars = Array.from({ length: n }, () => ({
      x: Math.random() * w, y: Math.random() * h,
      r: Math.random() < 0.92 ? 0.4 + Math.random() * 0.8 : 1.2 + Math.random() * 0.9,
      z: 0.2 + Math.random() * 0.8, // profondeur : vitesse de dérive
      t: Math.random() * Math.PI * 2, s: 0.4 + Math.random() * 1.6,
      warm: Math.random() < 0.18,
    }));
    if (reduce) draw(0, 0);
  }

  function draw(time, dt) {
    ctx.clearRect(0, 0, w, h);
    for (const st of stars) {
      st.x -= st.z * dt * 0.004;
      if (st.x < -2) { st.x = w + 2; st.y = Math.random() * h; }
      const a = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(st.t + time * 0.001 * st.s));
      ctx.globalAlpha = a * (0.4 + st.z * 0.6);
      ctx.fillStyle = st.warm ? '#f3d9a6' : '#e9e4f5';
      ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2); ctx.fill();
      if (st.r > 1.4) {
        ctx.globalAlpha *= 0.35;
        ctx.fillRect(st.x - st.r * 3, st.y - 0.3, st.r * 6, 0.6);
        ctx.fillRect(st.x - 0.3, st.y - st.r * 3, 0.6, st.r * 6);
      }
    }
    if (!comet && Math.random() < dt / 9000) {
      comet = { x: Math.random() * w * 0.8 + w * 0.2, y: Math.random() * h * 0.4, vx: -0.5, vy: 0.22, life: 1 };
    }
    if (comet) {
      comet.x += comet.vx * dt; comet.y += comet.vy * dt; comet.life -= dt / 1100;
      const g = ctx.createLinearGradient(comet.x, comet.y, comet.x - comet.vx * 160, comet.y - comet.vy * 160);
      g.addColorStop(0, 'rgba(243,217,166,0.9)'); g.addColorStop(1, 'rgba(243,217,166,0)');
      ctx.globalAlpha = Math.max(0, comet.life);
      ctx.strokeStyle = g; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(comet.x, comet.y); ctx.lineTo(comet.x - comet.vx * 160, comet.y - comet.vy * 160); ctx.stroke();
      if (comet.life <= 0) comet = null;
    }
    ctx.globalAlpha = 1;
  }

  function frame(time) {
    const dt = Math.min(64, time - (last || time));
    last = time;
    if (!document.hidden) draw(time, dt);
    requestAnimationFrame(frame);
  }

  window.addEventListener('resize', resize);
  resize();
  if (!reduce) requestAnimationFrame(frame);
}
