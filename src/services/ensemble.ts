// Ce que vous faites à deux dans chaque rubrique, en plus de la bulle du jour.
//
// Rangement dans `settings` (marche aussi sur la version de test).
// Une ligne par personne quand c'est possible : personne n'écrase l'autre.
//   emu:<prénom>        = { <instant>: réaction }
//   idees:<prénom>      = { <idée>: 1 | 0 }              (1 : ça me tente)
//   ideesok             = { <idée>: 1 }                  (envie commune déjà créée)
//   prie:<prénom>       = { <sujet>: date }              (dernière fois qu'on a prié pour ça)
//   nouv:<sujet>:<id>   = { by, t, at }                  (des nouvelles d'un sujet)
//   etapes:<envie>      = [{ id, t, d }]                 (petites étapes d'une envie)
//   dessin:<id>         = { from, word, cat, s, at }
//   dessinvu:<id>       = { at, ok, n }                  (trouvé ou non, en combien d'essais)
import * as api from './api';
import { duo, newId, save } from './bulle';
import { IDEES, type Idee } from './adeuxContent';
import { todayKey } from './time';
import { shuffle } from './random';

const mapOf = <V>(id: string) => {
  const v = api.setting<Record<string, V>>(id);
  return v && typeof v === 'object' ? v : {};
};

// ─── Instants : réactions ─────────────────────────────────────
export type Emotion = 'coeur' | 'rire' | 'encore';
export const EMOTIONS: Record<Emotion, { label: string; said: (who: string) => string }> = {
  coeur: { label: 'Ça me touche', said: (w) => `Ce souvenir touche ${w}` },
  rire: { label: "J'en ris encore", said: (w) => `${w} en rit encore` },
  encore: { label: "J'y retournerais", said: (w) => `${w} y retournerait` },
};
export const emotionOf = (memoryId: string, name: string): Emotion | undefined => mapOf<Emotion>(`emu:${name}`)[memoryId];
export function setEmotion(memoryId: string, e: Emotion | null) {
  const { me } = duo();
  const next = { ...mapOf<Emotion>(`emu:${me}`) };
  if (e) next[memoryId] = e;
  else delete next[memoryId];
  save(`emu:${me}`, next);
}

// ─── Envies : les idées, chacun de son côté ───────────────────
/** Identifiant court et stable d'une idée (son texte peut changer de place dans le fichier). */
const ideeKey = (text: string) => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
};
export const ideeVote = (text: string, name: string) => mapOf<0 | 1>(`idees:${name}`)[ideeKey(text)];
/** Les idées sur lesquelles je n'ai pas donné mon avis. Celles qui tentent déjà l'autre arrivent vite, sans le dire. */
export function ideesToSee(): Idee[] {
  const { me, other } = duo();
  const left = IDEES.filter((i) => ideeVote(i.text, me) === undefined);
  const hot = shuffle(left.filter((i) => ideeVote(i.text, other) === 1));
  const rest = shuffle(left.filter((i) => ideeVote(i.text, other) !== 1));
  // Environ une sur trois vient des idées de l'autre, à une place tirée au hasard : on ne peut pas deviner laquelle.
  const out: Idee[] = [];
  while (hot.length || rest.length) out.push((hot.length && (Math.random() < 0.35 || !rest.length) ? hot : rest).shift()!);
  return out;
}
/** Donne mon avis ; vrai si l'autre en avait envie aussi. */
export function voteIdee(text: string, yes: boolean): boolean {
  const { me, other } = duo();
  save(`idees:${me}`, { ...mapOf<0 | 1>(`idees:${me}`), [ideeKey(text)]: yes ? 1 : 0 });
  return yes && ideeVote(text, other) === 1;
}
export const unvoteIdee = (text: string) => {
  const { me } = duo();
  const next = { ...mapOf<0 | 1>(`idees:${me}`) };
  delete next[ideeKey(text)];
  save(`idees:${me}`, next);
};
/** Idées qui vous tentent tous les deux et qui ne sont pas encore dans vos envies. */
export function ideesCommunes(): Idee[] {
  const { me, other } = duo();
  const ok = mapOf<1>('ideesok');
  return IDEES.filter((i) => ideeVote(i.text, me) === 1 && ideeVote(i.text, other) === 1 && !ok[ideeKey(i.text)]);
}
export const markIdeesOk = (list: Idee[]) =>
  save('ideesok', { ...mapOf<1>('ideesok'), ...Object.fromEntries(list.map((i) => [ideeKey(i.text), 1])) });

// ─── Envies : petites étapes ──────────────────────────────────
export interface Etape { id: string; t: string; d?: boolean }
export const etapesOf = (envieId: string): Etape[] => {
  const v = api.setting<Etape[]>(`etapes:${envieId}`);
  return Array.isArray(v) ? v : [];
};
export const setEtapes = (envieId: string, list: Etape[]) => save(`etapes:${envieId}`, list);
export const newEtape = (t: string): Etape => ({ id: newId(), t: t.trim() });

// ─── Prière ───────────────────────────────────────────────────
export const priedAt = (topicId: string, name: string) => mapOf<string>(`prie:${name}`)[topicId];
export function setPried(topicIds: string[]) {
  if (!topicIds.length) return;
  const { me } = duo();
  const at = new Date().toISOString();
  save(`prie:${me}`, { ...mapOf<string>(`prie:${me}`), ...Object.fromEntries(topicIds.map((id) => [id, at])) });
}
/** « aujourd'hui », « hier », ou rien : un signe, jamais un relevé. */
export function priedWhen(iso?: string): "aujourd'hui" | 'hier' | null {
  if (!iso) return null;
  const d = todayKey(new Date(iso));
  if (d === todayKey()) return "aujourd'hui";
  const y = new Date();
  y.setDate(y.getDate() - 1);
  return d === todayKey(y) ? 'hier' : null;
}
export interface Nouvelle { id: string; by: string; t: string; at: string }
export function nouvellesOf(topicId: string): Nouvelle[] {
  const prefix = `nouv:${topicId}:`;
  return api.list<{ id: string }>('settings')
    .filter((r) => r.id.startsWith(prefix))
    .flatMap((r) => { const v = api.setting<Omit<Nouvelle, 'id'>>(r.id); return v?.t ? [{ ...v, id: r.id }] : []; })
    .sort((a, b) => b.at.localeCompare(a.at));
}
export const addNouvelle = (topicId: string, t: string) =>
  save(`nouv:${topicId}:${newId()}`, { by: duo().me, t: t.trim(), at: new Date().toISOString() });
export const removeNouvelle = (n: Nouvelle) => api.remove('settings', n.id);

// ─── À deux : « Dessine, je devine » ──────────────────────────
/** Un trait : couleur, épaisseur, puis x, y, x, y… sur une feuille de 1000 × 1000. */
export type Trait = number[];
export interface Dessin { id: string; from: string; word: string; cat: string; s: Trait[]; at: string; vu?: { at: string; ok: boolean; n: number } }
/** Le dessin tient dans une case du tableur (50 000 caractères au plus). */
export const MAX_POINTS = 4000;

export function allDessins(): Dessin[] {
  return api.list<{ id: string }>('settings')
    .filter((r) => r.id.startsWith('dessin:'))
    .flatMap((r): Dessin[] => {
      const v = api.setting<Omit<Dessin, 'id'>>(r.id);
      const id = r.id.slice(7);
      return v?.word && Array.isArray(v.s) ? [{ ...v, id, vu: api.setting(`dessinvu:${id}`) }] : [];
    })
    .sort((a, b) => b.at.localeCompare(a.at));
}
/** Les dessins qui attendent que je devine, le plus ancien d'abord. */
export const dessinsToGuess = () => allDessins().filter((d) => d.from !== api.config.me() && !d.vu).reverse();
export const sendDessin = (word: string, cat: string, s: Trait[]) =>
  save(`dessin:${newId()}`, { from: api.config.me(), word, cat, s, at: new Date().toISOString() });
export const closeDessin = (d: Dessin, ok: boolean, n: number) => save(`dessinvu:${d.id}`, { at: new Date().toISOString(), ok, n });
export const removeDessin = (d: Dessin) => { api.remove('settings', `dessin:${d.id}`); if (d.vu) api.remove('settings', `dessinvu:${d.id}`); };

const plain = (t: string) =>
  t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe').replace(/['’-]/g, ' ')
    .replace(/[^a-z0-9 ]/g, '').split(/\s+/).filter((w) => w && !['le', 'la', 'les', 'l', 'un', 'une', 'des', 'du', 'de', 'd'].includes(w))
    .map((w) => w.replace(/[sx]$/, '')).join(' ');
/** Accents, majuscules, articles et pluriels ne comptent pas. */
export const sameWord = (a: string, b: string) => !!plain(a) && plain(a) === plain(b);
