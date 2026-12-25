// Les jeux qui se jouent chacun quand il veut, un coup après l'autre.
//
// Rangement dans `settings` (marche aussi sur la version de test) :
//   p4:<id>               = { a, m, at }          (« Quatre à la suite » : qui a commencé, colonnes jouées « 3324… »)
//   hist:<id>             = { l: [{ b, t }], at } (« Histoire à quatre mains » : la 1re ligne est le début choisi)
//   motjour:<jour>:<qui>  = { g }                 (« Le mot caché » du jour : les essais)
//   cache:<id>            = { from, w, t?, at }   (mot caché pour l'autre, avec un message)
//   cachevu:<id>          = { g }                 (les essais de l'autre)
//   perso:<id>            = { t }                (« Qui suis-je ? » : quelqu'un de votre entourage)
// Une seule personne écrit chaque ligne à un moment donné : celle dont c'est le tour.
import * as api from './api';
import { duo, newId, readLocal, save, writeLocal } from './bulle';
import { MOTS } from './adeuxContent';
import { todayKey } from './time';

function rows<T>(prefix: string): (T & { id: string })[] {
  return api.list<{ id: string }>('settings').filter((r) => r.id.startsWith(prefix)).flatMap((r) => {
    const v = api.setting<T>(r.id);
    return v ? [{ ...v, id: r.id.slice(prefix.length) }] : [];
  });
}
const now = () => new Date().toISOString();
const VUES = 'bulle_parties_vues';
const vues = (): string[] => { try { return JSON.parse(readLocal(VUES) || '[]'); } catch { return []; } };
/** Fin de partie déjà regardée sur ce téléphone. */
export const markVue = (id: string) => { if (!vues().includes(id)) writeLocal(VUES, JSON.stringify([...vues(), id].slice(-60))); };

// ─── Quatre à la suite ────────────────────────────────────────
export const COLS = 7;
export const LIGNES = 6;
export interface Quatre { id: string; a: string; m: string; at: string }
export interface Plateau { cells: (string | null)[]; turn: string; winner: string | null; line: number[]; full: boolean; last: number }

/** Rejoue les coups : case = colonne + ligne × 7, la ligne 0 est en bas. */
export function plateauOf(g: Pick<Quatre, 'a' | 'm'>, second: string): Plateau {
  const cells: (string | null)[] = Array(COLS * LIGNES).fill(null);
  let last = -1;
  let line: number[] = [];
  let winner: string | null = null;
  [...g.m].forEach((ch, i) => {
    const c = Number(ch);
    let r = 0;
    while (r < LIGNES && cells[c + r * COLS]) r++;
    if (r === LIGNES || winner) return;
    const who = i % 2 ? second : g.a;
    last = c + r * COLS;
    cells[last] = who;
    for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
      const run = [last];
      for (const s of [1, -1]) for (let k = 1; k < 4; k++) {
        const x = c + dc * k * s;
        const y = r + dr * k * s;
        if (x < 0 || x >= COLS || y < 0 || y >= LIGNES || cells[x + y * COLS] !== who) break;
        run.push(x + y * COLS);
      }
      if (run.length >= 4) { winner = who; line = [...line, ...run]; }
    }
  });
  return { cells, last, line, winner, full: g.m.length >= COLS * LIGNES, turn: g.m.length % 2 ? second : g.a };
}
const secondOf = (g: { a: string }) => { const { me, other } = duo(); return g.a === me ? other : me; };
export const plateau = (g: Quatre) => plateauOf(g, secondOf(g));
/** La partie en cours (la plus ancienne si deux ont démarré en même temps), sinon la dernière finie. */
export function currentQuatre(): Quatre | undefined {
  const all = rows<Omit<Quatre, 'id'>>('p4:').filter((g) => typeof g.m === 'string').sort((x, y) => x.at.localeCompare(y.at));
  return all.find((g) => { const p = plateau(g); return !p.winner && !p.full; }) || all[all.length - 1];
}
/** Nouvelle partie. Les parties finies ne sont pas gardées. */
export function newQuatre(first: string, m = ''): string {
  rows<Omit<Quatre, 'id'>>('p4:').forEach((g) => { const p = plateau(g); if (p.winner || p.full) api.remove('settings', `p4:${g.id}`); });
  const id = newId();
  save(`p4:${id}`, { a: first, m, at: now() });
  return id;
}
export function playQuatre(g: Quatre, col: number) {
  const fresh = api.setting<Omit<Quatre, 'id'>>(`p4:${g.id}`);
  if (!fresh || fresh.m !== g.m) return; // l'autre a joué entre-temps
  save(`p4:${g.id}`, { ...fresh, m: `${fresh.m}${col}` });
}

// ─── Histoire à quatre mains ──────────────────────────────────
export const LIGNES_HISTOIRE = 8;
export interface Histoire { id: string; l: { b: string; t: string }[]; at: string }
export const histoires = (): Histoire[] =>
  rows<Omit<Histoire, 'id'>>('hist:').filter((h) => Array.isArray(h.l) && h.l.length > 0).sort((a, b) => b.at.localeCompare(a.at));
// La 1re ligne (le début) ne compte pas.
export const histoireFinie = (h: Histoire) => h.l.length > LIGNES_HISTOIRE;
export const histoireAMoi = (h: Histoire) => !histoireFinie(h) && h.l[h.l.length - 1].b !== api.config.me();
export function newHistoire(debut: string, suite: string): string {
  const { me } = duo();
  const id = newId();
  save(`hist:${id}`, { l: [{ b: '', t: debut }, { b: me, t: suite.trim() }], at: now() });
  return id;
}
export function writeHistoire(h: Histoire, t: string) {
  const fresh = api.setting<Omit<Histoire, 'id'>>(`hist:${h.id}`);
  if (!fresh || fresh.l.length !== h.l.length) return;
  save(`hist:${h.id}`, { ...fresh, l: [...fresh.l, { b: api.config.me(), t: t.trim() }] });
}
export const removeHistoire = (h: Histoire) => api.remove('settings', `hist:${h.id}`);

// ─── Le mot caché ─────────────────────────────────────────────
export const ESSAIS = 6;
export type Etat = 'bien' | 'present' | 'absent';
/** Majuscules, sans accents ni œ : ce qui se tape sur le petit clavier. */
export const lettres = (s: string) => s.trim().toUpperCase().replace(/Œ/g, 'OE').replace(/Æ/g, 'AE').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export const motValide = (s: string) => /^[A-Z]{4,8}$/.test(lettres(s));

/** Une lettre bien placée ne compte qu'une fois : les doubles sont traités comme il faut. */
export function compare(guess: string, word: string): Etat[] {
  const out: Etat[] = [...guess].map((c, i) => (c === word[i] ? 'bien' : 'absent'));
  const left = [...word].filter((_, i) => out[i] !== 'bien');
  [...guess].forEach((c, i) => {
    const k = out[i] === 'bien' ? -1 : left.indexOf(c);
    if (k >= 0) { out[i] = 'present'; left.splice(k, 1); }
  });
  return out;
}
export interface Cache { id: string; from: string; w: string; t?: string; at: string; g: string[] }
/** Un mot par jour, sans répétition avant d'avoir fait le tour de la liste (elle est alphabétique : on avance par grands pas). */
export function motDuJour(day = todayKey()): string {
  const n = MOTS.length;
  const pgcd = (a: number, b: number): number => (b ? pgcd(b, a % b) : a);
  let step = Math.floor(n * 0.38);
  while (pgcd(step, n) !== 1) step++;
  return MOTS[((Date.parse(`${day}T00:00:00Z`) / 86400000) * step) % n];
}
export const essaisDuJour = (name: string, day = todayKey()) => api.setting<{ g: string[] }>(`motjour:${day}:${name}`)?.g || [];
export const saveEssaisDuJour = (g: string[], day: string) => save(`motjour:${day}:${api.config.me()}`, { g });
export const fini = (g: string[], w: string) => g.includes(w) || g.length >= ESSAIS;
export const caches = (): Cache[] =>
  rows<Omit<Cache, 'id' | 'g'>>('cache:').filter((c) => c.w && c.from)
    .map((c) => ({ ...c, g: api.setting<{ g: string[] }>(`cachevu:${c.id}`)?.g || [] }))
    .sort((a, b) => b.at.localeCompare(a.at));
export const hideMot = (w: string, t: string) =>
  save(`cache:${newId()}`, { from: api.config.me(), w: lettres(w), ...(t.trim() ? { t: t.trim() } : {}), at: now() });
export const saveCache = (id: string, g: string[]) => save(`cachevu:${id}`, { g });

// ─── Qui suis-je ? ────────────────────────────────────────────
export const listPerso = () => rows<{ t: string }>('perso:').filter((p) => p.t);
export const addPerso = (t: string) => { if (!listPerso().some((p) => p.t.toLowerCase() === t.trim().toLowerCase())) save(`perso:${newId()}`, { t: t.trim() }); };
export const removePerso = (id: string) => api.remove('settings', `perso:${id}`);

// ─── Ce qui m'attend ──────────────────────────────────────────
export interface Attente { game: 'quatre' | 'histoire' | 'mot-cache'; label: string; text: string }
/** Seulement ce que l'autre a fait pour moi. Le mot du jour n'y est pas : on y joue si on en a envie. */
export function jeuxAMoi(): Attente[] {
  const { me, other } = duo();
  const out: Attente[] = [];
  const seen = vues();
  if (caches().some((c) => c.from !== me && !fini(c.g, c.w))) out.push({ game: 'mot-cache', label: `${other} t'a caché un mot`, text: 'Trouve-le pour lire son message' });
  const h = histoires();
  if (h.some(histoireAMoi)) out.push({ game: 'histoire', label: 'Votre histoire continue', text: `${other} a écrit la suite` });
  else if (h.some((x) => histoireFinie(x) && !seen.includes(x.id) && x.l[x.l.length - 1].b !== me)) out.push({ game: 'histoire', label: 'Votre histoire est finie', text: 'Viens la lire en entier' });
  const q = currentQuatre();
  if (q) {
    const p = plateau(q);
    const over = !!p.winner || p.full;
    if (!over && p.turn === me) out.push({ game: 'quatre', label: 'Quatre à la suite', text: q.m ? `${other} a joué, à toi` : `${other} te laisse commencer` });
    else if (over && !seen.includes(q.id) && p.turn === me) out.push({ game: 'quatre', label: 'Quatre à la suite', text: 'La partie est finie, viens voir' });
  }
  return out;
}
