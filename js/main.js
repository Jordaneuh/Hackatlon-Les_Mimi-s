// Les Mimi's — interactions de la page d'accueil
(() => {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Ciel étoilé ---------- */
  const canvas = document.getElementById('stars');
  const ctx = canvas.getContext('2d');
  const colors = ['#FFD4E6', '#B6EBFF', '#FFE884', '#ffffff'];
  let stars = [];
  let w, h, dpr;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.round((w * h) / 5000);
    stars = Array.from({ length: count }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: Math.random() * 1.3 + 0.2,
      c: colors[Math.floor(Math.random() * colors.length)],
      a: Math.random(),
      s: Math.random() * 0.02 + 0.004,
      v: Math.random() * 0.15 + 0.02,
    }));
  }

  let scrollY = 0;
  function draw() {
    ctx.clearRect(0, 0, w, h);
    for (const st of stars) {
      st.a += st.s;
      const alpha = 0.35 + Math.abs(Math.sin(st.a)) * 0.65;
      const y = (st.y - scrollY * st.v) % h;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = st.c;
      ctx.beginPath();
      ctx.arc(st.x, y < 0 ? y + h : y, st.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (!reduceMotion) requestAnimationFrame(draw);
  }

  resize();
  draw();
  window.addEventListener('resize', () => { resize(); if (reduceMotion) draw(); });

  /* ---------- Header au scroll ---------- */
  const header = document.getElementById('header');
  const onScroll = () => {
    scrollY = window.scrollY;
    header.classList.toggle('scrolled', scrollY > 20);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- Menu mobile ---------- */
  const burger = document.getElementById('burger');
  const menu = document.getElementById('mobile-menu');
  const setMenu = (open) => {
    menu.classList.toggle('hidden', !open);
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? 'Fermer le menu' : 'Ouvrir le menu');
    burger.querySelector('.burger-open').classList.toggle('hidden', open);
    burger.querySelector('.burger-close').classList.toggle('hidden', !open);
    if (open) header.classList.add('scrolled');
    else onScroll();
  };
  burger.addEventListener('click', () => setMenu(menu.classList.contains('hidden')));
  menu.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => setMenu(false)));
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });
  window.matchMedia('(min-width: 768px)').addEventListener('change', (e) => { if (e.matches) setMenu(false); });

  /* ---------- Apparition au scroll ---------- */
  const reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && !reduceMotion) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.15 });
    reveals.forEach((el) => io.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add('visible'));
  }

  /* ---------- Compteurs du héro ---------- */
  document.querySelectorAll('[data-count]').forEach((el) => {
    const target = Number(el.dataset.count);
    if (reduceMotion) { el.textContent = target; return; }
    const start = performance.now();
    const duration = 1600;
    const tick = (now) => {
      const p = Math.min((now - start) / duration, 1);
      el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

  /* ---------- Jour de mission (lancement fictif : 1er nov. 2026) ---------- */
  const LAUNCH = new Date('2026-11-01T00:00:00');
  const day = Math.max(1, Math.floor((Date.now() - LAUNCH) / 86400000) + 1);
  document.getElementById('mission-day').textContent = 'Jour ' + String(day).padStart(3, '0');

  document.getElementById('year').textContent = new Date().getFullYear();
})();
