// Page découverte : liste des mises à jour chargée depuis data/decouverte.json (plus récente en premier).
(() => {
  const list = document.getElementById('nova-updates');
  if (!list) return;
  const fmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });
  const SAFE = /^(?:[a-z0-9-]+\.html(?:#[\w-]+)?|#[\w-]+|https:\/\/[^\s"'<>]+)$/i;
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

  fetch('data/decouverte.json', { cache: 'no-store' })
    .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
    .then(({ updates = [] }) => {
      list.replaceChildren();
      updates.slice().sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).forEach((u, i) => {
        const li = el('li', i === 0 ? 'is-new' : '');
        const t = el('time', '', `${fmt.format(new Date(u.at)).replace(':', ' h ')} UTC`);
        t.dateTime = u.at;
        li.append(t, el('h3', '', u.title), el('p', '', u.text));
        if (u.link && SAFE.test(u.link.href)) {
          const a = el('a', 'nova-link', u.link.label || 'En savoir plus');
          a.href = u.link.href;
          li.querySelector('p').append(' ', a);
        }
        list.append(li);
      });
    })
    .catch(() => { list.replaceChildren(el('li', 'text-rose/60', 'Les mises à jour ne sont pas disponibles pour le moment.')); });
})();
