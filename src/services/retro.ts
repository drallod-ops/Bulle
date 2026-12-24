// Les rétrospectives (« 2026, en bulles », « Décembre 2026, en bulles ») :
// tout est calculé à partir de ce qui existe déjà, rien n'est enregistré.
import { allMots, buildJours, cielOf, type Ciel, type JourData } from './bulle';
import { memoryPhotos } from './album';
import { questionOfDay } from './daily';
import { quizThemes, quizEntry, goodGuesses } from './quiz';
import { playersOrDefault } from './settings';
import { durationBetween, stablePick, todayKey } from './time';
import type { Memory } from '../types';

export interface Retro {
  prefix: string;
  label: string;
  photos: string[];
  albumCount: number;
  memories: Memory[];
  topMonth?: { label: string; count: number };
  places: { name: string; count: number }[];
  envies: string[];
  prieres: { title: string; carried: string }[];
  questions: { count: number; pick?: { question: string; answers: [string, string][] } };
  quiz?: { themes: number; percent: number };
  ciel?: { id: Ciel; days: number };
  mots: number;
  /** Nombre de chapitres qui ont quelque chose à raconter. */
  chapters: number;
}

export const periodLabel = (prefix: string) => {
  if (prefix.length === 4) return prefix;
  const s = new Date(`${prefix}-15T12:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  return s.charAt(0).toUpperCase() + s.slice(1);
};

export function buildRetro(prefix: string, data: JourData, placeOf: (m: Memory) => string | undefined): Retro {
  const jours = [...buildJours(prefix, data).values()].sort((a, b) => a.day.localeCompare(b.day));
  const memories = jours.flatMap((j) => j.memories);
  const album = (data.album || []).filter((p) => (p.date || '').startsWith(prefix));

  // Une photo par moment d'abord, puis l'album, réparties sur toute la période.
  const pool = [...new Set([...memories.map((m) => memoryPhotos(m)[0]).filter(Boolean), ...jours.map((j) => j.photo).filter(Boolean)])] as string[];
  const step = Math.max(1, pool.length / 9);
  const photos = Array.from({ length: Math.min(9, pool.length) }, (_, i) => pool[Math.floor(i * step)]);

  const tally = (keys: (string | undefined)[]) => {
    const c = new Map<string, number>();
    keys.forEach((k) => k && c.set(k, (c.get(k) || 0) + 1));
    return [...c].sort((a, b) => b[1] - a[1]);
  };
  const months = tally(memories.map((m) => m.date.slice(0, 7)));
  const places = tally(memories.map(placeOf)).slice(0, 5).map(([name, count]) => ({ name, count }));
  const ciels = tally(jours.flatMap((j) => Object.values(j.meteo).map((m) => m.c)));

  const both = jours.filter((j) => Object.keys(j.answers).length === 2);
  const pick = stablePick(both, `retro-${prefix}`);

  const [a, b] = playersOrDefault();
  const quiz = quizThemes().flatMap((t) => {
    const ea = quizEntry(t.id, a);
    const eb = quizEntry(t.id, b);
    if (!ea || !eb || !(ea.at > eb.at ? ea.at : eb.at)?.startsWith(prefix)) return [];
    return [{ good: goodGuesses(ea, eb) + goodGuesses(eb, ea), total: ea.guess.length + eb.guess.length }];
  });
  const quizTotal = quiz.reduce((n, q) => n + q.total, 0);

  const envies = jours.flatMap((j) => j.envies.map((e) => e.title));
  const prieres = jours.flatMap((j) => j.prieres.map((p) => ({ title: p.title, carried: durationBetween(p.created_at, p.answered_at) })));
  const mots = allMots().filter((m) => todayKey(new Date(m.open)).startsWith(prefix)).length;

  const retro: Retro = {
    prefix,
    label: periodLabel(prefix),
    photos,
    albumCount: album.length,
    memories,
    topMonth: prefix.length === 4 && months.length > 1 ? { label: new Date(`${months[0][0]}-15T12:00:00`).toLocaleDateString('fr-FR', { month: 'long' }), count: months[0][1] } : undefined,
    places,
    envies,
    prieres,
    questions: { count: both.length, pick: pick ? { question: questionOfDay(pick.day), answers: Object.entries(pick.answers) as [string, string][] } : undefined },
    quiz: quizTotal ? { themes: quiz.length, percent: Math.round((quiz.reduce((n, q) => n + q.good, 0) / quizTotal) * 100) } : undefined,
    ciel: ciels[0] && cielOf(ciels[0][0] as Ciel) ? { id: ciels[0][0] as Ciel, days: ciels[0][1] } : undefined,
    mots,
    chapters: 0,
  };
  retro.chapters = [memories.length, places.length > 1, envies.length, prieres.length, both.length, retro.quiz, retro.ciel, mots].filter(Boolean).length;
  return retro;
}

/**
 * Rétrospective à proposer sur l'accueil : l'année du 15 décembre au 31 janvier,
 * sinon le mois écoulé, les quatre premiers jours du mois suivant.
 */
export function retroToOffer(day = todayKey()): { prefix: string; key: string } | null {
  const [y, m, d] = day.split('-').map(Number);
  if (m === 12 && d >= 15) return { prefix: String(y), key: `${y}-avant` };
  if (m === 1) return { prefix: String(y - 1), key: `${y - 1}-bilan` };
  if (d <= 4) {
    const prefix = todayKey(new Date(y, m - 2, 15)).slice(0, 7);
    return { prefix, key: prefix };
  }
  return null;
}
