// Fact-checking interactif : cartes chargées depuis data/rumeurs.json.
// Le visiteur révèle le verdict (carte qui se retourne), peut filtrer et partager chaque carte (#id).
(() => {
  const grid = document.getElementById('fc-grid');
  if (!grid) return;
  const VERDICTS = { faux: 'Faux', vrai: 'Vrai', trompeur: 'Trompeur' };
  const SAFE = /^(?:[a-z0-9-]+\.html(?:#[\w-]+)?|#[\w-]+|https:\/\/[^\s"'<>]+)$/i;
  const fmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const toast = document.getElementById('fc-toast');
  let toastTimer;
  const notify = (msg) => { toast.textContent = msg; toast.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { toast.hidden = true; }, 2400); };

  function flip(card, open) {
    card.classList.toggle('is-open', open);
    card.querySelector('.fc-reveal').setAttribute('aria-expanded', String(open));
    card.querySelector('.fc-reveal').textContent = open ? 'Masquer le verdict' : 'Révéler le verdict';
    card.querySelector('.fc-back').hidden = !open;
  }

  async function share(r) {
    const url = `${location.origin}${location.pathname}#${r.id}`;
    const text = `${VERDICTS[r.verdict]} : ${r.affirmation.replace(/[«»]/g, '').trim()}`;
    try {
      if (navigator.share) { await navigator.share({ title: 'Vrai ou faux · Mission AURORA', text, url }); return; }
      await navigator.clipboard.writeText(url);
      notify('Lien de la carte copié');
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      notify(url);
    }
  }

  function card(r) {
    const li = el('li', 'fc-card');
    li.id = r.id;
    li.dataset.verdict = r.verdict;
    const front = el('div', 'fc-front');
    const date = el('time', 'fc-date', fmt.format(new Date(r.date)));
    date.dateTime = r.date;
    front.append(el('p', 'fc-kicker', 'Rumeur'), el('h2', 'fc-claim', r.affirmation), date);

    const back = el('div', 'fc-back');
    back.id = `${r.id}-verdict`;
    back.hidden = true;
    back.append(el('p', 'fc-verdict', VERDICTS[r.verdict]), el('p', 'fc-why', r.explication));
    if (r.source) {
      const src = el('p', 'fc-source', 'Source : ');
      if (SAFE.test(r.source.href || '')) { const a = el('a', '', r.source.label); a.href = r.source.href; src.append(a); } else src.append(r.source.label);
      back.append(src);
    }

    const actions = el('div', 'fc-actions');
    const reveal = el('button', 'fc-reveal', 'Révéler le verdict');
    reveal.type = 'button';
    reveal.setAttribute('aria-expanded', 'false');
    reveal.setAttribute('aria-controls', back.id);
    reveal.addEventListener('click', () => flip(li, !li.classList.contains('is-open')));
    const shareBtn = el('button', 'fc-share', 'Partager');
    shareBtn.type = 'button';
    shareBtn.setAttribute('aria-label', `Partager la carte : ${r.affirmation}`);
    shareBtn.addEventListener('click', () => share(r));
    actions.append(reveal, shareBtn);

    li.append(front, back, actions);
    return li;
  }

  // Filtres
  const filters = [...document.querySelectorAll('[data-filter]')];
  function applyFilter(v) {
    filters.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.filter === v)));
    grid.querySelectorAll('.fc-card').forEach((c) => { c.hidden = v !== 'tous' && c.dataset.verdict !== v; });
  }
  filters.forEach((b) => b.addEventListener('click', () => applyFilter(b.dataset.filter)));
  document.getElementById('fc-all')?.addEventListener('click', () => {
    const cards = [...grid.querySelectorAll('.fc-card:not([hidden])')];
    const open = cards.some((c) => !c.classList.contains('is-open'));
    cards.forEach((c) => flip(c, open));
  });

  fetch('data/rumeurs.json', { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
    .then((data) => {
      const list = (data.rumeurs || []).filter((r) => r.id && VERDICTS[r.verdict]).sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
      grid.replaceChildren(...list.map(card));
      const counts = list.reduce((acc, r) => { acc[r.verdict] = (acc[r.verdict] || 0) + 1; return acc; }, {});
      filters.forEach((b) => { const n = b.dataset.filter === 'tous' ? list.length : counts[b.dataset.filter] || 0; b.querySelector('span').textContent = n; });
      // Lien partagé : ouvrir directement la carte visée
      const target = location.hash && document.getElementById(location.hash.slice(1));
      if (target && target.classList.contains('fc-card')) { flip(target, true); target.scrollIntoView({ block: 'center' }); target.focus?.(); }
    })
    .catch(() => { grid.replaceChildren(el('li', 'text-rose/70', 'Les vérifications ne sont pas disponibles pour le moment.')); });
})();
