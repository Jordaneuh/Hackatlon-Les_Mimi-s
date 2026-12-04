// Admin du journal de bord : connexion + création / mise à jour / suppression d'incidents.
// La sécurité est côté serveur (cookie de session HttpOnly) : cette page ne fait qu'appeler l'API.
(() => {
  const $ = (id) => document.getElementById(id);
  const loginView = $('login-view');
  const adminView = $('admin-view');
  const logoutBtn = $('logout');
  const flash = $('flash');
  const form = $('incident-form');
  const list = $('admin-list');
  const ST = { detecte: 'Détecté', en_cours: 'En cours', resolu: 'Résolu' };
  const SEV = { faible: 'Faible', moyenne: 'Moyenne', haute: 'Haute' };

  let incidents = [];
  let editingId = null;

  /* ---------- Outils ---------- */
  async function api(path, { method = 'GET', body } = {}) {
    const res = await fetch(`/api/${path}`, {
      method,
      credentials: 'same-origin',
      headers: body ? { 'content-type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && path !== 'login') {
      showLogin();
      throw new Error('Session expirée, reconnectez-vous.');
    }
    if (!res.ok) throw new Error(data.error || `Erreur ${res.status}`);
    return data;
  }

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };

  // Les champs datetime-local sont saisis et affichés en UTC
  const toInput = (iso) => (iso ? iso.slice(0, 16) : '');
  const fromInput = (v) => (v ? `${v}:00Z` : undefined);
  // Heure par défaut : maintenant, transposé en 2079 (temps de mission)
  const missionNow = () => `2079${new Date().toISOString().slice(4, 16)}`;
  const fmt = (iso) =>
    new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });

  let flashTimer;
  function notify(msg, ok = true) {
    flash.textContent = msg;
    flash.className = `mb-6 rounded-2xl px-4 py-3 text-sm font-medium ${ok ? 'bg-ciel/15 text-ciel' : 'bg-rose text-bordeaux'}`;
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => flash.classList.add('hidden'), 5000);
  }

  /* ---------- Vues ---------- */
  function showLogin() {
    adminView.hidden = true;
    logoutBtn.hidden = true;
    loginView.hidden = false;
    $('password').focus();
  }
  async function showAdmin() {
    loginView.hidden = true;
    adminView.hidden = false;
    logoutBtn.hidden = false;
    resetForm();
    await Promise.all([refresh(), loadAlert(), loadEva()]);
  }

  /* ---------- Suivi de l'EVA ---------- */
  const evaForm = $('eva-form');
  let evaPos = null; // { x, y } en % de la carte
  const marker = $('e-marker');

  function setPos(p) {
    evaPos = p;
    marker.setAttribute('visibility', p ? 'visible' : 'hidden');
    if (p) {
      marker.setAttribute('cx', p.x);
      marker.setAttribute('cy', (p.y / 100) * 62.5);
    }
    $('e-pos').textContent = p ? `${p.x} % / ${p.y} %` : 'aucune (cliquez sur la carte)';
    $('e-pos-clear').hidden = !p;
  }
  $('e-map').addEventListener('click', (ev) => {
    const r = ev.currentTarget.getBoundingClientRect();
    const round = (v) => Math.round(Math.min(100, Math.max(0, v)) * 10) / 10;
    setPos({ x: round(((ev.clientX - r.left) / r.width) * 100), y: round(((ev.clientY - r.top) / r.height) * 100) });
  });
  $('e-pos-clear').addEventListener('click', () => setPos(null));
  $('m-kind').addEventListener('change', () => {
    $('m-image-fields').hidden = $('m-kind').value !== 'image';
    $('m-data-fields').hidden = $('m-kind').value === 'image';
  });

  function fillEva(e) {
    $('e-status').value = e.status;
    $('e-code').value = e.code || '';
    $('e-started').value = toInput(e.startedAt);
    $('e-title').value = e.title || '';
    $('e-site').value = e.site || '';
    $('e-crew').value = e.crew || '';
    $('e-objective').value = e.objective || '';
    $('e-update').value = '';
    $('e-type').value = 'deplacement';
    $('e-image').value = '';
    // Heure proposée : 10 min après la dernière entrée (l'EVA suit son propre fil horaire)
    const latest = [...e.updates, ...e.media].map((i) => i.at).sort().pop() || e.startedAt;
    $('e-at').value = latest ? toInput(new Date(Date.parse(latest) + 10 * 60e3).toISOString()) : missionNow();
    ['m-title', 'm-value', 'm-unit', 'm-src', 'm-caption'].forEach((id) => ($(id).value = ''));
    $('m-kind').value = '';
    $('m-kind').dispatchEvent(new Event('change'));
    setPos(null);
    const items = [
      ...e.updates.map((u) => ({ kind: 'log', id: u.id, at: u.at, text: u.text + (typeof u.x === 'number' ? ` (${u.type || 'deplacement'}, position ${u.x} % / ${u.y} %)` : '') })),
      ...e.media.map((m) => ({ kind: 'media', id: m.id, at: m.at, text: m.kind === 'image' ? `Image : ${m.title} (${m.src})` : `Relevé : ${m.title} = ${m.value} ${m.unit}` })),
    ].sort((a, b) => b.at.localeCompare(a.at));
    $('eva-count').textContent = items.length;
    $('eva-items').replaceChildren(
      ...items.map((it) => {
        const li = el('li', 'flex items-start justify-between gap-3 rounded-xl border border-rose/10 p-3');
        const txt = el('div');
        txt.append(el('p', 'text-xs text-ciel/80', `${it.id} · ${fmt(it.at)} UTC`), el('p', 'text-rose/85', it.text));
        const del = el('button', 'btn btn-danger text-xs py-1 px-3 shrink-0', 'Retirer');
        del.type = 'button';
        del.addEventListener('click', async () => {
          if (!confirm(`Retirer ${it.id} de la page EVA ?`)) return;
          try {
            fillEva(await api(`eva/${it.kind}/${it.id}`, { method: 'DELETE' }));
            notify(`${it.id} retiré.`);
          } catch (err) {
            notify(err.message, false);
          }
        });
        li.append(txt, del);
        return li;
      }),
    );
  }

  async function loadEva() {
    try {
      fillEva(await api('eva'));
    } catch (e) {
      notify(e.message, false);
    }
  }

  evaForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errBox = $('eva-error');
    errBox.hidden = true;
    const body = {
      status: $('e-status').value,
      code: $('e-code').value,
      startedAt: fromInput($('e-started').value),
      title: $('e-title').value,
      site: $('e-site').value,
      crew: $('e-crew').value,
      objective: $('e-objective').value,
      update: $('e-update').value,
      type: $('e-type').value,
      image: $('e-image').value.trim(),
      at: fromInput($('e-at').value),
    };
    if (evaPos) {
      if (!body.update.trim()) {
        errBox.textContent = 'Écrivez un message pour accompagner la nouvelle position.';
        errBox.hidden = false;
        return;
      }
      Object.assign(body, evaPos);
    }
    const kind = $('m-kind').value;
    if (kind) {
      body.media = kind === 'image'
        ? { kind, title: $('m-title').value, src: $('m-src').value, caption: $('m-caption').value }
        : { kind, title: $('m-title').value, value: $('m-value').value, unit: $('m-unit').value };
    }
    const btn = $('eva-save');
    btn.disabled = true;
    try {
      fillEva(await api('eva', { method: 'PUT', body }));
      notify('Page EVA mise à jour.');
    } catch (err) {
      errBox.textContent = err.message;
      errBox.hidden = false;
    } finally {
      btn.disabled = false;
    }
  });

  /* ---------- Alerte de veille ---------- */
  const alertForm = $('alert-form');
  let alertState = null;

  function fillAlert(a) {
    alertState = a;
    $(a.visibility === 'public' ? 'vis-pub' : 'vis-conf').checked = true;
    $('a-level').value = a.level || 'anomalie';
    $('a-code').value = a.code || '';
    $('a-detected').value = toInput(a.detectedAt);
    $('a-teaser').value = a.teaser || '';
    $('a-title').value = a.title || '';
    $('a-source').value = a.source || '';
    $('a-summary').value = a.summary || '';
    $('a-update').value = '';
    $('a-at').value = missionNow();
    const updates = a.updates || [];
    $('alert-count').textContent = updates.length;
    $('alert-updates').replaceChildren(
      ...updates.map((u) => {
        const li = el('li', 'flex items-start justify-between gap-3 rounded-xl border border-rose/10 p-3');
        const txt = el('div');
        txt.append(el('p', 'text-xs text-ciel/80', `${u.id} · ${fmt(u.at)} UTC`), el('p', 'text-rose/85', u.text || ''));
        const del = el('button', 'btn btn-danger text-xs py-1 px-3 shrink-0', 'Retirer');
        del.type = 'button';
        del.addEventListener('click', async () => {
          if (!confirm(`Retirer la mise à jour ${u.id} ?`)) return;
          try {
            fillAlert(await api(`alerte/updates/${u.id}`, { method: 'DELETE' }));
            notify(`${u.id} retirée.`);
          } catch (e) {
            notify(e.message, false);
          }
        });
        li.append(txt, del);
        return li;
      }),
    );
  }

  async function loadAlert() {
    try {
      fillAlert(await api('alerte'));
    } catch (e) {
      notify(e.message, false);
    }
  }

  alertForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errBox = $('alert-error');
    errBox.hidden = true;
    const f = new FormData(alertForm);
    const body = {
      visibility: f.get('visibility'),
      level: f.get('level'),
      code: f.get('code'),
      detectedAt: fromInput(f.get('detectedAt')),
      teaser: f.get('teaser'),
      title: f.get('title'),
      source: f.get('source'),
      summary: f.get('summary'),
      update: f.get('update'),
      at: fromInput(f.get('at')),
    };
    const goingPublic = alertState && alertState.visibility !== 'public' && body.visibility === 'public';
    if (goingPublic && !body.title.trim()) {
      errBox.textContent = 'Ajoutez un titre avant de rendre l\'alerte publique.';
      errBox.hidden = false;
      return;
    }
    if (goingPublic && !confirm('Rendre l\'alerte publique ? Le titre, le résumé, la source et le texte des mises à jour seront visibles par tous les visiteurs.')) return;
    const btn = $('alert-save');
    btn.disabled = true;
    try {
      fillAlert(await api('alerte', { method: 'PUT', body }));
      notify(goingPublic ? 'Alerte rendue publique sur le site.' : 'Alerte enregistrée.');
    } catch (err) {
      errBox.textContent = err.message;
      errBox.hidden = false;
    } finally {
      btn.disabled = false;
    }
  });

  async function refresh() {
    incidents = await api('incidents');
    list.replaceChildren(
      ...incidents.map((inc) => {
        const li = el('li', `rounded-2xl menu-card p-4 ${inc.id === editingId ? 'ring-2 ring-etoile' : ''}`);
        const head = el('div', 'flex items-center gap-2 text-xs');
        head.append(
          el('span', 'font-mono text-ciel/80', inc.id),
          el('span', `badge sev-${inc.severity}`, SEV[inc.severity]),
          el('span', `badge st-${inc.status}`, ST[inc.status]),
        );
        const title = el('p', 'mt-2 font-bold text-rose leading-snug', inc.title);
        const date = el('p', 'text-xs text-rose/60', `${inc.nature} · ${fmt(inc.detectedAt)} UTC`);
        const actions = el('div', 'mt-3 flex gap-2');
        const edit = el('button', 'btn btn-ghost text-xs py-1.5 px-3', 'Modifier');
        edit.type = 'button';
        edit.addEventListener('click', () => startEdit(inc));
        const del = el('button', 'btn btn-danger text-xs py-1.5 px-3', 'Supprimer');
        del.type = 'button';
        del.addEventListener('click', () => remove(inc));
        actions.append(edit, del);
        li.append(head, title, date, actions);
        return li;
      }),
    );
  }

  /* ---------- Formulaire ---------- */
  function resetForm() {
    editingId = null;
    form.reset();
    $('form-title').textContent = 'Nouvel incident';
    $('form-id').textContent = '';
    $('submit-btn').textContent = "Publier l'incident";
    $('cancel-edit').hidden = true;
    $('f-detected').value = missionNow();
    $('f-at').value = '';
    $('form-error').hidden = true;
  }

  function startEdit(inc) {
    editingId = inc.id;
    $('form-title').textContent = "Modifier l'incident";
    $('form-id').textContent = inc.id;
    $('submit-btn').textContent = 'Enregistrer';
    $('cancel-edit').hidden = false;
    $('f-title').value = inc.title;
    $('f-nature').value = inc.nature;
    $('f-severity').value = inc.severity;
    $('f-status').value = inc.status;
    $('f-detected').value = toInput(inc.detectedAt);
    $('f-description').value = inc.description;
    $('f-resolution').value = inc.resolution || '';
    $('f-at').value = missionNow();
    $('f-note').value = '';
    $('form-error').hidden = true;
    refresh();
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    $('f-title').focus({ preventScroll: true });
  }

  async function remove(inc) {
    if (!confirm(`Supprimer définitivement ${inc.id} « ${inc.title} » ?`)) return;
    try {
      await api(`incidents/${inc.id}`, { method: 'DELETE' });
      if (editingId === inc.id) resetForm();
      await refresh();
      notify(`${inc.id} supprimé.`);
    } catch (e) {
      notify(e.message, false);
    }
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errBox = $('form-error');
    errBox.hidden = true;
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }
    const f = new FormData(form);
    const body = {
      title: f.get('title'),
      nature: f.get('nature'),
      severity: f.get('severity'),
      status: f.get('status'),
      detectedAt: fromInput(f.get('detectedAt')),
      description: f.get('description'),
      resolution: f.get('resolution'),
      note: f.get('note'),
      at: fromInput(f.get('at')),
    };
    const btn = $('submit-btn');
    btn.disabled = true;
    try {
      const saved = editingId
        ? await api(`incidents/${editingId}`, { method: 'PUT', body })
        : await api('incidents', { method: 'POST', body });
      notify(editingId ? `${saved.id} mis à jour.` : `${saved.id} publié sur le site.`);
      resetForm();
      await refresh();
    } catch (err) {
      errBox.textContent = err.message;
      errBox.hidden = false;
    } finally {
      btn.disabled = false;
    }
  });

  $('cancel-edit').addEventListener('click', () => {
    resetForm();
    refresh();
  });
  $('new-incident').addEventListener('click', () => {
    resetForm();
    refresh();
    $('f-title').focus();
  });

  /* ---------- Connexion ---------- */
  $('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('login-error');
    const btn = e.currentTarget.querySelector('button[type="submit"]');
    err.hidden = true;
    btn.disabled = true;
    try {
      await api('login', { method: 'POST', body: { password: $('password').value } });
      $('password').value = '';
      await showAdmin();
    } catch (ex) {
      err.textContent = ex.message;
      err.hidden = false;
    } finally {
      btn.disabled = false;
    }
  });

  logoutBtn.addEventListener('click', async () => {
    await api('logout', { method: 'POST' }).catch(() => {});
    showLogin();
  });

  // Au chargement : déjà connecté ?
  api('session')
    .then((s) => (s.authenticated ? showAdmin() : showLogin()))
    .catch(() => showLogin());
})();
