// Migration unique : Google Sheets/Drive → serveur maison.
// Usage : node migrate.mjs seed-google.json
// - lit l'export des onglets (seed-google.json),
// - télécharge chaque photo depuis Drive (lien non listé),
// - écrit data/db.json et data/photos/.
// Ne fait rien si data/db.json existe déjà (pour ne jamais écraser).

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const DATA_DIR = process.env.DATA_DIR || '/data';
const BASE = (process.env.BASE_PATH || '/bulle').replace(/\/$/, '');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const PHOTOS = path.join(DATA_DIR, 'photos');

if (fs.existsSync(DB_FILE)) {
  console.error('db.json existe déjà : migration annulée (rien n\'a été modifié).');
  process.exit(1);
}
fs.mkdirSync(PHOTOS, { recursive: true });

const seed = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const EXT = { 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/png': '.png', 'image/gif': '.gif', 'image/heic': '.heic' };

async function download(fileId) {
  const urls = [
    `https://drive.google.com/uc?export=download&id=${fileId}`,
    `https://lh3.googleusercontent.com/d/${fileId}=s0`,
  ];
  for (const u of urls) {
    try {
      const res = await fetch(u, { redirect: 'follow' });
      const type = (res.headers.get('content-type') || '').split(';')[0];
      if (res.ok && type.startsWith('image/')) return { buf: Buffer.from(await res.arrayBuffer()), type };
    } catch { /* essai suivant */ }
  }
  throw new Error('Téléchargement impossible : ' + fileId);
}

let ok = 0;
for (const m of seed.moments || []) {
  if (!m.photo_file_id) continue;
  const { buf, type } = await download(m.photo_file_id);
  const name = crypto.randomUUID() + (EXT[type] || '.jpg');
  fs.writeFileSync(path.join(PHOTOS, name), buf);
  m.photo_file_id = name;
  m.photo_url = `${BASE}/photos/${name}`;
  ok++;
  console.log(`Photo ${ok} : ${(buf.length / 1e6).toFixed(1)} Mo`);
}

seed.game_sessions = []; // les scores ne sont pas repris
fs.writeFileSync(DB_FILE, JSON.stringify(seed, null, 1));
const count = Object.entries(seed).map(([t, r]) => `${t}: ${r.length}`).join(', ');
console.log(`Migration terminée. ${count}. Photos : ${ok}.`);
