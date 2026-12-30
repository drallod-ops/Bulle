// Bulle — petit serveur maison qui remplace l'Apps Script Google.
// Même « langage » que l'ancien script (actions ping, bootstrap, batch…),
// donc l'appli n'a presque pas changé.
//
// Données : un fichier JSON (data/db.json). Photos : data/photos/.
// Photos retirées : data/trash/ (effacées pour de bon après 30 jours).
// Aucune dépendance : Node 22 suffit.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createPush } from './push.js';
// Absent d'une vieille installation : Bulle marche quand même, sans les rappels de la plante.
const plante = await import('./plante.js').catch((e) => { console.error('[plante]', e.message); return null; });

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = process.env.DATA_DIR || '/data';
const BASE = (process.env.BASE_PATH || '/bulle').replace(/\/$/, ''); // préfixe public
const TRASH_RETENTION_DAYS = 30;
const MAX_BODY = 40 * 1024 * 1024; // 40 Mo (photo en base64)

const DB_FILE = path.join(DATA_DIR, 'db.json');
const PHOTOS = path.join(DATA_DIR, 'photos');
const TRASH = path.join(DATA_DIR, 'trash');
const SECRET_FILE = path.join(DATA_DIR, 'secret.txt');
const IMMICH_KEY_FILE = path.join(DATA_DIR, 'immich-key.txt');
const IMMICH_URL = (process.env.IMMICH_URL || '').replace(/\/$/, '');
const IMMICH_ALBUM = process.env.IMMICH_ALBUM || 'TS';
for (const d of [DATA_DIR, PHOTOS, TRASH]) fs.mkdirSync(d, { recursive: true });

// Une table = une liste de lignes. Mêmes colonnes que l'ancien Sheets.
const TABLES = {
  moments: ['id', 'title', 'text', 'date', 'ambiance', 'location', 'collection_ids', 'favorite', 'source', 'source_id', 'photo_url', 'photo_file_id', 'poetic', 'author', 'immich_ids', 'voices', 'draft', 'deleted_at', 'created_at', 'updated_at'],
  collections: ['id', 'name', 'cover_photo', 'author', 'created_at', 'updated_at'],
  bucket_items: ['id', 'title', 'timing', 'due_date', 'completed', 'completed_at', 'completed_by', 'author', 'created_at', 'updated_at'],
  prayer_topics: ['id', 'title', 'description', 'type', 'category', 'status', 'answered_at', 'answered_by', 'archived_at', 'author', 'created_at', 'updated_at'],
  game_sessions: ['id', 'game_id', 'played_at', 'summary', 'winner', 'scores', 'mode', 'fun_fact', 'author', 'created_at', 'updated_at'],
  custom_questions: ['id', 'theme', 'question', 'author', 'created_at', 'updated_at'],
  custom_defis: ['id', 'text', 'status', 'author', 'created_at', 'updated_at'],
  settings: ['id', 'value', 'updated_by', 'created_at', 'updated_at'],
};

// ─── Base de données (fichier JSON, écriture atomique) ────────
function loadDb() {
  let db = {};
  try {
    db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  } catch (e) {
    // Fichier absent : premier lancement. Fichier abîmé ou illisible : le serveur
    // s'arrête, plutôt que de repartir de zéro et d'écraser les données.
    if (e.code !== 'ENOENT') throw e;
  }
  for (const t of Object.keys(TABLES)) if (!Array.isArray(db[t])) db[t] = [];
  return db;
}
let db = loadDb();

function saveDb() {
  const tmp = DB_FILE + '.tmp';
  // flush : vraiment écrit sur le disque avant de remplacer l'ancien fichier (coupure de courant).
  fs.writeFileSync(tmp, JSON.stringify(db, null, 1), { flush: true });
  fs.renameSync(tmp, DB_FILE);
}

// Garde seulement les colonnes connues ; vide → null (comme une cellule vide).
function pick(table, row) {
  const out = {};
  for (const c of TABLES[table]) if (Object.prototype.hasOwnProperty.call(row, c)) out[c] = row[c] === undefined || row[c] === '' ? null : row[c];
  return out;
}

function assertTable(table) {
  if (!TABLES[table]) throw new Error('Table inconnue : ' + table);
}

function upsert(table, row) {
  if (!row || !row.id) throw new Error('Ligne sans id.');
  const i = db[table].findIndex((r) => String(r.id) === String(row.id));
  if (i !== -1) return update(table, row.id, row);
  const clean = pick(table, row);
  db[table].push(clean);
  return clean;
}

function update(table, id, patch) {
  const i = db[table].findIndex((r) => String(r.id) === String(id));
  if (i === -1) return null; // déjà supprimée : on ignore
  db[table][i] = { ...db[table][i], ...pick(table, patch || {}) };
  return db[table][i];
}

function remove(table, id) {
  const i = db[table].findIndex((r) => String(r.id) === String(id));
  if (i === -1) return true;
  if (table === 'moments') trashPhoto(db[table][i].photo_file_id);
  db[table].splice(i, 1);
  return true;
}

function applyOp(op) {
  assertTable(op.table);
  switch (op.action) {
    case 'insert':
    case 'upsert': return upsert(op.table, op.row);
    case 'update': return update(op.table, op.id, op.patch);
    case 'delete': return remove(op.table, op.id);
    default: throw new Error('Opération inconnue : ' + op.action);
  }
}

// ─── Photos ───────────────────────────────────────────────────
const EXT = { 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/png': '.png', 'image/gif': '.gif', 'image/heic': '.heic' };
const MIME = Object.fromEntries(Object.entries(EXT).map(([m, e]) => [e, m]));
const safeName = (n) => /^[A-Za-z0-9_-]+\.(jpg|webp|png|gif|heic)$/.test(n || '');

function uploadPhoto(req) {
  if (!req.base64) throw new Error('Photo manquante.');
  const ext = EXT[req.mimeType] || '.jpg';
  const fileId = crypto.randomUUID() + ext;
  fs.writeFileSync(path.join(PHOTOS, fileId), Buffer.from(req.base64, 'base64'));
  return { file_id: fileId, url: `${BASE}/photos/${fileId}` };
}

function trashPhoto(fileId) {
  if (!safeName(fileId)) return; // ancien id Google ou vide : rien à faire
  try { fs.renameSync(path.join(PHOTOS, fileId), path.join(TRASH, fileId)); } catch { /* déjà partie */ }
}

// ─── Album Immich (jeu « Nos souvenirs ») ─────────────────────
// La clé Immich reste sur le serveur : l'appli ne la voit jamais.
// Seules les photos de l'album sont servies (liste en cache 10 min).
let album = { at: 0, items: [], ids: new Set() };

async function immich(pathname, init = {}) {
  const key = fs.readFileSync(IMMICH_KEY_FILE, 'utf8').trim();
  const res = await fetch(IMMICH_URL + pathname, { ...init, headers: { 'x-api-key': key, Accept: 'application/json', ...(init.headers || {}) } });
  if (!res.ok) throw new Error(`Immich a répondu ${res.status} (${pathname})`);
  return res;
}

// Noms de lieux en français : Immich les donne en anglais (« Venice »).
// On demande le nom français à OpenStreetMap à partir des coordonnées GPS,
// une fois par endroit (arrondi à ~1 km), et on le garde dans places.json.
const PLACES_FILE = path.join(DATA_DIR, 'places.json');
let places = {};
try { places = JSON.parse(fs.readFileSync(PLACES_FILE, 'utf8')); } catch { /* premier lancement */ }
const placeKey = (lat, lon) => `${lat.toFixed(2)},${lon.toFixed(2)}`;
let placesBusy = false;

async function frenchName(lat, lon) {
  const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&zoom=10&addressdetails=1&accept-language=fr`;
  const res = await fetch(url, { headers: { 'User-Agent': 'Bulle (appli de couple, serveur maison)' } });
  if (!res.ok) throw new Error(`OpenStreetMap a répondu ${res.status}`);
  const a = (await res.json())?.address || {};
  return a.city || a.town || a.village || a.municipality || a.county || a.state || null;
}

/** Cherche en arrière-plan les noms manquants (1 par seconde, règle d'OpenStreetMap). */
async function fillPlaces(items) {
  if (placesBusy) return;
  const missing = [...new Set(items.filter((i) => i.lat != null && i.lon != null).map((i) => placeKey(i.lat, i.lon)))].filter((k) => !(k in places));
  if (!missing.length) return;
  placesBusy = true;
  try {
    for (const k of missing.slice(0, 500)) {
      const [lat, lon] = k.split(',').map(Number);
      try { places[k] = await frenchName(lat, lon); } catch (e) { console.error('[lieux]', e.message); break; }
      await new Promise((r) => setTimeout(r, 1100));
    }
    fs.writeFileSync(PLACES_FILE, JSON.stringify(places));
    album.at = 0; // la liste sera refaite avec les noms français
  } finally {
    placesBusy = false;
  }
}

async function souvenirs() {
  if (!IMMICH_URL || !fs.existsSync(IMMICH_KEY_FILE)) throw new Error('Album Immich non configuré.');
  if (Date.now() - album.at < 10 * 60 * 1000) return album.items;
  const albums = await (await immich('/api/albums')).json();
  const found = albums.find((a) => (a.albumName || '').trim().toLowerCase() === IMMICH_ALBUM.toLowerCase());
  if (!found) throw new Error(`Album « ${IMMICH_ALBUM} » introuvable dans Immich.`);
  const items = [];
  for (let page = 1; page && page < 50; ) {
    const body = { albumIds: [found.id], type: 'IMAGE', withExif: true, size: 1000, page };
    const r = await (await immich('/api/search/metadata', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();
    for (const a of r.assets?.items || []) {
      if (a.type !== 'IMAGE' || a.isTrashed) continue;
      const lat = a.exifInfo?.latitude, lon = a.exifInfo?.longitude;
      const hasGps = typeof lat === 'number' && typeof lon === 'number';
      const fr = hasGps ? places[placeKey(lat, lon)] : undefined;
      items.push({ id: a.id, date: a.localDateTime || a.fileCreatedAt, city: fr || a.exifInfo?.city || undefined, ...(hasGps ? { lat, lon } : {}) });
    }
    page = r.assets?.nextPage ? Number(r.assets.nextPage) : 0;
  }
  album = { at: Date.now(), items, ids: new Set(items.map((i) => i.id)) };
  fillPlaces(items).catch((e) => console.error('[lieux]', e.message));
  return items;
}

// ─── Notifications ────────────────────────────────────────────
// Seul celui qui n'a pas encore écrit reçoit la notification.
const push = createPush({ dataDir: DATA_DIR, contact: process.env.PUSH_CONTACT || 'mailto:bulle@example.com' });

const settingValue = (id) => {
  const row = db.settings.find((r) => r.id === id);
  if (!row || row.value == null || row.value === '') return undefined;
  try { return JSON.parse(row.value); } catch { return undefined; }
};
const players = () => {
  const p = settingValue('players');
  return Array.isArray(p) ? p.filter(Boolean) : [];
};
const otherOf = (name) => players().find((p) => p !== name);
// Titre de la notification : le sujet (l'iPhone affiche déjà le nom de l'app).
const TITLES = { qdj: 'Question du jour', envies: 'Envies', priere: 'Prière', instants: 'Histoire', mots: 'Un petit mot', dessin: 'Dessine, je devine', plante: 'Pétunia', sofa: 'Bulle' };
const JEUX = { 'jeu:histoire': 'Histoire à quatre mains', 'jeu:noms-de-code': 'Codename' };
const titleFor = (go) => (/^(raconter|instant):/.test(String(go || '')) ? 'Histoire' : JEUX[go] || TITLES[go] || 'Bulle');
const notify = (name, body, go, title) => {
  if (!name) return;
  push.notify(name, { title: title || titleFor(go), body, go }).catch((e) => console.error('[push]', e.message));
};

// Envies et prière : on prévient l'autre sans dévoiler le contenu,
// avec une petite phrase qui change à chaque fois.
const PHRASES = {
  bucket_items: [
    (who) => `${who} a glissé une nouvelle envie dans votre liste. Curieux de savoir laquelle ?`,
    (who) => `Une nouvelle envie vient d'apparaître, signée ${who}.`,
    (who) => `${who} rêve d'un nouveau truc à vivre à deux. Va jeter un œil !`,
    (who) => `Psst… ${who} a ajouté une envie. À toi de la découvrir.`,
    (who) => `Votre liste d'envies s'allonge : ${who} vient d'y ajouter quelque chose.`,
  ],
  prayer_topics: [
    (who) => `${who} a confié un nouveau sujet de prière. Tu le portes avec ${who} ?`,
    (who) => `Un nouveau sujet de prière de ${who} vous attend.`,
    (who) => `${who} a déposé un sujet dans votre carnet de prière.`,
    (who) => `Prenez un moment : ${who} a ajouté un sujet de prière.`,
    (who) => `${who} aimerait que vous priiez ensemble pour quelque chose de nouveau.`,
  ],
};
function phrase(table, who) {
  const list = PHRASES[table];
  const st = push.state;
  st.lastPhrase = st.lastPhrase || {};
  let i = Math.floor(Math.random() * list.length);
  if (i === st.lastPhrase[table]) i = (i + 1) % list.length; // jamais deux fois la même d'affilée
  st.lastPhrase[table] = i;
  push.saveState();
  return list[i](who);
}

// ─── Petits mots ──────────────────────────────────────────────
const lastPense = {};
// Jeux au tour par tour : pas plus d'une notification toutes les 5 minutes par jeu, pour ne pas sonner à chaque coup.
const lastJeu = {};
function jeuEvent(row) {
  const [kind] = String(row.id || '').split(':');
  if (!['hist', 'code'].includes(kind) || !row.value || !row.updated_by) return null;
  const who = row.updated_by;
  let v;
  try { v = JSON.parse(row.value); } catch { return null; }
  const key = `${kind}:${who}`;
  // Codename : on ne prévient que quand la main passe à l'autre, ou à la fin.
  if (kind === 'code' && v.w === who) return null;
  const ended = kind === 'code' ? !!v.f : Array.isArray(v.l) && v.l.length > 8;
  if (!ended && Date.now() - (lastJeu[key] || 0) < 5 * 60 * 1000) return null;
  lastJeu[key] = Date.now();
  if (kind === 'code') return [otherOf(who), ended ? (v.f === 'gagne' ? 'Vous avez trouvé tous les mots ! Viens voir.' : `${who} est tombé sur le mauvais mot. Viens voir.`) : `À toi de jouer : ${who} t'attend.`, 'jeu:noms-de-code'];
  return [otherOf(who), ended ? `${who} a écrit la dernière phrase. Votre histoire est prête à lire !` : `${who} a écrit la suite de votre histoire. À toi la plume.`, 'jeu:histoire'];
}
const motPhrase = (who) => `${who} t'a glissé un petit mot. Viens ouvrir l'enveloppe.`;
function parseMot(row) {
  try {
    const m = JSON.parse(row.value);
    return m && m.from && m.text && m.open ? { ...m, id: String(row.id) } : null;
  } catch { return null; }
}
/** Mots programmés (ce soir, au réveil) : la notification part quand l'enveloppe peut s'ouvrir. */
function motsTick() {
  const st = push.state;
  const now = new Date().toISOString();
  const yesterday = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  for (const row of db.settings) {
    if (!String(row.id).startsWith('mot:') || !row.value) continue;
    const m = parseMot(row);
    // open différent de at : mot programmé (les autres ont déjà été annoncés à l'envoi).
    if (!m || m.open === m.at || m.open > now || m.open < yesterday) continue;
    if ((st.motsNotified || []).includes(m.id) || settingValue(`motlu:${m.id.slice(4)}`) !== undefined) continue;
    st.motsNotified = [...(st.motsNotified || []), m.id].slice(-200);
    push.saveState();
    notify(otherOf(m.from), motPhrase(m.from), 'mots');
  }
}
setInterval(() => { try { motsTick(); } catch (e) { console.error('[push] mots', e.message); } }, 60 * 1000);

/** Avant d'appliquer une écriture : repère ce qui mérite une notification. */
function eventsFor(op) {
  const out = [];
  if ((op.table === 'bucket_items' || op.table === 'prayer_topics') && (op.action === 'insert' || op.action === 'upsert') && op.row) {
    const isNew = !db[op.table].some((x) => String(x.id) === String(op.row.id));
    if (isNew && op.row.author) out.push([otherOf(op.row.author), phrase(op.table, op.row.author), op.table === 'bucket_items' ? 'envies' : 'priere']);
  }
  if (op.table === 'settings' && (op.action === 'upsert' || op.action === 'insert') && op.row) {
    const m = /^qdj:(\d{4}-\d{2}-\d{2}):(.+)$/.exec(op.row.id || '');
    const already = db.settings.some((r) => r.id === op.row.id && r.value);
    if (m && op.row.value && !already) {
      const [, day, who] = m;
      const other = otherOf(who);
      if (other && settingValue(`qdj:${day}:${other}`) === undefined) {
        out.push([other, `${who} a répondu à la question du jour. À ton tour pour découvrir sa réponse.`, 'qdj']);
      }
    }
    // Petit mot : prévenu tout de suite, sans dévoiler le texte (les mots programmés partent à l'heure dite, voir motsTick).
    if (/^mot:/.test(op.row.id || '') && op.row.value && !already) {
      const mot = parseMot(op.row);
      if (mot && mot.open <= new Date().toISOString()) out.push([otherOf(mot.from), motPhrase(mot.from), 'mots']);
    }
    const jeu = jeuEvent(op.row);
    if (jeu) out.push(jeu);
    // Un dessin à deviner : annoncé sans dévoiler le mot.
    if (/^dessin:/.test(op.row.id || '') && op.row.value && !already) {
      let from = '';
      try { from = JSON.parse(op.row.value).from; } catch { /* ignore */ }
      if (from) out.push([otherOf(from), `${from} t'a fait un dessin. Devineras-tu ce que c'est ?`, 'dessin']);
    }
    // « Je pense à toi » : au plus une notification toutes les 10 minutes.
    const p = /^pense:(.+)$/.exec(op.row.id || '');
    if (p && op.row.value && Date.now() - (lastPense[p[1]] || 0) > 10 * 60 * 1000) {
      lastPense[p[1]] = Date.now();
      out.push([otherOf(p[1]), `${p[1]} pense à toi, là, maintenant.`, 'sofa']);
    }
  }
  if (op.table === 'moments' && (op.action === 'insert' || op.action === 'upsert') && op.row && op.row.source !== 'thecouple' && !op.row.draft) {
    const r = op.row;
    const isNew = !db.moments.some((x) => String(x.id) === String(r.id));
    if (isNew && r.author && (r.title || (Array.isArray(r.immich_ids) && r.immich_ids.length))) {
      out.push([otherOf(r.author), `${r.author} a raconté « ${r.title || 'une journée'} ». Tu ajoutes ta version ?`, `instant:${r.id}`]);
    }
  }
  // Brouillon publié : l'autre est prévenu à ce moment-là.
  if (op.table === 'moments' && op.action === 'update' && op.patch && 'draft' in op.patch && !op.patch.draft) {
    const m = db.moments.find((x) => String(x.id) === String(op.id));
    if (m && m.draft && m.author) {
      const r = { ...m, ...op.patch };
      if (r.title || (Array.isArray(r.immich_ids) && r.immich_ids.length)) out.push([otherOf(m.author), `${m.author} a raconté « ${r.title || 'une journée'} ». Tu ajoutes ta version ?`, `instant:${m.id}`]);
    }
  }
  if (op.table === 'moments' && op.action === 'update' && op.patch && Array.isArray(op.patch.voices)) {
    const m = db.moments.find((x) => String(x.id) === String(op.id));
    if (m) {
      const before = new Set((Array.isArray(m.voices) ? m.voices : []).map((v) => v.author));
      for (const v of op.patch.voices) {
        if (v && v.author && v.text && !before.has(v.author) && m.author && m.author !== v.author) {
          out.push([m.author, `${v.author} a ajouté sa version à « ${m.title || String(m.text || '').slice(0, 40)} ».`, `instant:${m.id}`]);
        }
      }
    }
  }
  return out;
}

// Heure de Paris, quel que soit le fuseau du serveur.
function parisNow() {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date())
      .map((p) => [p.type, p.value])
  );
  return { day: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour), minute: Number(parts.minute) };
}
const addDays = (day, n) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

function keyDates() {
  const list = (Array.isArray(settingValue('dates_cles')) ? settingValue('dates_cles') : []).filter((d) => d && /^\d{4}-\d{2}-\d{2}$/.test(d.date) && d.label);
  const since = settingValue('together_since');
  if (typeof since === 'string' && /^\d{4}-\d{2}-\d{2}/.test(since)) list.unshift({ date: since.slice(0, 10), label: 'Ensemble' });
  return list;
}

const MIN_PHOTOS = 6;
/** Journées de l'album avec au moins 6 photos (date de prise de vue), pas encore racontées. */
async function daysToTell(today) {
  const items = await souvenirs();
  const counts = new Map();
  for (const it of items) {
    const d = String(it.date || '').slice(0, 10);
    if (d && d <= today) counts.set(d, (counts.get(d) || 0) + 1);
  }
  const told = new Set(db.moments.filter((m) => !m.deleted_at && Array.isArray(m.immich_ids) && m.immich_ids.length).map((m) => String(m.date || '').slice(0, 10)));
  return [...counts].filter(([d, n]) => n >= MIN_PHOTOS && !told.has(d)).map(([d, n]) => ({ day: d, count: n }));
}

const frenchDay = (day) => new Date(`${day}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

async function scheduledTick() {
  const st = push.state;
  const now = parisNow();
  const who = players();
  if (!who.length) return;

  // Album : au premier passage, ce qui existe déjà ne déclenche rien.
  if (IMMICH_URL && fs.existsSync(IMMICH_KEY_FILE)) {
    try {
      if (!st.photoBaseline) {
        st.notifiedDays = (await daysToTell(now.day)).map((d) => d.day);
        st.photoBaseline = true;
        push.saveState();
      } else if (now.hour >= 20 && st.photosCheckedOn !== now.day) {
        st.photosCheckedOn = now.day;
        const fresh = (await daysToTell(now.day)).filter((d) => !(st.notifiedDays || []).includes(d.day)).sort((a, b) => b.day.localeCompare(a.day));
        st.notifiedDays = [...(st.notifiedDays || []), ...fresh.map((d) => d.day)].slice(-2000);
        push.saveState();
        if (fresh.length) {
          const body = fresh.length === 1
            ? `${fresh[0].count} photos du ${frenchDay(fresh[0].day)} dans l'album TS. On raconte cette journée ?`
            : `${fresh.length} nouvelles journées de photos dans l'album TS, dont le ${frenchDay(fresh[0].day)}. On les raconte ?`;
          who.forEach((name) => notify(name, body, `raconter:${fresh[0].day}`));
        }
      }
    } catch (e) {
      console.error('[push] album', e.message);
    }
  }

  // La plante : à partir de 18 h 30, à vous deux, une notification par jour au plus.
  if (plante && now.hour * 60 + now.minute >= 18 * 60 + 30 && st.planteCheckedOn !== now.day) {
    st.planteCheckedOn = now.day;
    const r = plante.rappel(settingValue, now.day, st.planteNotified || []);
    if (r) st.planteNotified = [...(st.planteNotified || []), ...r.cles].slice(-100);
    push.saveState();
    if (r) who.forEach((name) => notify(name, r.texte, 'plante'));
  }

  // Dates clés : la veille, à partir de 19 h.
  if (now.hour >= 19 && st.keyDatesCheckedOn !== now.day) {
    st.keyDatesCheckedOn = now.day;
    push.saveState();
    const tomorrow = addDays(now.day, 1);
    for (const d of keyDates()) {
      if (d.date.slice(5) !== tomorrow.slice(5) || d.date >= tomorrow) continue;
      const n = Number(tomorrow.slice(0, 4)) - Number(d.date.slice(0, 4));
      const what = d.label === 'Ensemble' ? `ça fera ${n} an${n > 1 ? 's' : ''} ensemble` : `${d.label}, il y a ${n} an${n > 1 ? 's' : ''}`;
      who.forEach((name) => notify(name, `Demain, ${what}. Un mot pour l'occasion ?`, `raconter:${tomorrow}`));
    }
  }

  // Envies avec échéance : un rappel à vous deux, 3 jours avant (ou dès que possible si plus proche), vers 19 h.
  if (now.hour >= 19 && st.dueCheckedOn !== now.day) {
    st.dueCheckedOn = now.day;
    st.dueNotified = st.dueNotified || [];
    const limit = addDays(now.day, 3);
    for (const e of db.bucket_items) {
      const due = typeof e.due_date === 'string' ? e.due_date.slice(0, 10) : '';
      const key = `${e.id}:${due}`;
      if (!due || e.completed === true || e.completed === 'true' || due < now.day || due > limit || st.dueNotified.includes(key)) continue;
      st.dueNotified = [...st.dueNotified, key].slice(-500);
      const when = due === now.day ? "aujourd'hui" : due === addDays(now.day, 1) ? 'demain' : frenchDay(due);
      who.forEach((name) => notify(name, `Rappel : « ${e.title} », c'est pour ${when}.`, 'envies'));
    }
    push.saveState();
  }
}
setInterval(() => scheduledTick().catch((e) => console.error('[push]', e.message)), 5 * 60 * 1000);
setTimeout(() => scheduledTick().catch((e) => console.error('[push]', e.message)), 20 * 1000);

// ─── « Cozy » : qui est dans quel thème en ce moment ───
// Gardé en mémoire seulement ; oublié au bout de 20 s sans nouvelles. Aucune notification.
const HERE_MS = 20 * 1000;
const hereNow = {};
function tpHere(req) {
  if (Object.prototype.hasOwnProperty.call(req, 'theme') && players().includes(req.name)) hereNow[req.name] = { theme: req.theme || null, at: Date.now() };
  const o = hereNow[otherOf(req.name)];
  return o && Date.now() - o.at < HERE_MS ? o.theme : null;
}

// ─── Parties en direct (Nos souvenirs) ────────────────────────
// Une seule partie à la fois, gardée en mémoire (un redémarrage l'efface).
// Chacun répond de son côté ; la réponse de l'autre n'est envoyée qu'une
// fois que les deux ont répondu à la manche en cours.
const LIVE_WAIT_MS = 5 * 60 * 1000; // l'invité a 5 minutes pour rejoindre
const LIVE_IDLE_MS = 30 * 60 * 1000; // partie abandonnée au bout de 30 min sans réponse
const LIVE_NAMES = { souvenirs: 'Nos souvenirs' };
let live = null;

const liveActive = () => live && (live.status === 'waiting' || live.status === 'playing');
const bothAnswered = () => !!live && !!live.guest && [live.host, live.guest].every((p) => Object.prototype.hasOwnProperty.call(live.answers, p));

function liveView(name) {
  if (!live) return null;
  const revealed = live.status !== 'waiting' && bothAnswered();
  const answers = revealed ? live.answers : Object.prototype.hasOwnProperty.call(live.answers, name) ? { [name]: live.answers[name] } : {};
  return { ...live, answers, answered: Object.keys(live.answers), revealed, expires_at: live.created_at + LIVE_WAIT_MS, now: Date.now() };
}

function liveCheck(id, name) {
  if (!live || live.id !== id) throw new Error('Cette partie est terminée.');
  if (name !== live.host && name !== live.guest) throw new Error('Tu ne fais pas partie de cette partie.');
}

function liveCancel(reason) {
  live.status = 'cancelled';
  live.reason = reason;
  const label = LIVE_NAMES[live.game] || 'la partie';
  notify(live.guest, reason === 'timeout'
    ? `La partie de « ${label} » proposée par ${live.host} est annulée : personne n'a rejoint à temps.`
    : `${live.host} a annulé la partie de « ${label} ».`, 'sofa', label);
}

function liveHandle(req) {
  const name = req.name;
  switch (req.action) {
    case 'liveGet':
      return liveView(name);
    case 'liveStart': {
      if (!LIVE_NAMES[req.game]) throw new Error('Jeu inconnu.');
      const guest = otherOf(name);
      if (!guest) throw new Error('Les deux prénoms ne sont pas réglés.');
      if (liveActive() && live.host === guest && live.status === 'waiting' && live.game === req.game) {
        // L'autre vient d'inviter pour le même jeu : on rejoint sa partie.
        live.status = 'playing';
        live.touched_at = Date.now();
        return liveView(name);
      }
      if (liveActive() && live.host !== name) throw new Error(`${live.host} a déjà une partie en cours.`);
      live = { id: crypto.randomUUID(), game: req.game, host: name, guest, status: 'waiting', n: 1, round: req.round ?? null, answers: {}, history: [], created_at: Date.now(), touched_at: Date.now() };
      notify(guest, `${name} t'invite à jouer. Touche ici pour rejoindre la partie.`, 'live', LIVE_NAMES[req.game]);
      return liveView(name);
    }
    case 'liveJoin':
      liveCheck(req.id, name);
      if (live.status !== 'waiting' || live.guest !== name) return liveView(name);
      live.status = 'playing';
      live.touched_at = Date.now();
      return liveView(name);
    case 'liveAnswer':
      liveCheck(req.id, name);
      if (live.status === 'playing' && req.n === live.n && !Object.prototype.hasOwnProperty.call(live.answers, name)) {
        live.answers[name] = req.answer ?? null;
        live.touched_at = Date.now();
      }
      return liveView(name);
    case 'liveNext':
      liveCheck(req.id, name);
      // La manche suivante ne part que quand les deux l'ont demandée (sinon l'un des deux
      // appuierait sans le vouloir sur un écran qui vient de changer).
      if (live.status === 'playing' && req.n === live.n && bothAnswered()) {
        live.ready = [...new Set([...(live.ready || []), name])];
        if (req.round) live.proposed = req.round;
        live.touched_at = Date.now();
        if (live.proposed && [live.host, live.guest].every((p) => live.ready.includes(p))) {
          live.history.push({ round: live.round, answers: live.answers });
          live.n += 1;
          live.round = live.proposed;
          live.answers = {};
          live.ready = [];
          live.proposed = null;
        }
      }
      return liveView(name);
    case 'liveEnd':
      liveCheck(req.id, name);
      if (live.status === 'waiting') liveCancel('host');
      else if (live.status === 'playing') {
        if (bothAnswered()) { live.history.push({ round: live.round, answers: live.answers }); live.answers = {}; }
        live.status = 'ended';
        live.ended_by = name;
      }
      return liveView(name);
  }
  return undefined;
}

setInterval(() => {
  if (!live) return;
  if (live.status === 'waiting' && Date.now() - live.created_at > LIVE_WAIT_MS) liveCancel('timeout');
  else if (live.status === 'playing' && Date.now() - live.touched_at > LIVE_IDLE_MS) { live.status = 'ended'; live.reason = 'idle'; }
}, 15 * 1000);

// ─── Relancer l'autre (question du jour) ──────────────────────
// Une relance toutes les 3 heures au plus, seulement s'il n'a pas encore répondu.
const NUDGE_GAP_MS = 3 * 3600 * 1000;
const NUDGES = [
  (who) => `${who} attend ta réponse à la question du jour. Tu passes ?`,
  (who) => `Psst… ${who} a répondu à la question du jour et brûle de lire ta réponse.`,
  (who) => `La question du jour t'attend. ${who} aussi !`,
  (who) => `${who} te fait signe : la question du jour n'attend plus que toi.`,
];
function nudge(name) {
  const other = otherOf(name);
  if (!other) throw new Error('Les deux prénoms ne sont pas réglés.');
  const day = parisNow().day;
  if (settingValue(`qdj:${day}:${other}`) !== undefined) return { sent: false, reason: 'deja' };
  const st = push.state;
  st.nudges = st.nudges || {};
  const last = st.nudges[name] || 0;
  if (Date.now() - last < NUDGE_GAP_MS) return { sent: false, reason: 'trop-tot', next: last + NUDGE_GAP_MS };
  st.nudges[name] = Date.now();
  push.saveState();
  notify(other, NUDGES[Math.floor(Math.random() * NUDGES.length)](name), 'qdj');
  return { sent: true, next: Date.now() + NUDGE_GAP_MS };
}

// ─── Code secret ──────────────────────────────────────────────
function checkSecret(secret) {
  let expected = '';
  try { expected = fs.readFileSync(SECRET_FILE, 'utf8').trim(); } catch { /* absent */ }
  if (!expected) throw new Error('Code secret non configuré sur le serveur.');
  const a = Buffer.from(String(secret || ''));
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) throw new Error('Code secret incorrect.');
}

/** Applique des écritures, enregistre, puis envoie les notifications qu'elles déclenchent. */
function applyAll(ops) {
  const events = [];
  const results = ops.map((op) => {
    try { events.push(...eventsFor(op)); } catch (e) { console.error('[push]', e.message); }
    return applyOp(op);
  });
  saveDb();
  for (const [name, body, go] of events) notify(name, body, go);
  return results;
}

// ─── Routage des actions ──────────────────────────────────────
function handle(req) {
  switch (req.action) {
    case 'ping': return 'pong';
    case 'bootstrap': return db;
    case 'list': assertTable(req.table); return db[req.table];
    case 'batch': return applyAll(req.ops || []);
    case 'insert': case 'update': case 'upsert': case 'delete': return applyAll([req])[0];
    case 'uploadPhoto': return uploadPhoto(req);
    case 'trashPhoto': trashPhoto(req.file_id); return true;
    case 'souvenirs': return souvenirs();
    case 'pushKey': return push.publicKey;
    case 'pushSubscribe': return push.subscribe(req.name, req.subscription);
    case 'pushUnsubscribe': return push.unsubscribe(req.endpoint);
    case 'pushStatus': return push.isSubscribed(req.endpoint);
    case 'pushTest': return push.notify(req.name, { title: 'Bulle', body: 'Les notifications marchent sur ce téléphone.', go: 'sofa' });
    case 'nudge': return nudge(req.name);
    case 'tpHere': return tpHere(req);
    case 'liveGet': case 'liveStart': case 'liveJoin': case 'liveAnswer': case 'liveNext': case 'liveEnd': return liveHandle(req);
    default: throw new Error('Action inconnue : ' + req.action);
  }
}

// ─── Ménage quotidien ─────────────────────────────────────────
function cleanup() {
  const limit = Date.now() - TRASH_RETENTION_DAYS * 24 * 3600 * 1000;
  const old = db.moments.filter((m) => m.deleted_at && new Date(m.deleted_at).getTime() < limit);
  old.forEach((m) => remove('moments', m.id));
  if (old.length) saveDb();
  for (const f of fs.readdirSync(TRASH)) {
    const p = path.join(TRASH, f);
    try { if (fs.statSync(p).mtimeMs < limit) fs.unlinkSync(p); } catch { /* ignore */ }
  }
}
setInterval(cleanup, 6 * 3600 * 1000);
cleanup();

// ─── Serveur HTTP ─────────────────────────────────────────────
function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...headers });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  // Le préfixe /bulle est facultatif (Caddy peut le retirer ou non).
  const p = url.pathname.startsWith(BASE + '/') ? url.pathname.slice(BASE.length) : url.pathname;

  if (req.method === 'GET' && p.startsWith('/photos/')) {
    const name = p.slice('/photos/'.length);
    if (!safeName(name)) return send(res, 404, { ok: false });
    const file = path.join(PHOTOS, name);
    fs.stat(file, (err, st) => {
      if (err) return send(res, 404, { ok: false });
      res.writeHead(200, { 'Content-Type': MIME[path.extname(name)] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'private, max-age=31536000, immutable' });
      fs.createReadStream(file).pipe(res);
    });
    return;
  }

  if (req.method === 'GET' && p.startsWith('/souvenirs/')) {
    const id = p.slice('/souvenirs/'.length);
    // « thumbnail » (petite, ~250 px) sert à retrouver une photo ; « preview » pour l'affichage.
    const size = url.searchParams.get('size') === 'thumbnail' ? 'thumbnail' : 'preview';
    (album.ids.has(id) ? Promise.resolve() : souvenirs().catch(() => {}))
      .then(() => {
        if (!album.ids.has(id)) throw new Error('hors album');
        return immich(`/api/assets/${id}/thumbnail?size=${size}`, { headers: { Accept: 'image/*' } })
      })
      .then(async (r) => {
        const buf = Buffer.from(await r.arrayBuffer());
        res.writeHead(200, { 'Content-Type': r.headers.get('content-type') || 'image/jpeg', 'Content-Length': buf.length, 'Cache-Control': 'private, max-age=604800' });
        res.end(buf);
      })
      .catch(() => send(res, 404, { ok: false }));
    return;
  }

  if (p === '/api' && req.method === 'GET') return send(res, 200, { ok: true, data: 'Bulle API' });
  if (p !== '/api' || req.method !== 'POST') return send(res, 404, { ok: false, error: 'Introuvable' });

  const chunks = [];
  let size = 0;
  req.on('data', (c) => {
    size += c.length;
    if (size > MAX_BODY) { send(res, 413, { ok: false, error: 'Fichier trop gros.' }); req.destroy(); }
    else chunks.push(c);
  });
  req.on('end', async () => {
    if (res.writableEnded) return;
    try {
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      checkSecret(body.secret);
      send(res, 200, { ok: true, data: await handle(body) });
    } catch (err) {
      send(res, 200, { ok: false, error: String((err && err.message) || err) });
    }
  });
}).listen(PORT, () => console.log(`Bulle API prête sur le port ${PORT}`));
