// Les jeux qui se jouent chacun quand il veut, un coup après l'autre.
//
// Rangement dans `settings` (marche aussi sur la version de test) :
//   hist:<id>             = { l: [{ b, t }], at } (« Histoire à quatre mains » : la 1re ligne est le début choisi)
//   code:<id>             : voir codes.ts        (« Noms de code »)
//   perso:<id>            = { t }                (« Time's Up » : quelqu'un de votre entourage)
// Une seule personne écrit chaque ligne à un moment donné : celle dont c'est le tour.
import * as api from './api';
import { lire, partieEnCours } from './codes';
import { duo, newId, readLocal, save, writeLocal } from './bulle';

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

// ─── Time's Up ────────────────────────────────────────────
export const listPerso = () => rows<{ t: string }>('perso:').filter((p) => p.t);
export const addPerso = (t: string) => { if (!listPerso().some((p) => p.t.toLowerCase() === t.trim().toLowerCase())) save(`perso:${newId()}`, { t: t.trim() }); };
export const removePerso = (id: string) => api.remove('settings', `perso:${id}`);

// ─── Ce qui m'attend ──────────────────────────────────────────
export interface Attente { game: 'histoire' | 'noms-de-code'; label: string; text: string }
/** Seulement ce que l'autre a fait pour moi. */
export function jeuxAMoi(): Attente[] {
  const { me, other } = duo();
  const out: Attente[] = [];
  const seen = vues();
  const h = histoires();
  if (h.some(histoireAMoi)) out.push({ game: 'histoire', label: 'Votre histoire continue', text: `${other} a écrit la suite` });
  else if (h.some((x) => histoireFinie(x) && !seen.includes(x.id) && x.l[x.l.length - 1].b !== me)) out.push({ game: 'histoire', label: 'Votre histoire est finie', text: 'Viens la lire en entier' });
  const c = partieEnCours();
  if (c) {
    const e = lire(c);
    if (e.w === me) out.push({ game: 'noms-de-code', label: 'Noms de code', text: e.phase === 'devine' ? `${other} t'a laissé un indice` : e.phase === 'indice' ? 'À toi de donner un indice' : 'Dernière chance : à toi de deviner' });
    else if (!e.w && e.guesser !== me && !seen.includes(c.id)) out.push({ game: 'noms-de-code', label: 'Noms de code', text: 'La partie est finie, viens voir' });
  }
  return out;
}
