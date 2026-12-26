// « Noms de code » : à deux et dans la même équipe, chacun quand il veut.
//
// 25 mots, et une grille secrète par personne : 9 mots à faire deviner, 3 pièges, 13 neutres.
// 15 mots à trouver en tout (3 sont communs), en 9 tours. À chaque tour, l'un donne un indice
// d'après SA grille, l'autre retourne des mots.
//
// Rangement dans `settings` : code:<id> = { p, m, k, t, at, w, f }
//   p : les deux prénoms ; m : les mots ; k : leurs grilles (v = à trouver, x = piège, n = neutre)
//   t : les tours ; w : qui doit jouer, f : partie finie (lus par le serveur pour prévenir l'autre)
// Une seule personne écrit à un moment donné : celle dont c'est le tour.
import * as api from './api';
import { duo, newId, save } from './bulle';
import { CODES } from './adeuxContent';
import { pickFresh, shuffle } from './random';

export const TOURS = 9;
/** b : qui donne l'indice, c : l'indice (vide pendant le dernier souffle), n : combien de mots, g : les mots retournés, s : arrêt volontaire. */
export interface Tour { b: string; c: string; n: number; g: number[]; s?: boolean }
export interface Partie { id: string; p: [string, string]; m: string[]; k: [string, string]; t: Tour[]; at: string }
export interface Etat {
  phase: 'indice' | 'devine' | 'souffle' | 'gagne' | 'perdu';
  giver: string; guesser: string;
  /** Qui doit jouer (personne si c'est fini). */
  w: string;
  found: boolean[];
  /** Mots déjà retournés pour rien, d'après la grille de chacun. */
  neutres: Record<string, number[]>;
  left: number; tour: number; fatal: number;
}

/** Deux grilles qui se répondent : 3 mots communs, 1 piège commun, et des pièges cachés sous des mots à trouver. */
export function grilles(): [string, string] {
  const paires = ['vv', 'vv', 'vv', 'vx', 'xv', 'xx', 'xn', 'nx', ...Array(5).fill('vn'), ...Array(5).fill('nv'), ...Array(7).fill('nn')];
  const p = shuffle(paires);
  return [p.map((x) => x[0]).join(''), p.map((x) => x[1]).join('')];
}
export const grilleDe = (g: Pick<Partie, 'p' | 'k'>, name: string) => g.k[g.p[0] === name ? 0 : 1];

export function lire(g: Omit<Partie, 'id'>): Etat {
  const autre = (n: string) => (g.p[0] === n ? g.p[1] : g.p[0]);
  const found: boolean[] = Array(g.m.length).fill(false);
  const neutres: Record<string, number[]> = { [g.p[0]]: [], [g.p[1]]: [] };
  const reste = (n: string) => [...grilleDe(g, n)].filter((c, i) => c === 'v' && !found[i]).length;
  const total = () => g.m.filter((_, i) => !found[i] && (g.k[0][i] === 'v' || g.k[1][i] === 'v')).length;
  const etat = (phase: Etat['phase'], giver: string, w: string, tour: number, fatal = -1): Etat =>
    ({ phase, giver, guesser: autre(giver), w, found, neutres, left: total(), tour, fatal });

  for (let i = 0; i < g.t.length; i++) {
    const t = g.t[i];
    const souffle = i >= TOURS;
    let clos = !!t.s;
    for (const x of t.g) {
      const c = grilleDe(g, t.b)[x];
      if (c === 'v') found[x] = true;
      else if (c === 'x' || souffle) return etat('perdu', t.b, '', i + 1, x);
      else { neutres[t.b].push(x); clos = true; }
    }
    if (!total()) return etat('gagne', t.b, '', i + 1);
    if (!clos && reste(t.b)) return etat(souffle ? 'souffle' : 'devine', t.b, autre(t.b), i + 1);
  }
  const last = g.t[g.t.length - 1];
  const next = last ? autre(last.b) : g.p[0];
  const giver = reste(next) ? next : autre(next); // plus rien à faire deviner : l'autre continue
  const n = g.t.length;
  return n >= TOURS ? etat('souffle', giver, autre(giver), n + 1) : etat('indice', giver, giver, n + 1);
}

export const parties = (): Partie[] =>
  api.list<{ id: string }>('settings').filter((r) => r.id.startsWith('code:')).flatMap((r) => {
    const v = api.setting<Omit<Partie, 'id'>>(r.id);
    return v && Array.isArray(v.t) && Array.isArray(v.m) ? [{ ...v, id: r.id.slice(5) }] : [];
  }).sort((a, b) => a.at.localeCompare(b.at));
const finie = (g: Partie) => ['gagne', 'perdu'].includes(lire(g).phase);
/** La partie en cours (la plus ancienne si deux ont démarré en même temps), sinon la dernière finie. */
export const partieEnCours = (): Partie | undefined => { const all = parties(); return all.find((g) => !finie(g)) || all[all.length - 1]; };

function ranger(id: string, g: Omit<Partie, 'id'>) {
  const e = lire(g);
  save(`code:${id}`, { p: g.p, m: g.m, k: g.k, t: g.t, at: g.at, w: e.w, ...(e.w ? {} : { f: e.phase }) });
}
/** Une grille toute neuve : elle n'est enregistrée qu'avec le premier indice. */
export function nouvelleGrille(): Omit<Partie, 'id'> {
  const { me, other } = duo();
  const m: string[] = [];
  while (m.length < 25) m.push(pickFresh('codes', CODES.filter((c) => !m.includes(c)))!);
  return { p: [me, other], m, k: grilles(), t: [], at: new Date().toISOString() };
}
export function lancer(g: Omit<Partie, 'id'>, c: string, n: number) {
  parties().filter(finie).forEach((x) => api.remove('settings', `code:${x.id}`)); // les parties finies ne sont pas gardées
  ranger(newId(), { ...g, t: [{ b: duo().me, c, n, g: [] }], at: new Date().toISOString() });
}
/** Modifie la partie si rien n'a bougé entre-temps et que c'est bien à moi. */
function jouer(g: Partie, f: (t: Tour[], e: Etat) => Tour[]) {
  const v = api.setting<Omit<Partie, 'id'>>(`code:${g.id}`);
  if (!v || JSON.stringify(v.t) !== JSON.stringify(g.t)) return;
  const e = lire(v);
  if (e.w === duo().me) ranger(g.id, { ...v, t: f(v.t, e) });
}
export const donnerIndice = (g: Partie, c: string, n: number) => jouer(g, (t, e) => [...t, { b: e.giver, c, n, g: [] }]);
/** Le tour ouvert ; pendant le dernier souffle, il s'ouvre au premier mot retourné. */
const surTour = (t: Tour[], e: Etat, f: (x: Tour) => Tour): Tour[] =>
  t.length < e.tour ? [...t, f({ b: e.giver, c: '', n: 0, g: [] })] : [...t.slice(0, -1), f(t[t.length - 1])];
export const retourner = (g: Partie, i: number) => jouer(g, (t, e) => surTour(t, e, (x) => ({ ...x, g: [...x.g, i] })));
export const arreter = (g: Partie) => jouer(g, (t, e) => surTour(t, e, (x) => ({ ...x, s: true })));
export const abandonner = (g: Partie) => api.remove('settings', `code:${g.id}`);

const norm = (s: string) => s.trim().toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** Un indice = un seul mot, qui n'est pas (presque) déjà sur la table. Renvoie ce qui cloche. */
export function verifier(indice: string, mots: string[]): string {
  const c = norm(indice);
  if (!c) return '';
  if (/\s/.test(c)) return 'Un seul mot.';
  const base = (x: string) => x.replace(/[sx]$/, '');
  const pris = mots.find((m) => { const n = norm(m); return base(n) === base(c) || (Math.min(n.length, c.length) >= 5 && (n.startsWith(c) || c.startsWith(n))); });
  return pris ? `Trop proche de « ${pris} », qui est sur la table.` : '';
}
