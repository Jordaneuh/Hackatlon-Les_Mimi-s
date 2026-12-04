// Commun aux pages du « Dossier secteur 7 » : ciel étoilé léger + page courante dans la navigation.
(() => {
  // Netlify peut servir et réécrire les liens sans « .html » (/decodeur) : on compare des noms normalisés
  const norm = (p) => p.split(/[?#]/)[0].split('/').pop().replace(/\.html$/, '') || 'index';
  const here = norm(location.pathname);
  document.querySelectorAll('.dossier-nav a').forEach((a) => {
    const href = a.getAttribute('href');
    if (!href.includes('#') && norm(href) === here) {
      a.setAttribute('aria-current', 'page');
      a.scrollIntoView({ block: 'nearest', inline: 'center' });
    }
  });

  const canvas = document.getElementById('stars');
  if (!canvas) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ctx = canvas.getContext('2d');
  const colors = ['#FFD4E6', '#B6EBFF', '#FFE884', '#ffffff'];
  let stars = [];
  let w;
  let h;
  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    stars = Array.from({ length: Math.round((w * h) / 7000) }, () => ({
      x: Math.random() * w, y: Math.random() * h, r: Math.random() * 1.2 + 0.2,
      c: colors[(Math.random() * colors.length) | 0], a: Math.random() * 6, s: Math.random() * 0.02 + 0.004,
    }));
  }
  function draw() {
    ctx.clearRect(0, 0, w, h);
    for (const s of stars) {
      s.a += s.s;
      ctx.globalAlpha = 0.35 + Math.abs(Math.sin(s.a)) * 0.65;
      ctx.fillStyle = s.c;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (!reduce) requestAnimationFrame(draw);
  }
  resize();
  draw();
  addEventListener('resize', () => { resize(); if (reduce) draw(); });
})();
