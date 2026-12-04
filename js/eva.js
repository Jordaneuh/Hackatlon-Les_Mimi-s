// Page de suivi de l'EVA : statut, chrono, carte du secteur 7, journal et images/relevés.
// Données : /api/eva (lecture publique). Rafraîchissement toutes les 20 s tant que l'EVA n'est pas terminée.
(() => {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (id) => document.getElementById(id);

  /* ---------- Ciel étoilé (version légère de la page d'accueil) ---------- */
  const canvas = $('stars');
  const ctx = canvas.getContext('2d');
  const colors = ['#FFD4E6', '#B6EBFF', '#FFE884', '#ffffff'];
  let stars = [];
  let cw;
  let ch;
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cw = canvas.clientWidth;
    ch = canvas.clientHeight;
    canvas.width = cw * dpr;
    canvas.height = ch * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    stars = Array.from({ length: Math.round((cw * ch) / 6000) }, () => ({
      x: Math.random() * cw, y: Math.random() * ch, r: Math.random() * 1.2 + 0.2,
      c: colors[(Math.random() * colors.length) | 0], a: Math.random() * 6, s: Math.random() * 0.02 + 0.004,
    }));
  }
  function drawStars() {
    ctx.clearRect(0, 0, cw, ch);
    for (const st of stars) {
      st.a += st.s;
      ctx.globalAlpha = 0.35 + Math.abs(Math.sin(st.a)) * 0.65;
      ctx.fillStyle = st.c;
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (!reduceMotion) requestAnimationFrame(drawStars);
  }
  resize();
  drawStars();
  window.addEventListener('resize', () => { resize(); if (reduceMotion) drawStars(); });

  /* ---------- Outils ---------- */
  const root = $('eva');
  const STATUS = { preparation: 'En préparation', en_cours: 'En cours', terminee: 'Terminée' };
  const TYPES = { deplacement: 'Déplacement', observation: 'Observation', prelevement: 'Prélèvement', image: 'Image', balise: 'Balise' };
  const COLS = 'ABCDEFGH';
  const ROWS = 5;
  const BASE = { x: 16, y: 74 }; // module d'atterrissage
  const TARGET = { x: 58, y: 40 }; // site Delta
  const NS = 'http://www.w3.org/2000/svg';

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const svg = (tag, attrs) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    return n;
  };
  const time = (iso) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }).replace(':', ' h ');
  const date = (iso) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const cell = (p) => `${COLS[Math.min(COLS.length - 1, Math.floor((p.x / 100) * COLS.length))]}${Math.min(ROWS, Math.floor((p.y / 100) * ROWS) + 1)}`;
  const pad = (n) => String(n).padStart(2, '0');
  const hms = (ms) => {
    const s = Math.max(0, Math.floor(ms / 1000));
    return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
  };
  // Coordonnées : x et y en % de la carte ; le calque SVG fait 100 × 62,5
  const mx = (p) => p.x;
  const my = (p) => (p.y / 100) * 62.5;

  /* ---------- Carte du secteur 7 ---------- */
  const overlay = $('eva-overlay');
  function drawGrid() {
    const g = svg('g', {});
    for (let i = 1; i < COLS.length; i++) g.append(svg('line', { x1: (i * 100) / COLS.length, y1: 0, x2: (i * 100) / COLS.length, y2: 62.5, class: 'grid-line' }));
    for (let j = 1; j < ROWS; j++) g.append(svg('line', { x1: 0, y1: (j * 62.5) / ROWS, x2: 100, y2: (j * 62.5) / ROWS, class: 'grid-line' }));
    for (let i = 0; i < COLS.length; i++) {
      const t = svg('text', { x: (i * 100) / COLS.length + 1, y: 3, class: 'grid-label' });
      t.textContent = COLS[i];
      g.append(t);
    }
    for (let j = 0; j < ROWS; j++) {
      const t = svg('text', { x: 1, y: (j * 62.5) / ROWS + 6.2, class: 'grid-label' });
      t.textContent = j + 1;
      g.append(t);
    }
    return g;
  }
  function tag(p, text, dx = 2.2, dy = -1.6) {
    const t = svg('text', { x: mx(p) + dx, y: my(p) + dy, class: 'map-tag' });
    t.textContent = text;
    return t;
  }

  /* Étapes = entrées du journal qui ont une position, dans l'ordre chronologique */
  let steps = [];
  let selected = null; // id de l'étape affichée dans la fiche
  const typeOf = (u) => (TYPES[u.type] ? u.type : 'deplacement');

  function drawMap(e) {
    steps = [...e.updates].filter((u) => typeof u.x === 'number').sort((a, b) => a.at.localeCompare(b.at));
    const layers = [drawGrid()];
    layers.push(svg('circle', { cx: mx(TARGET), cy: my(TARGET), r: 2.6, class: 'target', 'stroke-dasharray': '1 .8' }), tag(TARGET, 'Site Delta', 3, -2.6));
    layers.push(svg('rect', { x: mx(BASE) - 1.3, y: my(BASE) - 1.3, width: 2.6, height: 2.6, rx: 0.5, class: 'base' }), tag(BASE, 'Module', -3, 4.4));
    if (steps.length) {
      const path = [BASE, ...steps].map((p) => `${mx(p)},${my(p)}`).join(' ');
      layers.push(svg('polyline', { points: path, class: 'trace' }), svg('polyline', { points: path, class: 'trace-glow' }));
      const last = steps[steps.length - 1];
      $('eva-pos').textContent = `${e.status === 'terminee' ? 'dernière position' : 'position actuelle des astronautes'} : case ${cell(last)}, étape ${steps.length} (${time(last.at)} UTC)`;
    } else {
      $('eva-pos').textContent = "l'équipage est encore au module";
    }
    overlay.replaceChildren(...layers);

    // Un bouton par étape, posé à sa position sur la carte
    $('eva-pins').replaceChildren(
      ...steps.map((u, i) => {
        const t = typeOf(u);
        const b = el('button', `pin${i === steps.length - 1 ? ' is-now' : ''}`, String(i + 1));
        b.type = 'button';
        b.style.left = `${u.x}%`;
        b.style.top = `${u.y}%`;
        b.style.setProperty('--c', `var(--t-${t})`);
        b.dataset.id = u.id;
        b.setAttribute('aria-label', `Étape ${i + 1} : ${TYPES[t]}, ${time(u.at)} UTC${i === steps.length - 1 ? ', position actuelle' : ''}`);
        b.addEventListener('click', () => select(u.id));
        return b;
      }),
    );
    const used = [...new Set(steps.map(typeOf))];
    $('eva-legend').replaceChildren(
      ...used.map((t) => {
        const s = el('span', 'legend');
        const i = el('i', 'lg-type');
        i.style.setProperty('--c', `var(--t-${t})`);
        s.append(i, TYPES[t]);
        return s;
      }),
    );
    // Garde l'étape choisie par le visiteur ; sinon montre la plus récente
    select(steps.some((s) => s.id === selected) ? selected : steps.length ? steps[steps.length - 1].id : null, false);
  }

  function select(id, scroll = true) {
    selected = id;
    const i = steps.findIndex((s) => s.id === id);
    const box = $('eva-detail');
    box.hidden = i < 0;
    document.querySelectorAll('.pin').forEach((p) => p.setAttribute('aria-pressed', String(p.dataset.id === id)));
    document.querySelectorAll('#eva-log button').forEach((b) => b.setAttribute('aria-current', String(b.dataset.id === id)));
    if (i < 0) return;
    const u = steps[i];
    const t = typeOf(u);
    const badge = $('d-type');
    badge.textContent = TYPES[t];
    badge.style.setProperty('--c', `var(--t-${t})`);
    $('d-meta').textContent = `Étape ${i + 1} / ${steps.length} · ${time(u.at)} UTC · case ${cell(u)}`;
    $('d-text').textContent = u.text;
    const link = $('d-img-link');
    link.hidden = !u.image;
    if (u.image) {
      link.href = u.image;
      $('d-img').src = u.image;
      $('d-img').alt = u.text;
    }
    $('d-prev').disabled = i === 0;
    $('d-next').disabled = i === steps.length - 1;
    if (scroll && window.innerWidth < 1024) box.scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
  }
  const move = (d) => {
    const i = steps.findIndex((s) => s.id === selected);
    if (steps[i + d]) select(steps[i + d].id);
  };
  $('d-prev').addEventListener('click', () => move(-1));
  $('d-next').addEventListener('click', () => move(1));
  $('eva-detail').addEventListener('keydown', (ev) => {
    if (ev.key === 'ArrowLeft') move(-1);
    if (ev.key === 'ArrowRight') move(1);
  });

  /* ---------- Chrono ---------- */
  let evaData = null;
  function tick() {
    if (!evaData) return;
    const e = evaData;
    const lastAt = e.updates.length ? e.updates[0].at : e.startedAt;
    let ms = 0;
    if (e.status === 'terminee') ms = new Date(e.endedAt || lastAt) - new Date(e.startedAt);
    // En direct depuis le lancement réel ; sinon durée d'après le journal
    else if (e.status === 'en_cours') ms = e.startedReal ? Date.now() - new Date(e.startedReal) : new Date(lastAt) - new Date(e.startedAt);
    $('eva-clock').textContent = e.status === 'preparation' ? 'T – …' : `T+ ${hms(ms)}`;
  }
  setInterval(tick, 1000);

  /* ---------- Rendu (uniquement textContent : rien n'est interprété comme du HTML) ---------- */
  let seen = new Set();
  function render(e) {
    const first = !evaData;
    evaData = e;
    root.dataset.status = STATUS[e.status] ? e.status : 'en_cours';
    $('eva-status').textContent = STATUS[e.status] || 'En cours';
    $('eva-clock-label').textContent = e.status === 'terminee' ? 'Durée totale' : 'Temps écoulé';
    $('live-pill').classList.toggle('is-off', e.status !== 'en_cours');
    $('live-pill').textContent = e.status === 'en_cours' ? 'Direct' : STATUS[e.status];
    $('eva-code').textContent = e.code || 'EVA';
    $('eva-title').textContent = e.title || 'Sortie extravéhiculaire';
    $('eva-objective').textContent = e.objective || '';
    $('eva-site').textContent = e.site || '';
    $('eva-crew').replaceChildren(...(e.crew || '').split(',').map((n) => n.trim()).filter(Boolean).map((n) => el('span', 'crew-chip', n)));
    tick();

    // Journal : les entrées avec position sont des boutons qui montrent l'étape sur la carte
    const log = $('eva-log');
    log.replaceChildren(
      ...(e.updates.length
        ? e.updates.map((u) => {
            const li = el('li', !first && !seen.has(u.id) ? 'new' : '');
            const head = el('p', 'text-xs text-ciel/80', `${date(u.at)} · ${time(u.at)} UTC`);
            const body = el('p', 'mt-0.5 text-rose/90', u.text);
            if (typeof u.x === 'number') {
              head.append(el('span', 'ml-2 text-etoile', `· ${TYPES[typeOf(u)]} · case ${cell(u)}`));
              const b = el('button');
              b.type = 'button';
              b.dataset.id = u.id;
              b.append(head, body);
              b.addEventListener('click', () => {
                select(u.id, false);
                $('eva-map').scrollIntoView({ block: 'center', behavior: reduceMotion ? 'auto' : 'smooth' });
              });
              li.append(b);
            } else li.append(head, body);
            return li;
          })
        : [el('li', 'text-rose/60', "Pas encore de transmission de l'équipage.")]),
    );
    log.setAttribute('aria-busy', 'false');
    seen = new Set(e.updates.map((u) => u.id));
    drawMap(e);

    $('eva-media').replaceChildren(
      ...(e.media.length
        ? e.media.map((m) => {
            if (m.kind === 'image') {
              const li = el('li', 'm-image');
              const fig = el('figure', 'rounded-3xl menu-card p-3');
              const link = el('a', 'block overflow-hidden rounded-2xl');
              link.href = m.src;
              link.target = '_blank';
              link.rel = 'noopener';
              const img = el('img', 'w-full h-auto');
              img.src = m.src;
              img.alt = m.caption || m.title;
              img.loading = 'lazy';
              img.decoding = 'async';
              link.append(img);
              const cap = el('figcaption', 'mt-3 px-1');
              cap.append(el('p', 'font-bold text-rose', m.title), el('p', 'text-sm text-rose/60', `${m.caption ? m.caption + ' · ' : ''}${time(m.at)} UTC`));
              fig.append(link, cap);
              li.append(fig);
              return li;
            }
            const li = el('li', 'm-data');
            li.append(el('p', 'text-xs uppercase tracking-widest text-ciel/80', m.title));
            const v = el('p', 'mt-3');
            v.append(el('span', 'v', m.value), el('span', 'u', m.unit || ''));
            li.append(v, el('p', 'mt-2 text-xs text-rose/50', `Relevé à ${time(m.at)} UTC`));
            return li;
          })
        : [el('li', 'text-rose/60', 'Les premières images arriveront pendant la sortie.')]),
    );
  }

  /* ---------- Chargement et rafraîchissement ---------- */
  let timer = null;
  async function load() {
    try {
      const r = await fetch('/api/eva', { headers: { accept: 'application/json' }, cache: 'no-store' });
      if (!r.ok) throw new Error(r.status);
      render(await r.json());
      $('eva-refresh').textContent = `Mis à jour à ${new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
    } catch {
      $('eva-refresh').textContent = 'Liaison perdue, nouvel essai…';
      if (!evaData) $('eva-log').replaceChildren(el('li', 'text-rose/60', 'Le suivi est momentanément indisponible. Réessayez dans quelques instants.'));
    }
    clearTimeout(timer);
    // Recharge en continu tant que l'EVA n'est pas terminée, seulement si l'onglet est visible
    if (!evaData || evaData.status !== 'terminee') timer = setTimeout(() => { if (!document.hidden) load(); }, 20000);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && (!evaData || evaData.status !== 'terminee')) load(); });
  load();
})();
