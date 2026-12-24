// La banque de questions et le tri « Sélectionne tes questions ».
//
// Rangement (aucune question perso dans le code, qui est public) :
// - une question à trier = une ligne de custom_questions, thème « __tri:Légère » ou « __tri:Profonde » ;
// - gardée par l'un de vous = son thème devient « Légères » ou « Profondes » :
//   elle rejoint alors la question du jour et le jeu « À propos de toi » ;
// - écartée = une ligne « tri:<id>:<prénom> » dans settings.
// C'est une liste commune : ce que l'un garde ou écarte vaut pour vous deux,
// et la question ne s'affiche plus chez l'autre. Pour éviter de tomber sur la
// même carte en même temps, chacun parcourt la liste dans un sens différent.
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
/** Écartée par l'un de vous (peu importe qui) : elle sort du tri pour les deux. */
const skippedByAnyone = (id: string) => api.list<{ id: string }>('settings').some((r) => r.id.startsWith(`tri:${id}:`));

/** Ordre de la liste : le 2e prénom la parcourt à l'envers. */
export function ordered<T extends { id: string }>(items: T[], name: string): T[] {
  const sorted = items.sort((a, b) => mix(a.id) - mix(b.id));
  const players = api.list<{ id: string; value?: string }>('settings').find((r) => r.id === 'players')?.value;
  let second = false;
  try {
    second = Array.isArray(JSON.parse(players || 'null')) && JSON.parse(players!)[1] === name;
  } catch {
    /* ignore */
  }
  return second ? sorted.reverse() : sorted;
}

/** Questions gardées (au moins l'un de vous a dit oui). */
export const keptQuestions = () => questions().filter(isKept);

/** Questions qui restent à trier (les mêmes pour vous deux). */
export function toSort(name: string): CustomQuestion[] {
  return ordered(questions().filter((q) => isCandidate(q) && !skippedByAnyone(q.id)), name);
}

// Ordre mélangé mais stable : légères et profondes s'alternent au fil du tri.
export function mix(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Questions écartées (par l'un ou l'autre). */
export const rejected = () => questions().filter((q) => isCandidate(q) && skippedByAnyone(q.id));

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

export const normalize = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

// ─── Défis de la semaine à trier ─────────────────────────────
// Même principe : un défi à trier a le statut « tri » ; gardé, il perd ce
// statut et rejoint le défi de la semaine. Écarté : ligne « tri:<id>:<prénom> ».
const defis = () => api.list<CustomDefi>('custom_defis');

export const keptDefis = () => defis().filter((d) => d.status !== 'tri');

export function defisToSort(name: string): CustomDefi[] {
  return ordered(defis().filter((d) => d.status === 'tri' && !skippedByAnyone(d.id)), name);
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

/** Défis écartés (par l'un ou l'autre). */
export const rejectedDefis = () => defis().filter((d) => d.status === 'tri' && skippedByAnyone(d.id));

/**
 * Bilan du tri à coller dans la conversation avec Claude, pour écrire la série suivante.
 * Le ton (Légère / Profonde) y figure : il ne s'affiche nulle part dans l'appli.
 */
export function exportForClaude(): string {
  const byTon = (list: CustomQuestion[]) =>
    TONS.map((t) => {
      const items = list.filter((q) => (tonOf(q) || 'Légère') === t);
      return items.length ? `### ${t} (${items.length})\n${items.map((q) => `- ${q.question}`).join('\n')}` : '';
    }).filter(Boolean).join('\n\n');
  const kept = keptQuestions();
  const out = rejected();
  const waiting = questions().filter((q) => isCandidate(q) && !skippedByAnyone(q.id));
  const dKept = keptDefis();
  const dOut = rejectedDefis();
  return [
    `# Bilan du tri Bulle (${new Date().toLocaleDateString('fr-FR')})`,
    `## Questions gardées (${kept.length})`,
    byTon(kept) || '(aucune)',
    `## Questions écartées (${out.length})`,
    byTon(out) || '(aucune)',
    `## Questions encore à trier : ${waiting.length}`,
    `## Défis gardés (${dKept.length})`,
    dKept.map((d) => `- ${d.text}`).join('\n') || '(aucun)',
    `## Défis écartés (${dOut.length})`,
    dOut.map((d) => `- ${d.text}`).join('\n') || '(aucun)',
  ].join('\n\n');
}
