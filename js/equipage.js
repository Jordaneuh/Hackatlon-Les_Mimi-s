// Statut de l'équipage en temps réel (#statut-equipage).
// Données : data/equipage.json, séparé de l'affichage. Le fichier est relu toutes les 60 s :
// modifier le JSON suffit à mettre la page à jour.
(() => {
  const root = document.getElementById('statut-equipage');
  if (!root) return;
  const grid = root.querySelector('[data-crew-grid]');
  const updated = root.querySelector('[data-crew-updated]');
  const summary = root.querySelector('[data-crew-summary]');
  const STATUTS = {
    repos: 'Au repos',
    service: 'En service',
    mission: 'En mission scientifique',
    eva: 'En sortie (EVA)',
    communication: 'En liaison avec le CCA',
  };
  const fmt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });
  const when = (iso) => `${fmt.format(new Date(iso)).replace(':', ' h ')} UTC`;
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const initials = (nom) => nom.replace(/^[A-Za-z]+\.\s*/, '').split(/[\s.]+/).filter(Boolean).map((p) => p[0]).join('').slice(0, 2).toUpperCase();

  function render(data) {
    const membres = Array.isArray(data.membres) ? data.membres : [];
    grid.replaceChildren(...membres.map((m) => {
      const statut = STATUTS[m.statut] ? m.statut : 'service';
      const li = el('li', 'crew-card');
      li.dataset.statut = statut;
      const head = el('div', 'flex items-start gap-3');
      head.append(el('span', 'crew-avatar', initials(m.nom || '')));
      const id = el('div', 'min-w-0');
      id.append(el('h3', 'font-bold text-rose text-lg leading-tight', m.nom), el('p', 'text-sm text-ciel', m.role));
      head.append(id);
      head.querySelector('.crew-avatar').setAttribute('aria-hidden', 'true');
      const badge = el('p', 'crew-badge', STATUTS[statut]);
      const dl = el('dl', 'crew-meta');
      const add = (k, v) => { const d = el('div'); d.append(el('dt', '', k), el('dd', '', v)); dl.append(d); };
      if (m.lieu) add('Lieu', m.lieu);
      if (m.dernierContact) {
        const d = el('div');
        const t = el('time', '', when(m.dernierContact));
        t.dateTime = m.dernierContact;
        const dd = el('dd');
        dd.append(t);
        d.append(el('dt', '', 'Dernier contact'), dd);
        dl.append(d);
      }
      li.append(head, badge, dl);
      if (m.note) li.append(el('p', 'mt-3 text-sm text-rose/75', m.note));
      return li;
    }));
    if (data.majLe) { updated.textContent = when(data.majLe); updated.dateTime = data.majLe; }
    if (summary && data.message) summary.textContent = data.message;
    delete grid.dataset.loading;
    root.setAttribute('aria-busy', 'false');
  }

  function load() {
    fetch('data/equipage.json', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then(render)
      .catch(() => { if (grid.dataset.loading) grid.replaceChildren(el('li', 'text-rose/70', 'Statut indisponible pour le moment. Nouvel essai dans une minute.')); });
  }
  load();
  setInterval(() => { if (!document.hidden) load(); }, 60000);
})();
