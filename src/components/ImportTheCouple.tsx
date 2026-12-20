// Import des anciens textes de The Couple (fichier préparé à part, jamais dans le code public).
//
// - Visible seulement sur la version du serveur maison (là où l'album Immich existe).
// - Les jours où vous avez écrit tous les deux = un seul récit, avec la version de l'autre en dessous.
// - Les photos ne sont pas copiées : on les retrouve dans l'album « TS » en comparant
//   une petite empreinte de chaque image (photos prises autour de la date du récit).
// - Relancer l'import ne crée pas de doublon : il complète seulement les photos retrouvées.
import React, { useMemo, useRef, useState } from 'react';
import * as api from '../services/api';
import type { Souvenir } from '../services/api';
import { useAlbum, albumPhotoUrl, loadAlbum } from '../services/album';
import { getPlayers } from '../services/settings';
import { useMemoryStore } from '../stores/memoryStore';
import { Button } from './UI';

type ImportPhoto = { hash: string; ar: number; thumb?: string };
type ImportRecit = {
  id: string;
  date: string;
  title: string;
  author: string;
  text: string;
  voices: { author: string; text: string; at: string }[];
  photos: ImportPhoto[];
};
type ImportFile = { kind: string; version: number; names: [string, string]; recits: ImportRecit[] };
type Missing = { title: string; date: string; thumb?: string };

const MAX_DISTANCE = 6; // sur 64 : même photo ≈ 0 à 3, photos différentes ≥ 15
const DAY = 86400000;

// ─── Empreinte d'image (même calcul que le script de préparation) ─
// Gris, découpé en 9 × 8 cases moyennées ; chaque bit dit si une case est plus claire que sa voisine de droite.
function fingerprint(img: HTMLImageElement): { hash: string; ar: number } {
  const W = img.naturalWidth;
  const H = img.naturalHeight;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0);
  const px = ctx.getImageData(0, 0, W, H).data;
  const cells: number[][] = [];
  for (let cy = 0; cy < 8; cy++) {
    const y0 = Math.floor((cy * H) / 8);
    const y1 = Math.floor(((cy + 1) * H) / 8);
    const row: number[] = [];
    for (let cx = 0; cx < 9; cx++) {
      const x0 = Math.floor((cx * W) / 9);
      const x1 = Math.floor(((cx + 1) * W) / 9);
      let tot = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = (y * W + x) * 4;
          tot += 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
        }
      }
      row.push(tot / Math.max(1, (y1 - y0) * (x1 - x0)));
    }
    cells.push(row);
  }
  let hex = '';
  for (let cy = 0; cy < 8; cy++) {
    for (let half = 0; half < 2; half++) {
      let nib = 0;
      for (let k = 0; k < 4; k++) {
        const cx = half * 4 + k;
        nib = (nib << 1) | (cells[cy][cx] > cells[cy][cx + 1] ? 1 : 0);
      }
      hex += nib.toString(16);
    }
  }
  return { hash: hex, ar: W / H };
}

function distance(a: string, b: string): number {
  let d = 0;
  for (let i = 0; i < a.length; i++) {
    let x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    while (x) {
      d += x & 1;
      x >>= 1;
    }
  }
  return d;
}

const fingerprints = new Map<string, Promise<{ hash: string; ar: number } | null>>();
function albumFingerprint(id: string) {
  if (!fingerprints.has(id)) {
    fingerprints.set(
      id,
      new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
          try {
            resolve(fingerprint(img));
          } catch {
            resolve(null);
          }
        };
        img.onerror = () => resolve(null);
        img.src = `${albumPhotoUrl(id)}?size=thumbnail`;
      })
    );
  }
  return fingerprints.get(id)!;
}

/** Calcule les empreintes par petits paquets (le téléphone ne charge pas tout d'un coup). */
async function fingerprintsOf(ids: string[]) {
  const out = new Map<string, { hash: string; ar: number }>();
  for (let i = 0; i < ids.length; i += 8) {
    const chunk = ids.slice(i, i + 8);
    const res = await Promise.all(chunk.map(albumFingerprint));
    chunk.forEach((id, k) => res[k] && out.set(id, res[k]!));
  }
  return out;
}

/** Cherche chaque photo du récit dans l'album, d'abord autour du jour, puis sur le mois précédent. */
async function findPhotos(r: ImportRecit, album: Souvenir[]): Promise<{ ids: string[]; missing: ImportPhoto[] }> {
  const day = Date.parse(r.date.slice(0, 10));
  const inWindow = (from: number, to: number) =>
    album.filter((s) => {
      const d = (Date.parse((s.date || '').slice(0, 10)) - day) / DAY;
      return d >= from && d <= to;
    });
  const ids: (string | null)[] = r.photos.map(() => null);
  for (const [from, to] of [[-4, 3], [-40, 3]] as const) {
    if (ids.every(Boolean)) break;
    const pool = inWindow(from, to);
    const prints = await fingerprintsOf(pool.map((s) => s.id));
    r.photos.forEach((p, i) => {
      if (ids[i]) return;
      let best: { id: string; d: number } | null = null;
      for (const [id, fp] of prints) {
        if (ids.includes(id)) continue;
        if (Math.abs(fp.ar - p.ar) / p.ar > 0.1) continue;
        const d = distance(fp.hash, p.hash);
        if (d <= MAX_DISTANCE && (!best || d < best.d)) best = { id, d };
      }
      if (best) ids[i] = best.id;
    });
  }
  return { ids: ids.filter((x): x is string => !!x), missing: r.photos.filter((_, i) => !ids[i]) };
}

export const ImportTheCouple: React.FC = () => {
  const album = useAlbum();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<ImportFile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [swap, setSwap] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [report, setReport] = useState<{ added: number; completed: number; found: number; total: number; missing: Missing[] } | null>(null);

  const players = getPlayers();
  // « Stiv » va au prénom qui commence par « St », sinon au premier.
  const guess = useMemo(() => {
    if (!players) return null;
    const stiv = players.find((p) => p.toLowerCase().startsWith('st')) || players[0];
    const tee = players.find((p) => p !== stiv)!;
    return swap ? { Stiv: tee, Tee: stiv } : { Stiv: stiv, Tee: tee };
  }, [players, swap]);

  // Rien à faire sur la version de test (pas d'album) : la section ne s'affiche pas.
  if (album === 'indisponible' || !players) return null;

  const pick = async (f?: File) => {
    setError(null);
    setReport(null);
    if (!f) return;
    try {
      const data = JSON.parse(await f.text()) as ImportFile;
      if (data.kind !== 'bulle-import-thecouple' || !Array.isArray(data.recits)) throw new Error();
      setFile(data);
    } catch {
      setError("Ce fichier n'est pas un import The Couple.");
    }
  };

  const run = async () => {
    if (!file || !guess) return;
    const who = (n: string) => (guess as Record<string, string>)[n] || n;
    setProgress('Chargement de l’album…');
    let list: Souvenir[] = [];
    try {
      list = await loadAlbum(true);
    } catch {
      /* sans album : textes seuls */
    }
    const existing = new Map(api.list<{ id: string; immich_ids?: string[] }>('moments').map((m) => [m.id, m]));
    let added = 0;
    let completed = 0;
    let found = 0;
    let total = 0;
    const missing: Missing[] = [];
    for (let i = 0; i < file.recits.length; i++) {
      const r = file.recits[i];
      setProgress(`Recherche des photos… ${i + 1} / ${file.recits.length}`);
      total += r.photos.length;
      const { ids, missing: miss } = r.photos.length && list.length ? await findPhotos(r, list) : { ids: [] as string[], missing: r.photos };
      found += ids.length;
      miss.forEach((p) => missing.push({ title: r.title, date: r.date, thumb: p.thumb }));
      const date = new Date(r.date).toISOString();
      const before = existing.get(r.id);
      if (!before) {
        api.upsert('moments', {
          id: r.id,
          title: r.title,
          text: r.text,
          date,
          ambiance: 'calme',
          source: 'thecouple',
          author: who(r.author),
          voices: r.voices.map((v) => ({ author: who(v.author), text: v.text, at: v.at })),
          immich_ids: ids.length ? ids : undefined,
          favorite: false,
          created_at: date,
        });
        added++;
      } else {
        // Déjà importé : on ne touche pas au texte (il a pu être retouché), on ajoute les photos retrouvées.
        const had = Array.isArray(before.immich_ids) ? before.immich_ids : [];
        const next = [...had, ...ids.filter((id) => !had.includes(id))];
        if (next.length > had.length) {
          api.update('moments', r.id, { immich_ids: next });
          completed++;
        }
      }
    }
    await useMemoryStore.getState().loadMemories();
    setProgress(null);
    setFile(null);
    setReport({ added, completed, found, total, missing });
  };

  return (
    <div className="stack-sm">
      <label className="muted small">Anciens textes (The Couple)</label>
      {!file && !progress && (
        <>
          <input ref={input} type="file" accept="application/json,.json" style={{ display: 'none' }} onChange={(e) => pick(e.target.files?.[0])} />
          <button className="link-btn quiet" style={{ alignSelf: 'flex-start' }} onClick={() => input.current?.click()}>Importer un fichier…</button>
        </>
      )}
      {error && <p className="small" style={{ margin: 0, color: 'var(--danger, #b4483c)' }}>{error}</p>}
      {file && guess && !progress && (
        <div className="stack-sm">
          <p className="small" style={{ margin: 0 }}>
            {file.recits.length} récits à ajouter dans Histoire. « Stiv » → <strong>{guess.Stiv}</strong>, « Tee » → <strong>{guess.Tee}</strong>{' '}
            <button className="link-btn quiet" onClick={() => setSwap(!swap)}>inverser</button>
          </p>
          <div className="row">
            <Button full variant="secondary" onClick={() => setFile(null)}>Annuler</Button>
            <Button full onClick={run}>Importer</Button>
          </div>
        </div>
      )}
      {progress && <p className="muted small" style={{ margin: 0 }}>{progress}</p>}
      {report && (
        <div className="stack-sm">
          <p className="small" style={{ margin: 0 }}>
            {!report.added && !report.completed ? 'Rien de nouveau : tout était déjà importé. ' : ''}
            {report.added ? `${report.added} récits ajoutés. ` : ''}
            {report.completed ? `${report.completed} récits complétés. ` : ''}
            {report.total ? `${report.found} photos sur ${report.total} retrouvées dans l’album TS.` : ''}
          </p>
          {report.missing.length > 0 && (
            <>
              <p className="muted small" style={{ margin: 0 }}>
                Pas trouvées dans l’album (ajoute-les dans TS puis relance l’import pour les relier) :
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {report.missing.map((m, i) => (
                  <figure key={i} style={{ margin: 0, width: 72 }}>
                    {m.thumb && <img src={m.thumb} alt="" style={{ width: 72, height: 72, objectFit: 'cover', borderRadius: 8, display: 'block' }} />}
                    <figcaption className="muted" style={{ fontSize: 10, lineHeight: 1.2, marginTop: 2 }}>
                      {new Date(m.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: '2-digit' })}
                    </figcaption>
                  </figure>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
