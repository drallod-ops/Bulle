// La bulle du jour : météo du cœur, petits mots, pensées, envies partagées,
// et tout ce qu'il s'est passé un jour donné (« Nos jours »).
//
// Rangement dans `settings` (marche aussi sur la version de test) :
//   meteo:<jour>:<prénom>    = { c: ciel, t?: un mot, at }
//   mot:<id>                 = { from, text, at, open }   (open : à partir de quand l'autre peut l'ouvrir)
//   motlu:<id>               = { at, r?: réaction }
//   pense:<prénom>           = { at }                     (dernier « Je pense à toi »)
//   coeur:<envie>:<prénom>   = true | false
import { useEffect, useState } from 'react';
import * as api from './api';
import { playersOrDefault } from './settings';
import { todayKey, stablePick, formatDate } from './time';
import { memoryPhotos } from './album';
import type { Souvenir } from './api';
import type { BucketItem, Memory, PrayerTopic } from '../types';

/** Re-rend le composant à chaque changement (ici ou chez l'autre), et une fois par minute (mots programmés, changement de jour). */
export function useBulleData(): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const bump = () => setTick((t) => t + 1);
    const offs = [api.onRefresh(bump), api.onLocalWrite(bump)];
    const id = setInterval(() => document.visibilityState === 'visible' && bump(), 60000);
    return () => { offs.forEach((off) => off()); clearInterval(id); };
  }, []);
  return tick;
}

export function duo(): { me: string; other: string } {
  const me = api.config.me();
  const p = playersOrDefault();
  return { me, other: p.find((x) => x !== me) || p[1] };
}

/** Range une valeur dans les données partagées (table `settings`). */
export const save = (id: string, value: unknown) =>
  api.upsert('settings', { id, value: JSON.stringify(value), updated_by: api.config.me() || undefined });
export const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

// Propre à ce téléphone.
export const readLocal = (key: string): string | null => {
  try { return localStorage.getItem(key); } catch { return null; }
};
export const writeLocal = (key: string, value: string) => {
  try { localStorage.setItem(key, value); } catch { /* ignore */ }
};

// ─── Météo du cœur ────────────────────────────────────────────
export type Ciel = 'soleil' | 'eclaircie' | 'nuages' | 'pluie' | 'orage';
export const CIELS: { id: Ciel; label: string; color: string }[] = [
  { id: 'soleil', label: 'Grand soleil', color: '#E3A53C' },
  { id: 'eclaircie', label: 'Éclaircies', color: '#DDB67C' },
  { id: 'nuages', label: 'Nuageux', color: '#B0B6AB' },
  { id: 'pluie', label: 'Pluie', color: '#84ABBD' },
  { id: 'orage', label: 'Orage', color: '#A697BD' },
];
export const cielOf = (id?: Ciel) => CIELS.find((c) => c.id === id);
export interface Meteo { c: Ciel; t?: string; at: string }

export const meteoOf = (day: string, name: string) => api.setting<Meteo>(`meteo:${day}:${name}`);
export const setMeteo = (c: Ciel, t?: string) =>
  save(`meteo:${todayKey()}:${api.config.me()}`, { c, ...(t?.trim() ? { t: t.trim() } : {}), at: new Date().toISOString() });
/** Un ciel où un petit mot ferait du bien. */
export const isGrey = (m?: Meteo) => m?.c === 'pluie' || m?.c === 'orage';

// ─── Petits mots ──────────────────────────────────────────────
export interface Mot { id: string; from: string; text: string; at: string; open: string; readAt?: string; reaction?: Reaction }
export type Reaction = 'coeur' | 'rire' | 'merci';
export type MotWhen = 'maintenant' | 'soir' | 'matin';

/** Tous les mots, du plus récent au plus ancien. Ceux que l'autre a programmés restent secrets jusqu'à l'heure dite. */
export function allMots(): Mot[] {
  const me = api.config.me();
  const now = new Date().toISOString();
  return api.list<{ id: string }>('settings')
    .filter((r) => r.id.startsWith('mot:'))
    .flatMap((r): Mot[] => {
      const v = api.setting<Omit<Mot, 'id'>>(r.id);
      if (!v?.text || !v.from) return [];
      const id = r.id.slice(4);
      const lu = api.setting<{ at: string; r?: Reaction }>(`motlu:${id}`);
      return [{ id, from: v.from, text: v.text, at: v.at, open: v.open || v.at, readAt: lu?.at, reaction: lu?.r }];
    })
    .filter((m) => m.from === me || m.open <= now)
    .sort((a, b) => b.open.localeCompare(a.open));
}
/** Les mots reçus pas encore ouverts, le plus ancien d'abord. */
export const unreadMots = () => allMots().filter((m) => m.from !== api.config.me() && !m.readAt).reverse();

export function whenToOpen(when: MotWhen): Date {
  const d = new Date();
  if (when === 'soir') d.setHours(20, 0, 0, 0);
  if (when === 'matin') {
    if (d.getHours() >= 5) d.setDate(d.getDate() + 1);
    d.setHours(7, 0, 0, 0);
  }
  return d;
}
export function sendMot(text: string, when: MotWhen = 'maintenant') {
  const at = new Date().toISOString();
  save(`mot:${newId()}`, { from: api.config.me(), text: text.trim(), at, open: when === 'maintenant' ? at : whenToOpen(when).toISOString() });
}
export const readMot = (m: Mot, reaction?: Reaction) =>
  save(`motlu:${m.id}`, { at: m.readAt || new Date().toISOString(), ...(reaction ? { r: reaction } : {}) });
export const removeMot = (m: Mot) => api.remove('settings', `mot:${m.id}`);

// ─── « Je pense à toi » ───────────────────────────────────────
const PENSE_GAP = 10 * 60 * 1000;
export const lastPensee = (name: string) => api.setting<{ at: string }>(`pense:${name}`)?.at;
export const canPense = () => Date.now() - Date.parse(lastPensee(api.config.me()) || '1970-01-01') > PENSE_GAP;
export const sendPensee = () => save(`pense:${api.config.me()}`, { at: new Date().toISOString() });

// ─── Envies partagées ─────────────────────────────────────────
/** Celui qui ajoute une envie en a envie, par défaut. undefined : pas encore dit. */
export function wants(item: BucketItem, name: string): boolean | undefined {
  return api.setting<boolean>(`coeur:${item.id}:${name}`) ?? (item.author === name ? true : undefined);
}
export const setWants = (item: BucketItem, yes: boolean) => save(`coeur:${item.id}:${api.config.me()}`, yes);
export const isShared = (item: BucketItem) => playersOrDefault().every((p) => wants(item, p) === true);
/** L'envie du jour sur laquelle donner mon avis. */
export function envieToRate(items: BucketItem[]): BucketItem | null {
  const me = api.config.me();
  return stablePick(items.filter((i) => !i.completed && wants(i, me) === undefined), `avis-${todayKey()}`);
}

// ─── Souvenir du jour ─────────────────────────────────────────
export interface DaySouvenir { m: Memory | null; label: string; sameDay: boolean; photos?: Souvenir[]; photoDay?: string }

/** Un moment (ou des photos de l'album) du même jour, les années passées ; sinon un moment d'il y a plus d'un mois. */
export function souvenirOfDay(memories: Memory[], album: Souvenir[] | null, day = todayKey()): DaySouvenir | null {
  const md = day.slice(5);
  const year = day.slice(0, 4);
  const ago = (y: string) => {
    const n = Number(year) - Number(y);
    return `Il y a ${n} an${n > 1 ? 's' : ''}, jour pour jour`;
  };
  const m = stablePick(memories.filter((x) => x.date?.slice(5, 10) === md && x.date.slice(0, 4) < year), `souv-${day}`);
  if (m) return { m, label: ago(m.date.slice(0, 4)), sameDay: true };
  const shots = (album || []).filter((p) => (p.date || '').slice(5, 10) === md && p.date.slice(0, 4) < year);
  if (shots.length) {
    const y = shots.map((p) => p.date.slice(0, 4)).sort().reverse()[0];
    return { m: null, photos: shots.filter((p) => p.date.startsWith(y)), photoDay: `${y}-${md}`, label: ago(y), sameDay: true };
  }
  const old = stablePick(memories.filter((x) => x.date && Date.now() - new Date(x.date).getTime() > 30 * 86400000), `souv-${day}`);
  return old ? { m: old, label: `Le ${formatDate(old.date)}`, sameDay: false } : null;
}

// ─── Nos jours ────────────────────────────────────────────────
export interface Jour {
  day: string;
  meteo: Record<string, Meteo>;
  answers: Record<string, string>;
  memories: Memory[];
  envies: BucketItem[];
  prieres: PrayerTopic[];
  mots: Mot[];
  /** Photo pour la vignette : celle d'un instant, sinon une de l'album ce jour-là. */
  photo?: string;
}
export interface JourData { memories: Memory[]; envies: BucketItem[]; prieres: PrayerTopic[]; album: Souvenir[] | null }

const localDay = (iso?: string | null) => {
  const d = iso ? new Date(iso) : null;
  return d && !isNaN(d.getTime()) ? todayKey(d) : '';
};

/** Tout ce qu'il s'est passé, jour par jour, pour une période (« 2026 », « 2026-12 » ou un jour). */
export function buildJours(prefix: string, data: JourData): Map<string, Jour> {
  const out = new Map<string, Jour>();
  const at = (day: string): Jour | null => {
    if (!day || !day.startsWith(prefix)) return null;
    if (!out.has(day)) out.set(day, { day, meteo: {}, answers: {}, memories: [], envies: [], prieres: [], mots: [] });
    return out.get(day)!;
  };
  const players = playersOrDefault();
  for (const r of api.list<{ id: string }>('settings')) {
    const m = /^(qdj|meteo):(\d{4}-\d{2}-\d{2}):(.+)$/.exec(r.id);
    if (!m || !m[2].startsWith(prefix) || !players.includes(m[3])) continue;
    if (m[1] === 'qdj') {
      const a = api.setting<string>(r.id);
      if (typeof a === 'string' && a.trim()) at(m[2])!.answers[m[3]] = a;
    } else {
      const w = api.setting<Meteo>(r.id);
      if (w && cielOf(w.c)) at(m[2])!.meteo[m[3]] = w;
    }
  }
  data.memories.forEach((m) => at((m.date || '').slice(0, 10))?.memories.push(m));
  data.envies.forEach((e) => e.completed && at(localDay(e.completed_at))?.envies.push(e));
  data.prieres.forEach((p) => p.answered_at && at(localDay(p.answered_at))?.prieres.push(p));
  allMots().forEach((m) => (m.readAt || m.from === api.config.me()) && at(localDay(m.open))?.mots.push(m));
  out.forEach((j) => { j.photo = j.memories.map((m) => memoryPhotos(m)[0]).find(Boolean); });
  (data.album || []).forEach((p) => {
    const j = at((p.date || '').slice(0, 10));
    if (j && !j.photo) j.photo = `./souvenirs/${p.id}`;
  });
  return out;
}

/** La bulle est complète quand vous avez posé tous les deux votre météo et votre réponse. De 0 à 1. */
export function fillOf(j?: Jour): number {
  return j ? (Object.keys(j.meteo).length + Object.keys(j.answers).length) / 4 : 0;
}
/** Vignette légère pour une photo de l'album. */
export const thumb = (url: string) => (url.startsWith('./souvenirs/') ? `${url}?size=thumbnail` : url);
export const dayLabel = (day: string, withYear = false) => {
  const s = new Date(`${day}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', ...(withYear ? { year: 'numeric' } : {}) });
  return s.charAt(0).toUpperCase() + s.slice(1);
};
