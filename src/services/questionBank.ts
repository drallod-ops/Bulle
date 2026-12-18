// La banque de questions et le tri « Sélectionne tes questions ».
//
// Rangement (aucune question perso dans le code, qui est public) :
// - une question à trier = une ligne de custom_questions, thème « __tri:Légère » ou « __tri:Profonde » ;
// - gardée par l'un de vous = son thème devient « Légères » ou « Profondes » :
//   elle rejoint alors la question du jour et le jeu « À propos de toi » ;
// - écartée = une ligne « tri:<id>:<prénom> » dans settings. Elle disparaît
//   pour celui qui l'a écartée, et reste proposée à l'autre tant qu'il n'a pas tranché.
import * as api from './api';
import type { CustomQuestion, CustomDefi } from '../types';

export type Ton = 'Légère' | 'Profonde';
export const TONS: Ton[] = ['Légère', 'Profonde'];

const TRI_PREFIX = '__tri:';
export const KEPT_THEMES: Record<Ton, string> = { Légère: 'Légères', Profonde: 'Profondes' };

export const isCandidate = (q: CustomQuestion) => q.theme.startsWith(TRI_PREFIX);
export const isKept = (q: CustomQuestion) => q.theme === KEPT_THEMES['Légère'] || q.theme === KEPT_THEMES['Profonde'];

export function tonOf(q: CustomQuestion): Ton | null {
  if (q.theme === `${TRI_PREFIX}Légère` || q.theme === KEPT_THEMES['Légère']) return 'Légère';
  if (q.theme === `${TRI_PREFIX}Profonde` || q.theme === KEPT_THEMES['Profonde']) return 'Profonde';
  return null;
}

const questions = () => api.list<CustomQuestion>('custom_questions');
const skipKey = (id: string, name: string) => `tri:${id}:${name}`;
const skipped = (id: string, name: string) => api.list<{ id: string }>('settings').some((r) => r.id === skipKey(id, name));

/** Questions gardées (au moins l'un de vous a dit oui). */
export const keptQuestions = () => questions().filter(isKept);

/** Questions qui restent à trier pour cette personne. */
export function toSort(name: string): CustomQuestion[] {
  return questions()
    .filter((q) => isCandidate(q) && !skipped(q.id, name))
    .sort((a, b) => mix(a.id) - mix(b.id));
}

// Ordre mélangé mais stable : légères et profondes s'alternent au fil du tri.
function mix(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Questions écartées par vous deux. */
export const rejectedByBoth = (players: string[]) =>
  questions().filter((q) => isCandidate(q) && players.every((p) => skipped(q.id, p)));

export function keep(q: CustomQuestion) {
  const ton = tonOf(q) || 'Légère';
  api.update('custom_questions', q.id, { theme: KEPT_THEMES[ton], author: api.config.me() || undefined });
}

export function skip(q: CustomQuestion, name: string) {
  api.upsert('settings', { id: skipKey(q.id, name), value: JSON.stringify('skip'), updated_by: name });
}

/** Annule un choix : la question revient à trier. */
export function undo(q: CustomQuestion, name: string, wasKept: boolean) {
  if (wasKept) api.update('custom_questions', q.id, { theme: `${TRI_PREFIX}${tonOf(q) || 'Légère'}` });
  else api.remove('settings', skipKey(q.id, name));
}

/** Retire une question gardée (elle ne ressortira plus). */
export function forget(q: CustomQuestion) {
  api.remove('custom_questions', q.id);
}

/**
 * Ajoute des questions à trier à partir d'un texte collé :
 *   ## Légère
 *   une question par ligne
 *   ## Profonde
 *   …
 * Sans titre, les questions sont classées « Légère ». Les doublons sont ignorés.
 */
export function importCandidates(raw: string): number {
  const known = new Set(questions().map((q) => normalize(q.question)));
  let ton: Ton = 'Légère';
  let added = 0;
  const base = Date.now();
  for (const rawLine of raw.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith('#')) {
      const title = line.replace(/^#+\s*/, '').toLowerCase();
      ton = title.startsWith('prof') ? 'Profonde' : 'Légère';
      continue;
    }
    // Espace insécable avant « ? ! : ; » : le signe ne se retrouve jamais seul en début de ligne.
    const question = line.replace(/^[-•*\d.)\s]+/, '').trim().replace(/ ([?!:;»])/g, '\u00a0$1');
    if (!question || known.has(normalize(question))) continue;
    known.add(normalize(question));
    // Horodatage décalé d'une milliseconde par question : l'ordre du texte est gardé.
    api.insert('custom_questions', { theme: `${TRI_PREFIX}${ton}`, question, created_at: new Date(base + added).toISOString() });
    added++;
  }
  return added;
}

const normalize = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

// ─── Défis de la semaine à trier ─────────────────────────────
// Même principe : un défi à trier a le statut « tri » ; gardé, il perd ce
// statut et rejoint le défi de la semaine. Écarté : ligne « tri:<id>:<prénom> ».
const defis = () => api.list<CustomDefi>('custom_defis');

export const keptDefis = () => defis().filter((d) => d.status !== 'tri');

export function defisToSort(name: string): CustomDefi[] {
  return defis()
    .filter((d) => d.status === 'tri' && !skipped(d.id, name))
    .sort((a, b) => mix(a.id) - mix(b.id));
}

export function keepDefi(d: CustomDefi) {
  api.update('custom_defis', d.id, { status: null as unknown as string, author: api.config.me() || undefined });
}

export function skipDefi(d: CustomDefi, name: string) {
  api.upsert('settings', { id: skipKey(d.id, name), value: JSON.stringify('skip'), updated_by: name });
}

export function undoDefi(d: CustomDefi, name: string, wasKept: boolean) {
  if (wasKept) api.update('custom_defis', d.id, { status: 'tri' });
  else api.remove('settings', skipKey(d.id, name));
}

export function forgetDefi(d: CustomDefi) {
  api.remove('custom_defis', d.id);
}

/** Ajoute des défis à trier : un par ligne (les titres « ## … » sont ignorés). */
export function importDefis(raw: string): number {
  const known = new Set(defis().map((d) => normalize(d.text)));
  let added = 0;
  const base = Date.now();
  for (const rawLine of raw.split('\n')) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const text = line.replace(/^[-•*\d.)\s]+/, '').trim().replace(/ ([?!:;»])/g, '\u00a0$1');
    if (!text || known.has(normalize(text))) continue;
    known.add(normalize(text));
    api.insert('custom_defis', { text, status: 'tri', created_at: new Date(base + added).toISOString() });
    added++;
  }
  return added;
}
