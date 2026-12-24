// Vos dates clés (anniversaires de couple). Rangées dans settings
// (« dates_cles »), jamais dans le code. La date « Ensemble depuis »
// du Sofa en fait toujours partie.
import * as api from './api';
import { getSharedSetting } from './settings';
import { getTogetherSince } from './togetherSince';
import { todayKey } from './time';

export interface KeyDate {
  date: string; // AAAA-MM-JJ
  label: string; // ex. « Notre mariage »
}

export function keyDates(): KeyDate[] {
  const list = (getSharedSetting<KeyDate[]>('dates_cles', []) || []).filter((d) => d && /^\d{4}-\d{2}-\d{2}$/.test(d.date) && d.label);
  const since = getTogetherSince() || getSharedSetting<string | null>('together_since', null);
  if (since && /^\d{4}-\d{2}-\d{2}/.test(since) && !list.some((d) => d.date === since.slice(0, 10))) {
    list.unshift({ date: since.slice(0, 10), label: 'Ensemble' });
  }
  return list;
}

export function saveKeyDates(list: KeyDate[]) {
  const since = (getTogetherSince() || '').slice(0, 10);
  const own = list.filter((d) => !(d.label === 'Ensemble' && d.date === since));
  api.upsert('settings', { id: 'dates_cles', value: JSON.stringify(own), updated_by: api.config.me() || undefined });
}

/** Phrase pour une date clé qui revient un jour donné, ex. « 3 ans ensemble ». */
export function anniversaryText(d: KeyDate, year: number): string {
  const n = year - Number(d.date.slice(0, 4));
  if (d.label === 'Ensemble') return `${n} an${n > 1 ? 's' : ''} ensemble`;
  return n > 0 ? `${d.label}, il y a ${n} an${n > 1 ? 's' : ''}` : d.label;
}

/** Date clé de demain (rappel la veille) ou d'aujourd'hui. */
export function upcomingKeyDate(): { when: 'demain' | "aujourd'hui"; date: KeyDate; text: string } | null {
  const today = todayKey();
  const tomorrow = todayKey(new Date(Date.now() + 86400000));
  for (const [when, day] of [['demain', tomorrow], ["aujourd'hui", today]] as const) {
    const d = keyDates().find((k) => k.date.slice(5) === day.slice(5) && k.date < day);
    if (d) return { when, date: d, text: anniversaryText(d, Number(day.slice(0, 4))) };
  }
  return null;
}

const countdownText = (d: KeyDate, year: number) => {
  const n = year - Number(d.date.slice(0, 4));
  const years = `${n} an${n > 1 ? 's' : ''}`;
  return d.label === 'Ensemble' ? `${years} ensemble` : n > 0 ? `${d.label} : ${years}` : d.label;
};

/** Prochaine date clé dans les 60 jours (à partir d'après-demain : la veille et le jour même ont déjà leur carte). */
export function nextKeyDate(): { days: number; text: string } | null {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12).getTime();
  const found = keyDates()
    .map((d) => {
      const [, m, j] = d.date.split('-').map(Number);
      let next = new Date(now.getFullYear(), m - 1, j, 12);
      if (next.getTime() < today) next = new Date(now.getFullYear() + 1, m - 1, j, 12);
      return { days: Math.round((next.getTime() - today) / 86400000), text: countdownText(d, next.getFullYear()), future: d.date > todayKey(next) };
    })
    .filter((d) => d.days >= 2 && d.days <= 60 && !d.future)
    .sort((a, b) => a.days - b.days)[0];
  return found ? { days: found.days, text: found.text } : null;
}
