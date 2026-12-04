// Décodeur de la séquence du secteur 7 (EVT13-C).
// La séquence fait 47 impulsions : des groupes d'impulsions fortes (2, 3, 5, 7, 11, 13) séparés par une impulsion faible.
// 5 étapes interactives : rythme → filtre → répétition → binaire → lecture, puis révélation (Protocole NOVA).
(() => {
  const root = document.getElementById('dec');
  if (!root) return;
  const $ = (id) => document.getElementById(id);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const C = { rose: '#FFD4E6', ciel: '#B6EBFF', etoile: '#FFE884', bordeaux: '#741523' };

  /* ---------- Séquence ---------- */
  const GROUPS = [2, 3, 5, 7, 11, 13];
  const SEQ = GROUPS.flatMap((g) => [...Array(g).fill(1), 0]); // 47 impulsions
  const N = SEQ.length;
  const CADENCE = 4700; // ms entre deux impulsions
  const hash = (n) => { const x = Math.sin(n * 91.7 + 17.3) * 43758.5453; return x - Math.floor(x); };
  const TRUE = SEQ.map((b, i) => (b ? 0.8 + 0.14 * hash(i) : 0.26 + 0.1 * hash(i + 50)));
  const NOISE = SEQ.map((_, i) => (hash(i + 200) - 0.5) * 2);
  const groupOf = []; // index du groupe de chaque impulsion (-1 pour les séparateurs)
  { let g = 0; SEQ.forEach((b) => { groupOf.push(b ? g : -1); if (!b) g++; }); }

  /* ---------- État ---------- */
  const state = { step: 0, done: [false, false, false, false, false], filter: 0, shift: 12, thr: 90, readCount: 0 };
  const noiseAmp = () => 0.5 * (1 - state.filter / 100);
  const value = (i, t = 0) => {
    const jitter = reduce ? 0 : Math.sin(t / 380 + i * 1.7) * 0.06 * (1 - state.filter / 100);
    return Math.max(0.02, Math.min(1, TRUE[i] + NOISE[i] * noiseAmp() + jitter));
  };
  const bits = () => SEQ.map((_, i) => (value(i) >= state.thr / 100 ? 1 : 0));
  const matchPct = () => Math.round((SEQ.filter((b, i) => b === SEQ[(i + state.shift) % N]).length / N) * 100);

  /* ---------- Étapes ---------- */
  const steps = [...root.querySelectorAll('.dec-step')];
  const dots = [...$('dec-steps').children];
  const next = $('dec-next');
  const prev = $('dec-prev');
  const bitsBox = $('dec-bits');
  const reveal = $('dec-reveal');

  function complete(i) {
    state.done[i] = true;
    steps[i].querySelector('[data-result]').hidden = false;
    sync();
  }
  function go(i) {
    state.step = i;
    sync();
    steps[i].querySelector('h2').setAttribute('tabindex', '-1');
    steps[i].querySelector('h2').focus({ preventScroll: true });
  }
  function sync() {
    steps.forEach((s, i) => { s.hidden = i !== state.step; });
    dots.forEach((d, i) => {
      d.classList.toggle('is-done', state.done[i]);
      if (i === state.step) d.setAttribute('aria-current', 'step'); else d.removeAttribute('aria-current');
    });
    prev.disabled = state.step === 0;
    next.disabled = !state.done[state.step];
    next.textContent = state.step === steps.length - 1 ? 'Révéler le résultat' : 'Étape suivante';
    $('dec-view-title').textContent = ['Signal reçu', 'Signal reçu · filtrage', 'Signal superposé à lui-même', 'Signal binarisé', 'Lecture des groupes'][state.step];
    $('dec-legend').textContent = state.step === 2
      ? 'En haut : le signal. En bas : le même signal décalé. Les barres jaunes correspondent.'
      : 'Chaque barre est une impulsion. Sa hauteur indique l\'intensité reçue.';
    renderBits();
  }

  function renderBits() {
    if (state.step < 3) { bitsBox.hidden = true; return; }
    bitsBox.hidden = false;
    const b = bits();
    bitsBox.replaceChildren(...b.map((v, i) => {
      const s = document.createElement('span');
      s.textContent = v;
      s.className = v ? 'is-1' : 'is-0';
      if (state.step === 4 && groupOf[i] >= 0 && groupOf[i] < state.readCount) s.classList.add(`g${groupOf[i] % 2}`);
      return s;
    }));
    bitsBox.setAttribute('aria-label', `Séquence binaire : ${b.join('')}`);
  }

  root.querySelector('[data-action="measure"]').addEventListener('click', (e) => { e.currentTarget.disabled = true; complete(0); });

  const rFilter = $('r-filter');
  rFilter.addEventListener('input', () => {
    state.filter = +rFilter.value;
    $('o-filter').textContent = `${state.filter} %`;
    if (state.filter >= 80 && !state.done[1]) complete(1);
  });

  const rShift = $('r-shift');
  const updShift = () => {
    state.shift = +rShift.value;
    $('o-shift').textContent = state.shift;
    $('o-match').textContent = `${matchPct()} %`;
    if (matchPct() === 100 && !state.done[2]) complete(2);
  };
  rShift.addEventListener('input', updShift);

  const rThr = $('r-thr');
  rThr.addEventListener('input', () => {
    state.thr = +rThr.value;
    $('o-thr').textContent = `${state.thr} %`;
    renderBits();
    if (bits().every((v, i) => v === SEQ[i]) && !state.done[3]) complete(3);
  });

  root.querySelector('[data-action="read"]').addEventListener('click', (e) => {
    e.currentTarget.disabled = true;
    const out = $('dec-groups');
    out.replaceChildren();
    const stepRead = () => {
      state.readCount++;
      const b = document.createElement('b');
      b.textContent = GROUPS[state.readCount - 1];
      out.append(b);
      renderBits();
      if (state.readCount < GROUPS.length) setTimeout(stepRead, reduce ? 0 : 450);
      else complete(4);
    };
    stepRead();
  });

  next.addEventListener('click', () => {
    if (state.step < steps.length - 1) { go(state.step + 1); return; }
    reveal.hidden = false;
    reveal.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    reveal.focus({ preventScroll: true });
  });
  prev.addEventListener('click', () => go(Math.max(0, state.step - 1)));
  $('dec-restart').addEventListener('click', () => {
    Object.assign(state, { step: 0, done: [false, false, false, false, false], filter: 0, shift: 12, thr: 90, readCount: 0 });
    rFilter.value = 0; rShift.value = 12; rThr.value = 90;
    $('o-filter').textContent = '0 %'; $('o-shift').textContent = '12'; $('o-match').textContent = '–'; $('o-thr').textContent = '90 %';
    $('dec-groups').replaceChildren();
    root.querySelectorAll('[data-action]').forEach((b) => { b.disabled = false; });
    steps.forEach((s) => { s.querySelector('[data-result]').hidden = true; });
    reveal.hidden = true;
    go(0);
    root.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  });

  /* ---------- Visualisation ---------- */
  const canvas = $('dec-canvas');
  const ctx = canvas.getContext('2d');
  function fit() {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(r.width * dpr) || canvas.height !== Math.round(r.height * dpr)) {
      canvas.width = Math.round(r.width * dpr);
      canvas.height = Math.round(r.height * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return [r.width, r.height];
  }

  function bars(vals, x0, w, top, h, colorOf, cursor) {
    const gap = Math.max(1, w / vals.length * 0.25);
    const bw = w / vals.length - gap;
    vals.forEach((v, i) => {
      const x = x0 + i * (bw + gap);
      ctx.fillStyle = colorOf(i, v);
      ctx.fillRect(x, top + h - v * h, bw, v * h);
      if (i === cursor) { ctx.strokeStyle = C.rose; ctx.lineWidth = 1.5; ctx.strokeRect(x - 1.5, top - 2, bw + 3, h + 4); }
    });
  }

  let lastIdx = -1;
  function draw(t) {
    const [w, h] = fit();
    ctx.clearRect(0, 0, w, h);
    const idx = Math.floor(Date.now() / CADENCE) % N;
    if (idx !== lastIdx) {
      lastIdx = idx;
      $('dec-idx').textContent = idx + 1;
      const dot = $('dec-dot');
      dot.classList.remove('is-on'); void dot.offsetWidth; dot.classList.add('is-on');
    }
    const pad = 6;
    if (state.step === 2) {
      // Deux pistes : le signal et sa copie décalée
      const lane = (h - pad * 3) / 2;
      const A = SEQ.map((_, i) => TRUE[i]);
      const B = SEQ.map((_, i) => TRUE[(i + state.shift) % N]);
      const ok = (i) => SEQ[i] === SEQ[(i + state.shift) % N];
      bars(A, pad, w - pad * 2, pad, lane, (i) => (ok(i) ? C.etoile : 'rgba(255,212,230,.35)'));
      bars(B, pad, w - pad * 2, pad * 2 + lane, lane, (i) => (ok(i) ? C.etoile : 'rgba(182,235,255,.35)'));
      return;
    }
    const vals = SEQ.map((_, i) => value(i, t));
    const top = 22;
    const H = h - top - pad;
    const color = (i, v) => {
      if (state.step === 4 && groupOf[i] >= 0 && groupOf[i] < state.readCount) return groupOf[i] % 2 ? C.rose : C.etoile;
      if (state.step >= 3) return v >= state.thr / 100 ? C.etoile : 'rgba(182,235,255,.45)';
      return C.ciel;
    };
    bars(vals, pad, w - pad * 2, top, H, color, state.step <= 1 ? idx : -1);
    if (state.step === 3) {
      const y = top + H - (state.thr / 100) * H;
      ctx.strokeStyle = C.rose; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); ctx.setLineDash([]);
    }
    if (state.step === 4) {
      // Étiquettes des groupes lus
      const gap = Math.max(1, (w - pad * 2) / N * 0.25);
      const bw = (w - pad * 2) / N - gap;
      ctx.font = 'bold 13px Pally, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = C.etoile; ctx.textBaseline = 'top';
      let start = 0;
      GROUPS.forEach((g, k) => {
        if (k < state.readCount) ctx.fillText(String(g), pad + (start + g / 2) * (bw + gap) - gap / 2, 2);
        start += g + 1;
      });
    }
  }
  function loop(t) { if (!document.hidden) draw(t); requestAnimationFrame(loop); }
  requestAnimationFrame(loop);
  updShift();
  $('o-match').textContent = '–';
  sync();
})();
