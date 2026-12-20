// L'album Immich « TS », partagé par toute l'app (jeux, Histoire, Sofa).
// La liste vient du serveur maison ; sur la version de test (Google),
// elle n'existe pas : tout ce qui en dépend se masque simplement.
import { useEffect, useMemo, useState } from 'react';
import { fetchSouvenirs, type Souvenir } from './api';
import type { Memory } from '../types';

let cache: Souvenir[] | null = null;
let failed = false;
let pending: Promise<Souvenir[]> | null = null;
let loadedAt = 0;

/** Charge l'album (en mémoire 10 minutes). Rejette si l'album est indisponible. */
export function loadAlbum(force = false): Promise<Souvenir[]> {
  if (!force && cache && Date.now() - loadedAt < 10 * 60 * 1000) return Promise.resolve(cache);
  if (pending) return pending;
  pending = fetchSouvenirs()
    .then((list) => {
      cache = list;
      failed = false;
      loadedAt = Date.now();
      return list;
    })
    .catch((e) => {
      failed = true;
      throw e;
    })
    .finally(() => {
      pending = null;
    });
  return pending;
}

/** null = en cours de chargement, 'indisponible' = pas d'album ici. */
export function useAlbum(): Souvenir[] | null | 'indisponible' {
  const [state, setState] = useState<Souvenir[] | null | 'indisponible'>(cache ?? (failed ? 'indisponible' : null));
  useEffect(() => {
    let alive = true;
    loadAlbum()
      .then((list) => alive && setState(list))
      .catch(() => alive && setState('indisponible'));
    return () => {
      alive = false;
    };
  }, []);
  return state;
}

/** Adresse d'une photo de l'album, servie par le serveur maison. */
export const albumPhotoUrl = (id: string) => `./souvenirs/${id}`;

/** Jour de prise de vue (AAAA-MM-JJ, heure locale de la photo). */
export const shotDay = (s: Souvenir) => (s.date || '').slice(0, 10);

/** Photos de l'album groupées par jour de prise de vue. */
export function photosByDay(list: Souvenir[]): Map<string, Souvenir[]> {
  const map = new Map<string, Souvenir[]>();
  for (const s of list) {
    const d = shotDay(s);
    if (!d) continue;
    if (!map.has(d)) map.set(d, []);
    map.get(d)!.push(s);
  }
  return map;
}

/** Toutes les photos d'un moment : celles d'Immich d'abord, puis la photo envoyée. */
export function memoryPhotos(m: Memory): string[] {
  const ids = Array.isArray(m.immich_ids) ? m.immich_ids : [];
  return [...ids.map(albumPhotoUrl), ...(m.photo_url ? [m.photo_url] : [])];
}

/** Un récit = un moment avec un titre, des photos de l'album ou plusieurs versions. */
export const isRecit = (m: Memory) => !!(m.title || (m.immich_ids && m.immich_ids.length) || (m.voices && m.voices.length));

/**
 * Lieu d'un moment : celui qui a été saisi, sinon le lieu le plus fréquent
 * parmi ses photos de l'album (utile pour les récits importés, sans lieu saisi).
 */
export function useMemoryPlace(): (m: Memory) => string | undefined {
  const album = useAlbum();
  return useMemo(() => {
  const cities = new Map<string, string>();
  if (Array.isArray(album)) for (const p of album) if (p.city) cities.set(p.id, p.city);
  return (m: Memory) => {
    if (m.location?.trim()) return m.location.trim();
    const count = new Map<string, number>();
    for (const id of Array.isArray(m.immich_ids) ? m.immich_ids : []) {
      const c = cities.get(id);
      if (c) count.set(c, (count.get(c) || 0) + 1);
    }
    return [...count].sort((a, b) => b[1] - a[1])[0]?.[0];
  };
  }, [album]);
}

/** Journées de l'album à raconter : au moins 6 photos (date de prise de vue), pas encore racontées. */
export const MIN_PHOTOS_TO_TELL = 6;
export function daysToTell(album: Souvenir[], memories: Memory[], today: string): { day: string; photos: Souvenir[] }[] {
  const told = new Set(memories.filter((m) => m.immich_ids && m.immich_ids.length).map((m) => (m.date || '').slice(0, 10)));
  return [...photosByDay(album).entries()]
    .filter(([d, photos]) => photos.length >= MIN_PHOTOS_TO_TELL && !told.has(d) && d <= today)
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([day, photos]) => ({ day, photos }));
}
