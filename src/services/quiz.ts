// « Cozy » (identifiant : tu-preferes) : des thèmes de quelques questions à quatre réponses.
// Chacun joue quand il veut : d'abord ses réponses, puis celles qu'il devine chez l'autre.
//
// Rangement dans `settings` (marche aussi sur la version de test) :
//   tp:<thème>:<prénom>  = { mine: [réponses], guess: [réponses], at }
//   perso_quiz           = thèmes du couple, en texte (jamais dans le code, qui est public)
import { useEffect, useState } from 'react';
import raw from '../../content/tupreferes.txt?raw';
import * as api from './api';
import { getSharedSetting, playersOrDefault } from './settings';

export interface QuizQuestion { self: string; other: string; options: string[] }
export interface QuizTheme { id: string; title: string; family: string; icon: string; questions: QuizQuestion[] }
export interface QuizEntry { mine: string[]; guess: string[]; at: string }

const slug = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** Espace insécable avant ? ! : pour ne jamais les laisser seuls à la ligne. */
const nbsp = (s: string) => s.replace(/ ([?!:»])/g, '\u00a0$1').replace(/« /g, '«\u00a0');

/** « # Famille », « ## Thème | icône », puis « pour soi | pour l'autre ({X}) | 4 réponses ». */
export function parseQuiz(text: string): QuizTheme[] {
  const out: QuizTheme[] = [];
  let family = 'Divers';
  let current: QuizTheme | null = null;
  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim();
    if (line.startsWith('##')) {
      const [title, icon = 'sparkles'] = line.replace(/^##\s*/, '').split('|').map((x) => x.trim());
      current = { id: slug(title), title, family, icon, questions: [] };
      out.push(current);
    } else if (line.startsWith('#')) {
      family = line.replace(/^#\s*/, '');
      current = null;
    } else if (line && current) {
      const parts = line.split('|').map((x) => nbsp(x.trim()));
      if (parts.length === 6 && parts.every(Boolean)) current.questions.push({ self: parts[0], other: parts[1], options: parts.slice(2) });
    }
  }
  return out.filter((t) => t.id && t.questions.length);
}

const BUILT_IN = parseQuiz(raw);
const persoText = () => getSharedSetting<string>('perso_quiz', '');

export function quizThemes(): QuizTheme[] {
  const perso = parseQuiz(persoText() || '');
  return [...perso, ...BUILT_IN.filter((t) => !perso.some((p) => p.id === t.id))];
}

/** Ajoute des thèmes perso (un thème du même nom est remplacé). Renvoie le nombre de thèmes lus. */
export function importQuiz(text: string): number {
  const added = parseQuiz(text);
  if (!added.length) return 0;
  const kept = parseQuiz(persoText() || '').filter((t) => !added.some((a) => a.id === t.id));
  const value = [...kept, ...added]
    .map((t) => [`# ${t.family}`, `## ${t.title} | ${t.icon}`, ...t.questions.map((q) => [q.self, q.other, ...q.options].join(' | '))].join('\n'))
    .join('\n');
  api.upsert('settings', { id: 'perso_quiz', value: JSON.stringify(value), updated_by: api.config.me() || undefined });
  return added.length;
}

// ─── Réponses ─────────────────────────────────────────────────
export const otherPlayer = () => {
  const p = playersOrDefault();
  return p.find((x) => x !== api.config.me()) || p[1];
};
export function quizEntry(theme: string, name: string): QuizEntry | null {
  const e = getSharedSetting<QuizEntry | null>(`tp:${theme}:${name}`, null);
  return e && Array.isArray(e.mine) && Array.isArray(e.guess) ? e : null;
}
export function saveEntry(theme: string, mine: string[], guess: string[]) {
  const me = api.config.me();
  api.upsert('settings', { id: `tp:${theme}:${me}`, value: JSON.stringify({ mine, guess, at: new Date().toISOString() }), updated_by: me || undefined });
}
export const goodGuesses = (guesser: QuizEntry, answerer: QuizEntry) => guesser.guess.filter((g, i) => g === answerer.mine[i]).length;

// Propre à ce téléphone : partie commencée, résultats déjà vus.
const readLocal = <T,>(key: string, fallback: T): T => {
  try { return JSON.parse(localStorage.getItem(key) || '') as T; } catch { return fallback; }
};
const writeLocal = (key: string, v: unknown) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* ignore */ } };
export type QuizDraft = { mine: string[]; guess: string[] };
export const getDraft = (theme: string) => readLocal<Record<string, QuizDraft>>('bulle_tp_drafts', {})[theme] || null;
export function setDraft(theme: string, d: QuizDraft | null) {
  const all = readLocal<Record<string, QuizDraft>>('bulle_tp_drafts', {});
  if (d) all[theme] = d; else delete all[theme];
  writeLocal('bulle_tp_drafts', all);
}
export const isSeen = (theme: string) => readLocal<string[]>('bulle_tp_seen', []).includes(theme);
export const markSeen = (theme: string) => { if (!isSeen(theme)) writeLocal('bulle_tp_seen', [...readLocal<string[]>('bulle_tp_seen', []), theme]); };

/** Ce qui m'attend : l'autre a joué et pas moi, ou des résultats que je n'ai pas encore vus. */
export function quizPending(): { theme: QuizTheme; kind: 'play' | 'result' }[] {
  const me = api.config.me();
  const other = otherPlayer();
  return quizThemes().flatMap((theme): { theme: QuizTheme; kind: 'play' | 'result' }[] => {
    if (!quizEntry(theme.id, other)) return [];
    if (!quizEntry(theme.id, me)) return [{ theme, kind: 'play' }];
    return isSeen(theme.id) ? [] : [{ theme, kind: 'result' }];
  });
}

// ─── Présence (serveur maison) : « l'autre est dans ce thème » ─
const here = (theme?: string | null) =>
  api.call<string | null>('tpHere', { name: api.config.me(), ...(theme === undefined ? {} : { theme }) }).catch(() => null);
/** Thème où se trouve l'autre en ce moment, sans rien dire de moi. */
export const whereIsOther = () => here();

/** Signale le thème où je suis et suit celui où se trouve l'autre. */
export function useQuizPresence(theme: string | null): string | null {
  const [where, setWhere] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    const beat = () => { if (document.visibilityState === 'visible') here(theme).then((w) => alive && setWhere(w)); };
    beat();
    const id = setInterval(beat, 6000);
    return () => { alive = false; clearInterval(id); here(null); };
  }, [theme]);
  return where;
}
