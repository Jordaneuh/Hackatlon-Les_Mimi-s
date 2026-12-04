/* ==========================================================================
   Signal de la structure cristalline (section #pulsation)
   - Horloge de mission : heure réelle transposée en 2079 (même règle que /admin),
     donc la pulsation est la même pour tous les visiteurs au même instant.
   - Une pulsation toutes les 47 s depuis la détection (12 mars 2079, 15 h 37 UTC).
   - Interactions : pause, vitesse (relecture accélérée), fenêtre (zoom), survol du tracé.
   ========================================================================== */
(() => {
  const section = document.getElementById('pulsation');
  if (!section) return;

  const PERIOD = 47; // secondes
  const RISE = 0.35; // montée du pic (s)
  const DISCOVERY = Date.parse('2079-03-12T15:37:00Z');
  const C = { rose: '#FFD4E6', ciel: '#B6EBFF', etoile: '#FFE884', nuit: '#011627', bordeaux: '#741523' };
  const nf = new Intl.NumberFormat('fr-FR');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  // Décalage réel → mission, calculé une fois (2079 n'est pas bissextile)
  const OFFSET = (() => { const n = Date.now(); const d = new Date(n); d.setUTCFullYear(2079); return d.getTime() - n; })();
  const liveNow = () => Date.now() + OFFSET;

  /* ---------- Modèle du signal (déterministe : même valeur pour tous) ---------- */
  const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const noise = (s) => { // bruit lissé à 6 Hz, entre -0.5 et 0.5
    const f = s * 6, i = Math.floor(f), t = f - i, u = t * t * (3 - 2 * t);
    return hash(i) * (1 - u) + hash(i + 1) * u - 0.5;
  };
  const degraded = () => document.documentElement.classList.contains('signal-degrade');
  const pulseShape = (ph) => {
    if (ph < 0) return 0;
    const main = ph < RISE ? (ph / RISE) ** 2 : Math.exp(-(ph - RISE) / 2.2);
    const echo = 0.22 * Math.exp(-(((ph - 1.3) / 0.28) ** 2)); // léger écho après le pic
    return main + echo;
  };
  const amp = (k) => 0.84 + 0.16 * hash(k + 0.5);
  function sample(t) { // t : ms de mission → { k, ph, v (0..1) }
    const s = (t - DISCOVERY) / 1000;
    const k = Math.floor(s / PERIOD), ph = s - k * PERIOD;
    let v = 0.05 + noise(s) * (degraded() ? 0.16 : 0.05);
    if (s >= 0) v += amp(k) * pulseShape(ph);
    return { s, k, ph, v: Math.max(0, Math.min(1, v)) };
  }
  const countAt = (t) => { const s = (t - DISCOVERY) / 1000 - RISE; return s < 0 ? 0 : Math.floor(s / PERIOD) + 1; };

  /* ---------- Éléments ---------- */
  const $ = (id) => document.getElementById(id);
  const crystal = $('pulse-crystal'), trace = $('pulse-trace'), scope = $('pulse-scope'), tip = $('pulse-tip');
  const out = { next: $('pulse-next'), count: $('pulse-count'), freq: $('pulse-freq'), int: $('pulse-int'), meter: $('pulse-meter'), mode: $('pulse-mode'), win: $('pulse-window-label'), announce: $('pulse-announce') };
  const playBtn = $('pulse-play'), liveBtn = $('pulse-live');
  const speedBtns = [...section.querySelectorAll('[data-speed]')];
  const winBtns = [...section.querySelectorAll('[data-window]')];

  /* ---------- État de lecture ---------- */
  let viewT = liveNow(); // instant affiché (ms de mission)
  let paused = false, speed = 1, windowS = 180, hoverX = null;
  let lastReal = performance.now(), lastCount = countAt(viewT), visible = false, raf = 0, lastDraw = 0;

  const isLive = () => !paused && speed === 1 && liveNow() - viewT < 250;

  function setPressed(btns, pick) { btns.forEach((b) => b.setAttribute('aria-pressed', String(pick(b)))); }
  function setSpeed(v) {
    // Relecture accélérée : on repart du début de la fenêtre et on rattrape le direct
    if (v > 1 && liveNow() - viewT < 1000) viewT = liveNow() - windowS * 1000;
    speed = v; paused = false;
    setPressed(speedBtns, (b) => +b.dataset.speed === v);
    syncControls();
  }
  function goLive() { viewT = liveNow(); paused = false; setSpeed(1); }
  function syncControls() {
    playBtn.textContent = paused ? 'Reprendre' : 'Pause';
    playBtn.setAttribute('aria-pressed', String(paused));
    liveBtn.hidden = isLive();
  }

  playBtn.addEventListener('click', () => { paused = !paused; syncControls(); });
  liveBtn.addEventListener('click', goLive);
  speedBtns.forEach((b) => b.addEventListener('click', () => setSpeed(+b.dataset.speed)));
  winBtns.forEach((b) => b.addEventListener('click', () => {
    windowS = +b.dataset.window;
    setPressed(winBtns, (x) => x === b);
    out.win.textContent = windowS === 60 ? 'dernière minute' : `${windowS / 60} dernières minutes`;
    frame(true);
  }));

  /* ---------- Canevas (net sur écrans haute densité) ---------- */
  function fit(cv) {
    const r = cv.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w: r.width, h: r.height };
  }

  // Structure cristalline : amas de prismes hexagonaux allongés
  const SHARDS = [
    { a: -0.32, l: 0.62, w: 0.15 }, { a: 0.18, l: 0.78, w: 0.17 }, { a: 0.62, l: 0.5, w: 0.12 },
    { a: -0.85, l: 0.42, w: 0.11 }, { a: 1.05, l: 0.34, w: 0.09 },
  ];
  function shard(ctx, x, y, ang, len, wid) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(-wid, 0); ctx.lineTo(-wid, -len * 0.78); ctx.lineTo(0, -len);
    ctx.lineTo(wid, -len * 0.78); ctx.lineTo(wid, 0); ctx.closePath();
    const g = ctx.createLinearGradient(-wid, 0, wid, -len);
    g.addColorStop(0, 'rgba(182,235,255,.85)'); g.addColorStop(0.55, 'rgba(255,212,230,.9)'); g.addColorStop(1, 'rgba(255,255,255,.95)');
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = 'rgba(1,22,39,.35)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -len); ctx.lineTo(0, 0); ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.stroke();
    ctx.restore();
  }

  function drawCrystal(cur) {
    const { ctx, w, h } = fit(crystal);
    const cx = w / 2, cy = h * 0.58, R = Math.min(w, h);
    ctx.clearRect(0, 0, w, h);

    // Repères concentriques
    ctx.strokeStyle = 'rgba(255,212,230,.07)'; ctx.lineWidth = 1;
    for (let i = 1; i <= 4; i++) { ctx.beginPath(); ctx.arc(cx, cy, R * 0.16 * i, 0, Math.PI * 2); ctx.stroke(); }

    // Ondes des dernières pulsations (figées en pause)
    if (cur.s >= 0) {
      for (let j = 0; j < 3; j++) {
        const age = cur.ph + j * PERIOD; // secondes depuis la pulsation k-j
        const life = 14;
        if (age > life || cur.k - j < 0) continue;
        const p = age / life;
        for (let r = 0; r < (reduced.matches ? 1 : 3); r++) {
          const rr = R * 0.08 + p * R * 0.75 - r * R * 0.05;
          if (rr <= 0) continue;
          ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(255,232,132,${(1 - p) * (0.55 - r * 0.15)})`;
          ctx.lineWidth = 2 - r * 0.5; ctx.stroke();
        }
      }
    }

    // Halo proportionnel à l'intensité
    const glow = ctx.createRadialGradient(cx, cy - R * 0.1, 0, cx, cy - R * 0.1, R * (0.22 + cur.v * 0.3));
    glow.addColorStop(0, `rgba(255,232,132,${0.18 + cur.v * 0.55})`);
    glow.addColorStop(0.5, `rgba(255,212,230,${0.08 + cur.v * 0.2})`);
    glow.addColorStop(1, 'rgba(255,212,230,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy - R * 0.1, R * 0.55, 0, Math.PI * 2); ctx.fill();

    // Sol + cristaux
    ctx.fillStyle = 'rgba(116,21,35,.55)';
    ctx.beginPath(); ctx.ellipse(cx, cy + 2, R * 0.2, R * 0.045, 0, 0, Math.PI * 2); ctx.fill();
    const L = R * 0.34;
    SHARDS.forEach((sh) => shard(ctx, cx + Math.sin(sh.a) * R * 0.05, cy, sh.a, L * sh.l, L * sh.w));

    // Anneau de cycle : progression vers la prochaine pulsation
    const ringR = R * 0.44, prog = cur.s >= 0 ? cur.ph / PERIOD : 0;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(cx, cy - R * 0.1, ringR, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(182,235,255,.12)'; ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy - R * 0.1, ringR, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2);
    ctx.strokeStyle = C.ciel; ctx.lineWidth = 3; ctx.stroke();
    ctx.lineCap = 'butt';
  }

  const fmtAgo = (sec) => {
    sec = Math.max(0, Math.round(sec));
    const m = Math.floor(sec / 60), s = sec % 60;
    return m ? `${m} min ${String(s).padStart(2, '0')} s` : `${s} s`;
  };

  function drawTrace() {
    const { ctx, w, h } = fit(trace);
    const top = 18, bottom = h - 18, H = bottom - top;
    const t1 = viewT, t0 = t1 - windowS * 1000;
    const x2t = (x) => t0 + (x / w) * (t1 - t0);
    const t2x = (t) => ((t - t0) / (t1 - t0)) * w;
    const y = (v) => bottom - v * H;
    ctx.clearRect(0, 0, w, h);

    // Graduations temporelles
    const step = windowS <= 60 ? 10 : windowS <= 180 ? 30 : 120;
    ctx.font = '11px Pally, system-ui, sans-serif'; ctx.textBaseline = 'bottom';
    for (let a = 0; a <= windowS; a += step) {
      const x = w - (a / windowS) * w;
      ctx.strokeStyle = 'rgba(255,212,230,.08)'; ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bottom); ctx.stroke();
      if (a && x > 30) { ctx.fillStyle = 'rgba(255,212,230,.45)'; ctx.textAlign = 'center'; ctx.fillText(`−${a >= 60 ? `${a / 60} min` : `${a} s`}`, x, h - 2); }
    }
    [0.25, 0.5, 0.75].forEach((v) => { ctx.strokeStyle = 'rgba(182,235,255,.06)'; ctx.beginPath(); ctx.moveTo(0, y(v)); ctx.lineTo(w, y(v)); ctx.stroke(); });

    // Courbe (max par colonne pour ne jamais rater un pic quand on dézoome)
    const pts = [];
    const colMs = (t1 - t0) / w;
    for (let x = 0; x <= w; x += 1) {
      const ta = x2t(x), tb = ta + colMs;
      let v = Math.max(sample(ta).v, sample(tb).v);
      const k = Math.floor(((tb - DISCOVERY) / 1000) / PERIOD);
      const peak = DISCOVERY + (k * PERIOD + RISE) * 1000;
      if (peak >= ta && peak <= tb) v = Math.max(v, sample(peak).v);
      pts.push([x, y(v)]);
    }
    const fill = ctx.createLinearGradient(0, top, 0, bottom);
    fill.addColorStop(0, 'rgba(255,232,132,.35)'); fill.addColorStop(1, 'rgba(182,235,255,0)');
    ctx.beginPath(); ctx.moveTo(0, bottom); pts.forEach(([x, yy]) => ctx.lineTo(x, yy)); ctx.lineTo(w, bottom); ctx.closePath();
    ctx.fillStyle = fill; ctx.fill();
    ctx.beginPath(); pts.forEach(([x, yy], i) => (i ? ctx.lineTo(x, yy) : ctx.moveTo(x, yy)));
    ctx.strokeStyle = C.ciel; ctx.lineWidth = 1.6; ctx.lineJoin = 'round'; ctx.stroke();

    // Numéros des pulsations visibles
    if (windowS <= 180) {
      const kStart = Math.ceil(((t0 - DISCOVERY) / 1000 - RISE) / PERIOD), kEnd = Math.floor(((t1 - DISCOVERY) / 1000 - RISE) / PERIOD);
      ctx.fillStyle = C.etoile; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      for (let k = Math.max(0, kStart); k <= kEnd; k++) {
        const x = t2x(DISCOVERY + (k * PERIOD + RISE) * 1000);
        if (x > 24 && x < w - 24) ctx.fillText(`n° ${nf.format(k + 1)}`, x, 2);
      }
    }

    // Curseur de survol
    if (hoverX != null) {
      const x = Math.max(0, Math.min(w, hoverX)), t = x2t(x), sm = sample(t);
      ctx.strokeStyle = 'rgba(255,232,132,.7)'; ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bottom); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = C.etoile; ctx.beginPath(); ctx.arc(x, y(sm.v), 3.5, 0, Math.PI * 2); ctx.fill();
      const n = sm.s >= 0 ? `Cycle n° ${nf.format(sm.k + 1)} · ` : '';
      tip.textContent = `${Math.round(sm.v * 100)} % · ${n}il y a ${fmtAgo((viewT - t) / 1000)}`;
      tip.hidden = false;
      tip.style.left = `${Math.max(70, Math.min(w - 70, x))}px`;
    } else tip.hidden = true;
  }

  function updateData(cur) {
    const count = countAt(viewT);
    out.count.textContent = nf.format(count);
    out.next.textContent = `${(cur.s >= 0 ? PERIOD - cur.ph : -cur.s).toFixed(1).replace('.', ',')} s`;
    const pct = Math.round(cur.v * 100);
    out.int.textContent = pct;
    out.meter.style.width = `${pct}%`;
    out.freq.textContent = (8.412 + noise(cur.s * 0.3 + 99) * (degraded() ? 0.0012 : 0.0003)).toFixed(4).replace('.', ',');
    const live = isLive();
    const lag = Math.round((liveNow() - viewT) / 1000);
    out.mode.textContent = live ? 'Direct' : paused ? 'En pause' : speed > 1 ? `Relecture ×${speed}` : `Différé −${fmtAgo(lag)}`;
    out.mode.classList.toggle('is-live', live);
    liveBtn.hidden = live;
    if (count > lastCount && live) out.announce.textContent = `Pulsation n° ${nf.format(count)} reçue.`;
    lastCount = count;
  }

  /* ---------- Boucle ---------- */
  function frame(force) {
    const now = performance.now(), dt = now - lastReal; lastReal = now;
    if (!paused) {
      viewT += dt * speed;
      const live = liveNow();
      if (viewT >= live) { // rattrapage terminé : retour au direct
        viewT = live;
        if (speed !== 1) { speed = 1; setPressed(speedBtns, (b) => +b.dataset.speed === 1); }
      }
      if (speed === 1 && live - viewT < 250) viewT = live;
    }
    // Mouvement réduit : quelques images par seconde suffisent
    if (force === true || !reduced.matches || now - lastDraw > 500) {
      lastDraw = now;
      const cur = sample(viewT);
      drawCrystal(cur); drawTrace(); updateData(cur); syncControls();
    }
  }
  function loop() { frame(); raf = visible && !document.hidden ? requestAnimationFrame(loop) : 0; }
  // Pas de remise à zéro de lastReal : le temps écoulé hors écran est rattrapé à la reprise
  function start() { if (!raf && visible && !document.hidden) raf = requestAnimationFrame(loop); }

  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); }, { rootMargin: '100px' }).observe(section);
  document.addEventListener('visibilitychange', start);
  addEventListener('resize', () => frame(true));

  // Survol / toucher du tracé
  const setHover = (e) => { hoverX = e.clientX - trace.getBoundingClientRect().left; if (!raf) frame(true); };
  scope.addEventListener('pointermove', setHover);
  scope.addEventListener('pointerdown', setHover);
  scope.addEventListener('pointerleave', () => { hoverX = null; if (!raf) frame(true); });

  frame(true);
})();
