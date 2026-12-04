// Les Mimi's - interactions de la page d'accueil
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
  window.matchMedia('(min-width: 1024px)').addEventListener('change', (e) => { if (e.matches) setMenu(false); });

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

  /* ---------- Parallaxe de la tasse (souris, desktop seulement) ---------- */
  const art = document.getElementById('hero-art');
  if (art && !reduceMotion && window.matchMedia('(pointer: fine)').matches) {
    window.addEventListener('mousemove', (e) => {
      const x = (e.clientX / window.innerWidth - 0.5) * 18;
      const y = (e.clientY / window.innerHeight - 0.5) * 12;
      art.style.setProperty('--px', x.toFixed(1) + 'px');
      art.style.setProperty('--py', y.toFixed(1) + 'px');
    });
  }

  /* ---------- Compteurs du héro ---------- */
  document.querySelectorAll('[data-count]').forEach((el) => {
    const target = Number(el.dataset.count);
    const fmt = (n) => n.toLocaleString('fr-FR');
    if (reduceMotion) { el.textContent = fmt(target); return; }
    const start = performance.now();
    const duration = 1600;
    const tick = (now) => {
      const p = Math.min((now - start) / duration, 1);
      el.textContent = fmt(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

  /* ---------- Galerie : lightbox ---------- */
  const lb = document.getElementById('lightbox');
  const items = [...document.querySelectorAll('.g-open')];
  if (lb && items.length) {
    const img = lb.querySelector('.lb-img');
    const title = lb.querySelector('.lb-title');
    const meta = lb.querySelector('.lb-meta');
    const count = lb.querySelector('.lb-count');
    let current = 0;

    const show = (i) => {
      current = (i + items.length) % items.length;
      const d = items[current].dataset;
      img.classList.add('loading');
      img.onload = () => img.classList.remove('loading');
      img.src = d.full;
      img.alt = items[current].querySelector('img').alt;
      title.textContent = d.title;
      meta.textContent = `${d.place} · ${d.date} · ${d.astro}`;
      count.textContent = `${current + 1} / ${items.length}`;
      // Précharge l'image suivante
      new Image().src = items[(current + 1) % items.length].dataset.full;
    };

    lb.classList.toggle('single', items.length < 2);
    items.forEach((btn, i) => btn.addEventListener('click', () => { show(i); lb.showModal(); }));
    lb.querySelector('.lb-close').addEventListener('click', () => lb.close());
    lb.querySelector('.lb-prev').addEventListener('click', () => show(current - 1));
    lb.querySelector('.lb-next').addEventListener('click', () => show(current + 1));
    // Clic en dehors de l'image = fermer
    lb.addEventListener('click', (e) => { if (e.target === lb || e.target.classList.contains('lb-inner')) lb.close(); });
    lb.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') show(current - 1);
      if (e.key === 'ArrowRight') show(current + 1);
    });
    // Swipe sur mobile
    let startX = null;
    lb.addEventListener('touchstart', (e) => { startX = e.touches[0].clientX; }, { passive: true });
    lb.addEventListener('touchend', (e) => {
      if (startX === null) return;
      const dx = e.changedTouches[0].clientX - startX;
      if (Math.abs(dx) > 50) show(current + (dx < 0 ? 1 : -1));
      startX = null;
    });
    // Empêche le défilement de la page derrière
    lb.addEventListener('close', () => { document.documentElement.style.overflow = ''; });
    items.forEach((btn) => btn.addEventListener('click', () => { document.documentElement.style.overflow = 'hidden'; }));
  }

  /* ---------- Barre de défilement fusée ---------- */
  const track = document.getElementById('rocket-track');
  const rocket = document.getElementById('rocket');
  if (track && rocket && getComputedStyle(track).display !== 'none') {
    const maxScroll = () => document.documentElement.scrollHeight - window.innerHeight;
    const travel = () => track.clientHeight - rocket.offsetHeight;
    let lastY = window.scrollY;
    let stopTimer;

    const place = () => {
      const max = maxScroll();
      const p = max > 0 ? window.scrollY / max : 0;
      rocket.style.transform = `translateY(${(p * travel()).toFixed(1)}px)`;
      // La fusée pointe dans le sens du défilement, la flamme s'allume
      const dy = window.scrollY - lastY;
      if (dy !== 0) rocket.classList.toggle('down', dy > 0);
      lastY = window.scrollY;
      rocket.classList.add('moving');
      clearTimeout(stopTimer);
      stopTimer = setTimeout(() => rocket.classList.remove('moving'), 180);
    };
    const scrollToRatio = (p, behavior) => {
      window.scrollTo({ top: Math.min(1, Math.max(0, p)) * maxScroll(), behavior });
    };

    window.addEventListener('scroll', place, { passive: true });
    window.addEventListener('resize', place);
    place();
    rocket.classList.remove('moving');

    // Glisser la fusée
    let grabOffset = null;
    const onDrag = (e) => {
      const y = e.clientY - track.getBoundingClientRect().top - grabOffset;
      scrollToRatio(y / travel(), 'instant');
    };
    const release = () => {
      grabOffset = null;
      document.documentElement.classList.remove('dragging-rocket');
      window.removeEventListener('pointermove', onDrag);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
    };
    rocket.addEventListener('pointerdown', (e) => {
      grabOffset = e.clientY - rocket.getBoundingClientRect().top;
      document.documentElement.classList.add('dragging-rocket');
      window.addEventListener('pointermove', onDrag);
      window.addEventListener('pointerup', release);
      window.addEventListener('pointercancel', release);
      e.preventDefault();
      e.stopPropagation();
    });
    rocket.addEventListener('dragstart', (e) => e.preventDefault());

    // Cliquer sur le rail = y aller
    track.addEventListener('pointerdown', (e) => {
      const y = e.clientY - track.getBoundingClientRect().top - rocket.offsetHeight / 2;
      scrollToRatio(y / travel(), 'smooth');
    });
  }

  /* ---------- Veille du signal : « Dernière alerte » ----------
     Les données viennent de /api/alerte. En confidentiel, le serveur n'envoie que l'accroche
     et les heures des mises à jour : on affiche des lignes caviardées à la place du texte. */
  const veille = document.getElementById('veille');
  if (veille) {
    const $v = (id) => document.getElementById(id);
    const LEVEL = { veille: 'Sous surveillance', anomalie: 'Anomalie', critique: 'Critique', clos: 'Alerte close' };
    const fmtV = (iso) => {
      const d = new Date(iso);
      const date = d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
      const time = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }).replace(':', ' h ');
      return `${date} · ${time} UTC`;
    };
    const mk = (tag, cls, text) => {
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      if (text != null) n.textContent = text;
      return n;
    };

    function renderAlert(a) {
      const isPublic = a.visibility === 'public';
      veille.dataset.visibility = isPublic ? 'public' : 'confidentiel';
      veille.dataset.level = LEVEL[a.level] ? a.level : 'anomalie';
      $v('veille-level').textContent = LEVEL[a.level] || 'Anomalie';
      $v('veille-code').textContent = a.code || '';
      if (a.detectedAt) $v('veille-detected').textContent = fmtV(a.detectedAt);
      if (a.updatedAt) $v('veille-updated').textContent = fmtV(a.updatedAt);
      if (a.teaser) $v('veille-teaser').textContent = a.teaser;
      if (isPublic) {
        $v('veille-title').textContent = a.title || 'Signal anormal détecté';
        $v('veille-summary').textContent = a.summary || '';
        $v('veille-source').textContent = a.source || 'Non précisée';
      }
      const updates = a.updates || [];
      $v('veille-count').textContent = updates.length;
      $v('veille-updates').replaceChildren(
        ...(updates.length
          ? updates.map((u) => {
              const li = mk('li');
              li.append(mk('p', 'text-xs text-ciel/80', fmtV(u.at)));
              if (isPublic && u.text) li.append(mk('p', 'mt-0.5 text-rose/85', u.text));
              else {
                // Longueur variable pour que les lignes caviardées aient l'air réelles
                const bar = mk('p', 'mt-0.5 redacted', '█'.repeat(18 + ((u.id || '').length * 7 + updates.indexOf(u) * 11) % 22));
                bar.setAttribute('aria-label', 'Contenu classifié');
                li.append(bar);
              }
              return li;
            })
          : [mk('li', 'text-rose/60', 'Aucune mise à jour pour le moment.')]),
      );
    }

    fetch('/api/alerte', { headers: { accept: 'application/json' } })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then(renderAlert)
      // Sans API (aperçu local), on garde la version confidentielle écrite dans le HTML
      .catch(() => renderAlert({ visibility: 'confidentiel', level: 'anomalie', code: 'SIG-0412', updates: [{ id: 'MAJ-001', at: '2079-03-12T15:37:00Z' }, { id: 'MAJ-002', at: '2079-03-12T16:10:00Z' }] }));
  }

  /* ---------- Journal de bord technique ---------- */
  const journalList = document.getElementById('journal-list');
  if (journalList) {
    const summary = document.getElementById('journal-summary');
    const filters = [...document.querySelectorAll('.journal-filter')];
    const SEV = { faible: 'Gravité faible', moyenne: 'Gravité moyenne', haute: 'Gravité haute' };
    const ST = { detecte: 'Détecté', en_cours: 'En cours', resolu: 'Résolu' };
    let incidents = [];
    let filter = 'all';

    // Crée un élément avec ses classes et son texte (jamais de HTML injecté)
    const el = (tag, cls, text) => {
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      if (text != null) n.textContent = text;
      return n;
    };
    const fmt = (iso) => {
      const d = new Date(iso);
      const date = d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
      const time = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }).replace(':', ' h ');
      return `${date} · ${time} UTC`;
    };

    const stat = (value, label, cls) => {
      // dt (libellé) puis dd (valeur) dans le HTML, affichés valeur au-dessus
      const box = el('div', `flex flex-col-reverse rounded-2xl px-4 py-3 text-center ${cls}`);
      box.append(el('dt', 'text-xs uppercase tracking-widest opacity-80', label), el('dd', 'text-2xl font-bold', value));
      return box;
    };

    const renderSummary = () => {
      const open = incidents.filter((i) => i.status !== 'resolu').length;
      summary.replaceChildren(
        stat(String(open), 'en cours', open ? 'bg-etoile text-nuit' : 'menu-card text-rose'),
        stat(String(incidents.length - open), 'résolus', 'menu-card text-ciel'),
      );
    };

    const card = (inc) => {
      const li = el('li', 'reveal visible');
      const art = el('article', `incident rounded-3xl menu-card p-5 sm:p-6${inc.severity === 'haute' && inc.status !== 'resolu' ? ' is-critical' : ''}`);
      art.setAttribute('aria-labelledby', `${inc.id}-title`);

      const top = el('div', 'flex flex-wrap items-center gap-x-3 gap-y-2');
      top.append(el('span', 'font-mono text-xs text-ciel/80', inc.id));
      const time = el('time', 'text-sm text-rose/60', fmt(inc.detectedAt));
      time.dateTime = inc.detectedAt;
      top.append(time);
      const badges = el('span', 'flex flex-wrap gap-2 sm:ml-auto');
      badges.append(el('span', `badge sev-${inc.severity}`, SEV[inc.severity]), el('span', `badge st-${inc.status}`, ST[inc.status]));
      top.append(badges);

      const title = el('h3', 'mt-3 text-xl font-bold text-rose', inc.title);
      title.id = `${inc.id}-title`;
      const nature = el('p', 'mt-1 text-sm text-etoile', inc.nature);
      const desc = el('p', 'mt-3 text-rose/80', inc.description);
      art.append(top, title, nature, desc);

      if (inc.resolution) {
        const box = el('div', 'mt-4 rounded-2xl bg-nuit/40 p-4');
        box.append(
          el('p', 'text-xs uppercase tracking-widest text-ciel mb-1', inc.status === 'resolu' ? 'Résolution' : 'Action en cours'),
          el('p', 'text-sm text-rose/85', inc.resolution),
        );
        art.append(box);
      }

      if (inc.history?.length) {
        const det = el('details', 'mt-4');
        const sum = el('summary', 'inline-flex items-center gap-2 text-sm font-medium text-ciel hover:text-etoile');
        sum.append(el('span', null, `Historique (${inc.history.length} mise${inc.history.length > 1 ? 's' : ''} à jour)`));
        const chev = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        chev.setAttribute('viewBox', '0 0 24 24');
        chev.setAttribute('class', 'chev w-4 h-4');
        chev.setAttribute('aria-hidden', 'true');
        chev.innerHTML = '<path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>';
        sum.append(chev);
        const ol = el('ol', 'timeline mt-4 space-y-3');
        [...inc.history].reverse().forEach((h) => {
          const item = el('li', `t-${h.status}`);
          const head = el('p', 'text-sm');
          const t = el('time', 'text-rose/60', fmt(h.at));
          t.dateTime = h.at;
          head.append(t, document.createTextNode(' · '), el('span', 'font-bold text-rose', ST[h.status]));
          item.append(head);
          if (h.note) item.append(el('p', 'text-sm text-rose/75', h.note));
          ol.append(item);
        });
        det.append(sum, ol);
        art.append(det);
      }
      li.append(art);
      return li;
    };

    const render = () => {
      const shown = incidents.filter((i) => filter === 'all' || (filter === 'resolu' ? i.status === 'resolu' : i.status !== 'resolu'));
      journalList.replaceChildren(
        ...(shown.length ? shown.map(card) : [el('li', 'rounded-3xl menu-card p-6 text-rose/70', filter === 'open' ? 'Aucun incident en cours. Tout est nominal à bord.' : 'Aucun incident à afficher.')]),
      );
    };

    filters.forEach((b) =>
      b.addEventListener('click', () => {
        filter = b.dataset.filter;
        filters.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        render();
      }),
    );

    fetch('/api/incidents', { headers: { accept: 'application/json' } })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((data) => {
        incidents = data;
        renderSummary();
        render();
      })
      .catch(() => {
        journalList.replaceChildren(el('li', 'rounded-3xl menu-card p-6 text-rose/70', 'Le journal est momentanément indisponible. Réessayez dans quelques instants.'));
      })
      .finally(() => journalList.setAttribute('aria-busy', 'false'));
  }

  /* ---------- Mode dégradé : tempête solaire ----------
     La classe html.signal-degrade porte tous les effets CSS.
     Ici : bouton de bascule (mémorisé), signal qui fluctue dans le bandeau,
     et texte corrompu quelques instants puis restauré. */
  const root = document.documentElement;
  const levelEl = document.getElementById('signal-level');
  const latencyEl = document.getElementById('signal-latency');
  const lostEl = document.getElementById('signal-lost');
  const GLYPHS = '▓▒░█#@%&$?!/\\<>~^*01';
  const corruptTargets = 'main h2, main h3, main p, .nav-link';
  let signalTimer = null;
  let corruptTimer = null;
  const pending = new Set(); // corruptions en cours, à restaurer si on coupe la tempête

  const rand = (min, max) => min + Math.random() * (max - min);
  const garble = (s) => [...s].map((c) => (c === ' ' ? c : GLYPHS[(Math.random() * GLYPHS.length) | 0])).join('');

  function tickSignal() {
    const level = Math.round(rand(8, 38));
    levelEl.textContent = level;
    const sec = Math.round(rand(190, 320));
    latencyEl.textContent = `+${Math.floor(sec / 60)} min ${String(sec % 60).padStart(2, '0')} s`;
    lostEl.hidden = level > 15;
    signalTimer = setTimeout(tickSignal, rand(900, 2200));
  }

  // Remplace un petit morceau de texte visible par des parasites, puis le restaure
  function corruptOnce() {
    const visible = [...document.querySelectorAll(corruptTargets)].filter((n) => {
      const r = n.getBoundingClientRect();
      return r.bottom > 0 && r.top < innerHeight && r.width > 0;
    });
    const target = visible[(Math.random() * visible.length) | 0];
    if (target) {
      const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT, {
        acceptNode: (n) => (n.data.trim().length > 4 && !n.parentElement.closest('.corrupt') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
      });
      const nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      const node = nodes[(Math.random() * nodes.length) | 0];
      if (node) {
        const len = Math.min(node.data.length, Math.round(rand(3, 9)));
        const start = Math.floor(Math.random() * (node.data.length - len + 1));
        const mid = node.splitText(start);
        mid.splitText(len);
        const original = mid.data;
        const span = document.createElement('span');
        span.className = 'corrupt';
        span.setAttribute('aria-hidden', 'true');
        span.textContent = garble(original);
        mid.replaceWith(span);
        const restore = () => {
          pending.delete(restore);
          const parent = span.parentNode;
          if (!parent) return;
          span.replaceWith(document.createTextNode(original));
          parent.normalize();
        };
        pending.add(restore);
        setTimeout(restore, rand(140, 320));
      }
    }
    corruptTimer = setTimeout(corruptOnce, rand(700, 2200));
  }

  function startStorm() {
    if (signalTimer) return;
    tickSignal();
    if (!reduceMotion) corruptTimer = setTimeout(corruptOnce, 1200);
  }
  function stopStorm() {
    clearTimeout(signalTimer);
    clearTimeout(corruptTimer);
    signalTimer = corruptTimer = null;
    [...pending].forEach((restore) => restore());
  }

  function setSignal(degraded) {
    root.classList.toggle('signal-degrade', degraded);
    try { localStorage.setItem('mimis-signal', degraded ? 'degrade' : 'normal'); } catch (e) { /* stockage indisponible */ }
    degraded ? startStorm() : stopStorm();
  }

  document.querySelectorAll('.signal-toggle').forEach((btn) =>
    btn.addEventListener('click', () => setSignal(btn.dataset.signal === 'degrade')),
  );
  if (root.classList.contains('signal-degrade')) startStorm();

  document.getElementById('year').textContent = new Date().getFullYear();
})();
