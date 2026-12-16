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

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = process.env.DATA_DIR || '/data';
const BASE = (process.env.BASE_PATH || '/bulle').replace(/\/$/, ''); // préfixe public
const TRASH_RETENTION_DAYS = 30;
const MAX_BODY = 40 * 1024 * 1024; // 40 Mo (photo en base64)

const DB_FILE = path.join(DATA_DIR, 'db.json');
const PHOTOS = path.join(DATA_DIR, 'photos');
const TRASH = path.join(DATA_DIR, 'trash');
const SECRET_FILE = path.join(DATA_DIR, 'secret.txt');
for (const d of [DATA_DIR, PHOTOS, TRASH]) fs.mkdirSync(d, { recursive: true });

// Une table = une liste de lignes. Mêmes colonnes que l'ancien Sheets.
const TABLES = {
  moments: ['id', 'title', 'text', 'date', 'ambiance', 'location', 'collection_ids', 'favorite', 'source', 'source_id', 'photo_url', 'photo_file_id', 'poetic', 'author', 'deleted_at', 'created_at', 'updated_at'],
  collections: ['id', 'name', 'cover_photo', 'author', 'created_at', 'updated_at'],
  bucket_items: ['id', 'title', 'timing', 'completed', 'completed_at', 'completed_by', 'author', 'created_at', 'updated_at'],
  prayer_topics: ['id', 'title', 'description', 'type', 'category', 'status', 'answered_at', 'answered_by', 'archived_at', 'author', 'created_at', 'updated_at'],
  game_sessions: ['id', 'game_id', 'played_at', 'summary', 'winner', 'scores', 'mode', 'fun_fact', 'author', 'created_at', 'updated_at'],
  custom_questions: ['id', 'theme', 'question', 'author', 'created_at', 'updated_at'],
  custom_defis: ['id', 'text', 'author', 'created_at', 'updated_at'],
  settings: ['id', 'value', 'updated_by', 'created_at', 'updated_at'],
};

// ─── Base de données (fichier JSON, écriture atomique) ────────
function loadDb() {
  let db = {};
  try { db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); } catch { /* premier lancement */ }
  for (const t of Object.keys(TABLES)) if (!Array.isArray(db[t])) db[t] = [];
  return db;
}
let db = loadDb();

function saveDb() {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 1));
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

// ─── Code secret ──────────────────────────────────────────────
function checkSecret(secret) {
  let expected = '';
  try { expected = fs.readFileSync(SECRET_FILE, 'utf8').trim(); } catch { /* absent */ }
  if (!expected) throw new Error('Code secret non configuré sur le serveur.');
  const a = Buffer.from(String(secret || ''));
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) throw new Error('Code secret incorrect.');
}

// ─── Routage des actions ──────────────────────────────────────
function handle(req) {
  switch (req.action) {
    case 'ping': return 'pong';
    case 'bootstrap': return db;
    case 'list': assertTable(req.table); return db[req.table];
    case 'batch': { const r = (req.ops || []).map(applyOp); saveDb(); return r; }
    case 'insert': case 'update': case 'upsert': case 'delete': { const r = applyOp(req); saveDb(); return r; }
    case 'uploadPhoto': return uploadPhoto(req);
    case 'trashPhoto': trashPhoto(req.file_id); return true;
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

  if (p === '/api' && req.method === 'GET') return send(res, 200, { ok: true, data: 'Bulle API' });
  if (p !== '/api' || req.method !== 'POST') return send(res, 404, { ok: false, error: 'Introuvable' });

  const chunks = [];
  let size = 0;
  req.on('data', (c) => {
    size += c.length;
    if (size > MAX_BODY) { send(res, 413, { ok: false, error: 'Fichier trop gros.' }); req.destroy(); }
    else chunks.push(c);
  });
  req.on('end', () => {
    if (res.writableEnded) return;
    try {
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      checkSecret(body.secret);
      send(res, 200, { ok: true, data: handle(body) });
    } catch (err) {
      send(res, 200, { ok: false, error: String((err && err.message) || err) });
    }
  });
}).listen(PORT, () => console.log(`Bulle API prête sur le port ${PORT}`));
