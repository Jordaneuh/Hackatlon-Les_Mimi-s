// Tableau de bord : horloge CCA, compteurs animés, incidents en direct (/api/incidents),
// chronologie filtrable et points d'intérêt du secteur 7.
(() => {
  const $ = (id) => document.getElementById(id);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const nf = new Intl.NumberFormat('fr-FR');

  // Horloge de mission : heure réelle transposée en 2079 (même règle que le reste du site)
  const OFFSET = (() => { const n = Date.now(); const d = new Date(n); d.setUTCFullYear(2079); return d.getTime() - n; })();
  const dateFmt = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  function tick() {
    const d = new Date(Date.now() + OFFSET);
    $('db-clock').textContent = d.toISOString().slice(11, 19);
    $('db-date').textContent = dateFmt.format(d);
  }
  tick();
  setInterval(tick, 1000);

  // Compteurs animés au premier affichage
  const counters = [...document.querySelectorAll('[data-count]')];
  const animate = (n) => {
    const end = +n.dataset.count;
    if (reduce) { n.textContent = nf.format(end); return; }
    const t0 = performance.now();
    const step = (t) => {
      const p = Math.min(1, (t - t0) / 1400);
      n.textContent = nf.format(Math.round(end * (1 - (1 - p) ** 3)));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  const io = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { animate(e.target); io.unobserve(e.target); } }));
  counters.forEach((c) => io.observe(c));

  // Incidents : lus en direct depuis le journal de bord
  fetch('/api/incidents', { headers: { accept: 'application/json' } })
    .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
    .then((list) => {
      const done = list.filter((i) => i.status === 'resolu').length;
      $('db-inc').textContent = `${done}/${list.length}`;
      $('db-inc-note').textContent = list.length - done ? `· ${list.length - done} en cours de suivi` : '· aucun en cours';
    })
    .catch(() => { $('db-inc-note').textContent = 'journal indisponible'; });

  // Chronologie filtrable
  const chips = [...document.querySelectorAll('.db-chip')];
  const items = [...document.querySelectorAll('#db-timeline li')];
  function filter(cat) {
    chips.forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.cat === cat)));
    let n = 0;
    items.forEach((li) => { const show = cat === 'tous' || li.dataset.cat === cat; li.hidden = !show; n += show; });
    $('db-count').textContent = `${n} événement${n > 1 ? 's' : ''} affiché${n > 1 ? 's' : ''}`;
  }
  chips.forEach((c) => c.addEventListener('click', () => filter(c.dataset.cat)));
  filter('tous');

  // Points d'intérêt : la légende met en évidence le point sur la carte
  const legend = [...document.querySelectorAll('.db-legend button')];
  const pois = [...document.querySelectorAll('#db-pois li')];
  legend.forEach((b) => b.addEventListener('click', () => {
    const on = b.getAttribute('aria-pressed') !== 'true';
    legend.forEach((x) => x.setAttribute('aria-pressed', String(on && x === b)));
    pois.forEach((p) => p.classList.toggle('is-on', on && p.dataset.poi === b.dataset.poi));
  }));
})();
