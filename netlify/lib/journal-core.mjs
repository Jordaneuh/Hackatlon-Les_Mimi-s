// API du journal de bord : lecture publique, écriture réservée à l'admin.
// Le stockage et les variables d'environnement sont injectés (voir netlify/functions/api.mjs).
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { SEED, SEED_ALERT, SEED_EVA } from './seed.mjs';

const SEVERITIES = ['faible', 'moyenne', 'haute'];
const STATUSES = ['detecte', 'en_cours', 'resolu'];
const LEVELS = ['veille', 'anomalie', 'critique', 'clos'];
const VISIBILITIES = ['confidentiel', 'public'];
const EVA_STATUSES = ['preparation', 'en_cours', 'terminee'];
const MEDIA_KINDS = ['image', 'donnee'];
const STEP_TYPES = ['deplacement', 'observation', 'prelevement', 'image', 'balise'];
// Images : chemin du site (assets/…) ou adresse https, sans caractères qui casseraient l'attribut
const SAFE_SRC = /^(assets\/|https:\/\/)[^\s"'<>]+$/;
const COOKIE = 'mimis_admin';
const SESSION_HOURS = 8;
const MAX_FAILS = 5; // tentatives de connexion ratées avant blocage
const LOCK_MINUTES = 15;

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
const sha = (s) => createHash('sha256').update(String(s)).digest();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function createApi({ getStore, env }) {
  /* ---------- Session (cookie signé HMAC, HttpOnly) ---------- */
  const secret = () => env('SESSION_SECRET');
  const sign = (payload) => createHmac('sha256', secret()).update(payload).digest('base64url');
  const makeToken = () => {
    const payload = Buffer.from(JSON.stringify({ exp: Date.now() + SESSION_HOURS * 3600e3 })).toString('base64url');
    return `${payload}.${sign(payload)}`;
  };
  const verifyToken = (token) => {
    if (!token || !secret()) return false;
    const [payload, sig] = token.split('.');
    if (!payload || !sig) return false;
    const expected = sign(payload);
    if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return false;
    try {
      return JSON.parse(Buffer.from(payload, 'base64url').toString()).exp > Date.now();
    } catch {
      return false;
    }
  };
  const readCookie = (req) => {
    const m = (req.headers.get('cookie') || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
    return m ? m[1] : null;
  };
  const setCookie = (value, maxAge) => `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
  const isAdmin = (req) => verifyToken(readCookie(req));
  // Bloque les requêtes d'écriture envoyées depuis un autre site
  const sameOrigin = (req) => {
    const origin = req.headers.get('origin');
    return !origin || origin === new URL(req.url).origin;
  };

  /* ---------- Stockage ---------- */
  const journal = () => getStore('journal');
  const security = () => getStore('security');
  const load = async () => {
    const data = await journal().get('incidents', { type: 'json' });
    return Array.isArray(data) ? data : structuredClone(SEED);
  };
  const save = (list) => journal().setJSON('incidents', list);
  const sorted = (list) => [...list].sort((a, b) => b.detectedAt.localeCompare(a.detectedAt));
  const nextId = (list) => {
    const max = list.reduce((m, i) => Math.max(m, parseInt(String(i.id).replace(/\D/g, ''), 10) || 0), 0);
    return `INC-${String(max + 1).padStart(3, '0')}`;
  };

  /* ---------- Validation ---------- */
  const toIso = (v) => {
    if (typeof v !== 'string') return null;
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  };
  function clean(body, creating) {
    const out = {};
    const errors = [];
    const text = (key, max, required) => {
      const v = body[key];
      if (v === undefined) {
        if (required && creating) errors.push(key);
        return;
      }
      if (typeof v !== 'string') return errors.push(key);
      const t = v.trim().slice(0, max);
      if (required && !t) errors.push(key);
      out[key] = t;
    };
    text('title', 120, true);
    text('nature', 60, true);
    text('description', 2000, true);
    text('resolution', 2000, false);
    text('note', 500, false);
    if (body.severity !== undefined || creating) {
      if (SEVERITIES.includes(body.severity)) out.severity = body.severity;
      else errors.push('severity');
    }
    if (body.status !== undefined) {
      if (STATUSES.includes(body.status)) out.status = body.status;
      else errors.push('status');
    } else if (creating) out.status = 'detecte';
    if (body.detectedAt !== undefined || creating) {
      const iso = toIso(body.detectedAt);
      if (iso) out.detectedAt = iso;
      else errors.push('detectedAt');
    }
    if (body.at !== undefined) {
      const iso = toIso(body.at);
      if (iso) out.at = iso;
      else errors.push('at');
    }
    return { out, errors };
  }

  async function readBody(req) {
    if (!(req.headers.get('content-type') || '').includes('application/json')) return null;
    const raw = await req.text();
    if (raw.length > 20000) return null;
    try {
      const data = JSON.parse(raw);
      return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
    } catch {
      return null;
    }
  }

  /* ---------- Routes ---------- */
  async function login(req, context) {
    const password = env('ADMIN_PASSWORD');
    if (!password || !secret() || secret().length < 32) {
      return json({ error: 'Admin non configuré : définir ADMIN_PASSWORD et SESSION_SECRET (32 caractères min.).' }, 500);
    }
    const ip = context?.ip || req.headers.get('x-nf-client-connection-ip') || 'inconnue';
    const key = `login:${sha(ip).toString('hex').slice(0, 32)}`;
    const attempts = (await security().get(key, { type: 'json' })) || { fails: 0, until: 0 };
    if (attempts.until > Date.now()) {
      const minutes = Math.ceil((attempts.until - Date.now()) / 60000);
      return json({ error: `Trop de tentatives. Réessayez dans ${minutes} min.` }, 429);
    }
    const body = await readBody(req);
    const ok = body && typeof body.password === 'string' && timingSafeEqual(sha(body.password), sha(password));
    if (!ok) {
      const fails = attempts.fails + 1;
      await security().setJSON(key, fails >= MAX_FAILS ? { fails: 0, until: Date.now() + LOCK_MINUTES * 60000 } : { fails, until: 0 });
      await sleep(800); // ralentit les essais en série
      return json({ error: 'Mot de passe incorrect.' }, 401);
    }
    await security().delete(key);
    return json({ ok: true }, 200, { 'set-cookie': setCookie(makeToken(), SESSION_HOURS * 3600) });
  }

  async function createIncident(req) {
    const body = await readBody(req);
    if (!body) return json({ error: 'Requête invalide.' }, 400);
    const { out, errors } = clean(body, true);
    if (errors.length) return json({ error: 'Champs invalides.', fields: errors }, 400);
    const list = await load();
    const at = out.at || out.detectedAt;
    const incident = {
      id: nextId(list),
      title: out.title,
      nature: out.nature,
      severity: out.severity,
      status: out.status,
      detectedAt: out.detectedAt,
      resolvedAt: out.status === 'resolu' ? at : null,
      description: out.description,
      resolution: out.resolution || '',
      history: [{ at, status: out.status, note: out.note || 'Incident signalé.' }],
    };
    list.push(incident);
    await save(list);
    return json(incident, 201);
  }

  async function updateIncident(req, id) {
    const body = await readBody(req);
    if (!body) return json({ error: 'Requête invalide.' }, 400);
    const { out, errors } = clean(body, false);
    if (errors.length) return json({ error: 'Champs invalides.', fields: errors }, 400);
    const list = await load();
    const incident = list.find((i) => i.id === id);
    if (!incident) return json({ error: 'Incident introuvable.' }, 404);

    const statusChanged = out.status && out.status !== incident.status;
    for (const k of ['title', 'nature', 'severity', 'detectedAt', 'description', 'resolution']) {
      if (out[k] !== undefined) incident[k] = out[k];
    }
    if (statusChanged || out.note) {
      const at = out.at || new Date().toISOString();
      const status = out.status || incident.status;
      incident.history.push({ at, status, note: out.note || '' });
      incident.history.sort((a, b) => a.at.localeCompare(b.at));
      if (statusChanged) {
        incident.status = status;
        incident.resolvedAt = status === 'resolu' ? at : null;
      }
    }
    await save(list);
    return json(incident);
  }

  /* ---------- Alerte de veille du signal ---------- */
  const loadAlert = async () => {
    const data = await journal().get('alerte', { type: 'json' });
    return data && typeof data === 'object' && !Array.isArray(data) ? data : structuredClone(SEED_ALERT);
  };
  const saveAlert = (a) => journal().setJSON('alerte', a);
  const sortUpdates = (a) => a.updates.sort((x, y) => x.at.localeCompare(y.at));

  // Ce que voit le public : tant que l'alerte est confidentielle, le contenu ne quitte jamais le serveur
  function alertView(a, admin) {
    const updates = [...a.updates].sort((x, y) => y.at.localeCompare(x.at));
    if (admin || a.visibility === 'public') return { ...a, updates };
    return {
      visibility: a.visibility,
      level: a.level,
      code: a.code,
      detectedAt: a.detectedAt,
      updatedAt: a.updatedAt,
      teaser: a.teaser,
      updates: updates.map(({ id, at }) => ({ id, at })),
    };
  }

  async function updateAlert(req) {
    const body = await readBody(req);
    if (!body) return json({ error: 'Requête invalide.' }, 400);
    const a = await loadAlert();
    const errors = [];
    const text = (key, max) => {
      if (body[key] === undefined) return;
      if (typeof body[key] !== 'string') return errors.push(key);
      a[key] = body[key].trim().slice(0, max);
    };
    text('code', 20);
    text('teaser', 600);
    text('title', 140);
    text('summary', 2000);
    text('source', 80);
    const wasPublic = a.visibility === 'public';
    if (body.visibility !== undefined) {
      if (VISIBILITIES.includes(body.visibility)) a.visibility = body.visibility;
      else errors.push('visibility');
    }
    if (body.level !== undefined) {
      if (LEVELS.includes(body.level)) a.level = body.level;
      else errors.push('level');
    }
    if (body.detectedAt !== undefined) {
      const iso = toIso(body.detectedAt);
      if (iso) a.detectedAt = iso;
      else errors.push('detectedAt');
    }
    let note = null;
    if (body.update !== undefined && body.update !== '') {
      if (typeof body.update !== 'string' || !body.update.trim()) errors.push('update');
      else note = body.update.trim().slice(0, 500);
    }
    // Par défaut : maintenant, transposé en 2079 (temps de mission)
    const at = body.at !== undefined && body.at !== null ? toIso(body.at) : `2079${new Date().toISOString().slice(4)}`;
    if (!at) errors.push('at');
    if (errors.length) return json({ error: 'Champs invalides.', fields: errors }, 400);

    const max = a.updates.reduce((m, u) => Math.max(m, parseInt(String(u.id).replace(/\D/g, ''), 10) || 0), 0);
    const push = (t, n) => a.updates.push({ id: `MAJ-${String(max + n).padStart(3, '0')}`, at, text: t });
    if (note) push(note, 1);
    if (!wasPublic && a.visibility === 'public' && !note) push('Levée de la confidentialité : les informations sont désormais publiques.', 1);
    sortUpdates(a);
    a.updatedAt = a.updates.length ? a.updates[a.updates.length - 1].at : at;
    await saveAlert(a);
    return json(alertView(a, true));
  }

  async function deleteAlertUpdate(id) {
    const a = await loadAlert();
    const rest = a.updates.filter((u) => u.id !== id);
    if (rest.length === a.updates.length) return json({ error: 'Mise à jour introuvable.' }, 404);
    a.updates = rest;
    await saveAlert(a);
    return json(alertView(a, true));
  }

  /* ---------- Suivi de l'EVA ---------- */
  const loadEva = async () => {
    const data = await journal().get('eva', { type: 'json' });
    return data && typeof data === 'object' && !Array.isArray(data) ? data : structuredClone(SEED_EVA);
  };
  const saveEva = (e) => journal().setJSON('eva', e);
  const evaView = (e) => ({
    ...e,
    updates: [...e.updates].sort((a, b) => b.at.localeCompare(a.at)),
    media: [...e.media].sort((a, b) => b.at.localeCompare(a.at)),
  });
  const nextNum = (list, prefix) =>
    `${prefix}-${String(list.reduce((m, i) => Math.max(m, parseInt(String(i.id).replace(/\D/g, ''), 10) || 0), 0) + 1).padStart(3, '0')}`;
  const pct = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100 ? Math.round(v * 10) / 10 : null);

  async function updateEva(req) {
    const body = await readBody(req);
    if (!body) return json({ error: 'Requête invalide.' }, 400);
    const e = await loadEva();
    const errors = [];
    const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : null);
    for (const [key, max] of [['code', 20], ['title', 140], ['site', 80], ['objective', 1000], ['crew', 160]]) {
      if (body[key] === undefined) continue;
      const v = str(body[key], max);
      if (v === null) errors.push(key);
      else e[key] = v;
    }
    const at = body.at !== undefined ? toIso(body.at) : new Date().toISOString();
    if (!at) errors.push('at');
    if (body.startedAt !== undefined) {
      const iso = toIso(body.startedAt);
      if (iso) e.startedAt = iso;
      else errors.push('startedAt');
    }
    const prevStatus = e.status;
    if (body.status !== undefined) {
      if (EVA_STATUSES.includes(body.status)) e.status = body.status;
      else errors.push('status');
    }
    // Nouvelle entrée du fil, avec position facultative sur la carte
    let log = null;
    if (body.update !== undefined && body.update !== '') {
      const text = str(body.update, 500);
      if (!text) errors.push('update');
      else {
        log = { text, type: STEP_TYPES.includes(body.type) ? body.type : 'deplacement' };
        if (body.image !== undefined && body.image !== '') {
          const src = str(body.image, 300);
          if (!src || !SAFE_SRC.test(src)) errors.push('image');
          else log.image = src;
        }
        if (body.x !== undefined || body.y !== undefined) {
          const x = pct(body.x);
          const y = pct(body.y);
          if (x === null || y === null) errors.push('position');
          else Object.assign(log, { x, y });
        }
      }
    }
    // Nouvel élément de la galerie : une image ou une valeur mesurée
    let media = null;
    if (body.media && typeof body.media === 'object') {
      const m = body.media;
      const title = str(m.title, 100);
      if (!MEDIA_KINDS.includes(m.kind) || !title) errors.push('media');
      else if (m.kind === 'image') {
        const src = str(m.src, 300);
        if (!src || !SAFE_SRC.test(src)) errors.push('media.src');
        else media = { kind: 'image', title, src, caption: str(m.caption, 200) || '' };
      } else {
        const value = str(m.value, 20);
        if (!value) errors.push('media.value');
        else media = { kind: 'donnee', title, value, unit: str(m.unit, 12) || '' };
      }
    }
    if (errors.length) return json({ error: 'Champs invalides.', fields: errors }, 400);

    if (log) e.updates.push({ id: nextNum(e.updates, 'LOG'), at, ...log });
    if (media) e.media.push({ id: nextNum(e.media, 'MED'), at, ...media });
    if (prevStatus !== e.status) {
      if (e.status === 'en_cours') {
        e.startedReal = new Date().toISOString(); // fait tourner le chrono en direct sur la page
        e.endedAt = null;
        if (!log) e.updates.push({ id: nextNum(e.updates, 'LOG'), at, text: 'Début de la sortie extravéhiculaire.' });
      }
      if (e.status === 'terminee') {
        e.endedAt = at;
        if (!log) e.updates.push({ id: nextNum(e.updates, 'LOG'), at, text: "Fin de l'EVA. Retour de l'équipage dans le module." });
      }
    }
    await saveEva(e);
    return json(evaView(e));
  }

  async function deleteEvaItem(kind, id) {
    const e = await loadEva();
    const key = kind === 'log' ? 'updates' : 'media';
    const rest = e[key].filter((i) => i.id !== id);
    if (rest.length === e[key].length) return json({ error: 'Élément introuvable.' }, 404);
    e[key] = rest;
    await saveEva(e);
    return json(evaView(e));
  }

  async function deleteIncident(id) {
    const list = await load();
    const rest = list.filter((i) => i.id !== id);
    if (rest.length === list.length) return json({ error: 'Incident introuvable.' }, 404);
    await save(rest);
    return json({ ok: true });
  }

  return async function handler(req, context) {
    const path = new URL(req.url).pathname.replace(/^\/api\/?/, '').replace(/\/$/, '');
    const method = req.method;
    try {
      if (path === 'incidents' && method === 'GET') return json(sorted(await load()));
      if (path === 'session' && method === 'GET') return json({ authenticated: isAdmin(req) });
      if (path === 'alerte' && method === 'GET') return json(alertView(await loadAlert(), isAdmin(req)));
      if (path === 'eva' && method === 'GET') return json(evaView(await loadEva()));

      // Toutes les autres routes modifient quelque chose : même origine obligatoire
      if (method !== 'GET' && !sameOrigin(req)) return json({ error: 'Origine refusée.' }, 403);
      if (path === 'login' && method === 'POST') return await login(req, context);
      if (path === 'logout' && method === 'POST') return json({ ok: true }, 200, { 'set-cookie': setCookie('', 0) });

      // Routes réservées à l'admin
      const alertMatch = path.match(/^alerte(?:\/updates\/(MAJ-\d{3,}))?$/);
      if (alertMatch) {
        if (!isAdmin(req)) return json({ error: 'Connexion requise.' }, 401);
        if (!alertMatch[1] && method === 'PUT') return await updateAlert(req);
        if (alertMatch[1] && method === 'DELETE') return await deleteAlertUpdate(alertMatch[1]);
        return json({ error: 'Méthode non autorisée.' }, 405);
      }
      const evaMatch = path.match(/^eva(?:\/(log|media)\/((?:LOG|MED)-\d{3,}))?$/);
      if (evaMatch) {
        if (!isAdmin(req)) return json({ error: 'Connexion requise.' }, 401);
        if (!evaMatch[1] && method === 'PUT') return await updateEva(req);
        if (evaMatch[1] && method === 'DELETE') return await deleteEvaItem(evaMatch[1], evaMatch[2]);
        return json({ error: 'Méthode non autorisée.' }, 405);
      }
      const match = path.match(/^incidents(?:\/(INC-\d{3,}))?$/);
      if (!match) return json({ error: 'Introuvable.' }, 404);
      if (!isAdmin(req)) return json({ error: 'Connexion requise.' }, 401);
      const id = match[1];
      if (!id && method === 'POST') return await createIncident(req);
      if (id && method === 'PUT') return await updateIncident(req, id);
      if (id && method === 'DELETE') return await deleteIncident(id);
      return json({ error: 'Méthode non autorisée.' }, 405);
    } catch (err) {
      console.error(err);
      return json({ error: 'Erreur serveur.' }, 500);
    }
  };
}
