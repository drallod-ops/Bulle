// La question du jour et le défi de la semaine.
// Tout est rangé dans l'onglet « settings » du Sheets, une ligne par réponse :
// pas besoin de modifier l'Apps Script.
import * as api from './api';
import { todayKey, weekKey, previousWeekKey, stablePick } from './time';
import { QUI_CONNAIT_THEMES, ET_SI_QUESTIONS, DEFIS } from './adeuxContent';
import { playersOrDefault } from './settings';
import { keptQuestions, tonOf, keptDefis } from './questionBank';
import { pickRandom } from './random';

type SettingRow = { id: string; value?: string };

const rows = () => api.list<SettingRow>('settings');
const read = (id: string): unknown => {
  const r = rows().find((x) => x.id === id);
  if (!r?.value) return undefined;
  try {
    return JSON.parse(r.value);
  } catch {
    return undefined;
  }
};
const write = (id: string, value: unknown) =>
  api.upsert('settings', { id, value: JSON.stringify(value), updated_by: api.config.me() || undefined });

// ─── Question du jour ─────────────────────────────────────────
// Tirée au hasard. On peut en changer autant qu'on veut tant que personne
// n'a répondu ; dès la première réponse, elle est figée (ligne « qdj:<jour> »)
// et l'autre est invité à répondre à son tour.
const MIN_KEPT = 20; // en dessous, on complète avec les questions intégrées

export function dailyQuestionPool(custom: string[] = []): string[] {
  // Une fois assez de questions gardées, les questions intégrées laissent la place aux vôtres.
  const kept = keptQuestions().map((q) => q.question);
  const builtin = kept.length >= MIN_KEPT ? [] : [...Object.values(QUI_CONNAIT_THEMES).flat(), ...ET_SI_QUESTIONS];
  return [...new Set([...builtin, ...custom, ...kept])];
}

export function questionOfDay(day = todayKey(), custom: string[] = []): string {
  const chosen = read(`qdj:${day}`);
  if (typeof chosen === 'string' && chosen) return chosen;
  return stablePick(dailyQuestionPool(custom), `qdj-${day}`) || 'Quel a été le meilleur moment de ta journée ?';
}

/** Ton de la question (« Légère » ou « Profonde ») quand elle vient de votre banque triée. */
export function questionTon(text: string): string | null {
  const q = keptQuestions().find((k) => k.question === text);
  return q ? tonOf(q) : null;
}

export function dailyAnswers(day = todayKey()): Record<string, string> {
  const out: Record<string, string> = {};
  for (const name of playersOrDefault()) {
    const v = read(`qdj:${day}:${name}`);
    if (typeof v === 'string' && v.trim()) out[name] = v;
  }
  return out;
}

/** Vrai tant que personne n'a répondu : la question peut encore changer. */
export const canChangeQuestion = (day = todayKey()) => Object.keys(dailyAnswers(day)).length === 0;

/** Tire une autre question (seulement si personne n'a encore répondu). */
export function changeQuestion(custom: string[] = []): boolean {
  const day = todayKey();
  if (!canChangeQuestion(day)) return false;
  const current = questionOfDay(day, custom);
  const next = pickRandom(dailyQuestionPool(custom).filter((q) => q !== current));
  if (!next) return false;
  write(`qdj:${day}`, next);
  return true;
}

/** Répond pour un jour donné (aujourd'hui par défaut) ; fige la question de ce jour. */
export function answerDay(text: string, day = todayKey(), custom: string[] = []) {
  if (read(`qdj:${day}`) === undefined) write(`qdj:${day}`, questionOfDay(day, custom));
  write(`qdj:${day}:${api.config.me()}`, text.trim());
}

export function answerToday(text: string, custom: string[] = []) {
  answerDay(text, todayKey(), custom);
}

/** Jours récents où l'autre a répondu et pas encore moi (7 derniers jours, hors aujourd'hui). */
export function waitingForMe(): string[] {
  const me = api.config.me();
  const today = todayKey();
  const out: string[] = [];
  for (let i = 1; i <= 7; i++) {
    const day = todayKey(new Date(Date.now() - i * 86400000));
    const a = dailyAnswers(day);
    if (!a[me] && Object.keys(a).length > 0 && day !== today) out.push(day);
  }
  return out;
}

/** Jours passés où vous avez répondu tous les deux, du plus récent au plus ancien. */
export function dailyHistory(): { day: string; answers: Record<string, string> }[] {
  const days = new Set(rows().filter((r) => r.id.startsWith('qdj:')).map((r) => r.id.split(':')[1]));
  return [...days]
    .filter((d) => d !== todayKey())
    .sort((a, b) => b.localeCompare(a))
    .map((day) => ({ day, answers: dailyAnswers(day) }))
    .filter((d) => Object.keys(d.answers).length === 2);
}

// ─── Défi de la semaine ───────────────────────────────────────
const MIN_KEPT_DEFIS = 10; // en dessous, on complète avec les défis intégrés

/** Défis possibles : les vôtres, plus ceux intégrés tant que vous en avez gardé moins de 10. */
export function defiPool(custom: string[] = []): string[] {
  const kept = keptDefis().map((d) => d.text);
  const builtin = kept.length >= MIN_KEPT_DEFIS ? [] : DEFIS;
  return [...new Set([...builtin, ...custom, ...kept])];
}

export function defiOfWeek(week = weekKey(), custom: string[] = []): string {
  const chosen = read(`defi:${week}`);
  if (typeof chosen === 'string' && chosen) return chosen;
  return stablePick(defiPool(custom), `defi-${week}`) || 'Prendre un moment rien que pour vous deux.';
}

export function changeDefi(text: string) {
  write(`defi:${weekKey()}`, text);
}

export function defiDone(week = weekKey()): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const name of playersOrDefault()) out[name] = read(`defi:${week}:${name}`) === true;
  return out;
}

export function setDefiDone(done: boolean) {
  write(`defi:${weekKey()}:${api.config.me()}`, done);
}

/** Nombre de semaines d'affilée où vous l'avez relevé tous les deux. */
export function defiStreak(): number {
  const bothDone = (w: string) => Object.values(defiDone(w)).every(Boolean);
  let week = weekKey();
  if (!bothDone(week)) week = previousWeekKey(week);
  let streak = 0;
  while (bothDone(week) && streak < 520) {
    streak++;
    week = previousWeekKey(week);
  }
  return streak;
}
