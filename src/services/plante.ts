import * as api from './api';
import { newId, save } from './bulle';
import { compressPhoto } from './photoService';
import { todayKey } from './time';
import { echeances, joursEntre, plusJours, report, rythme, type Tache } from '../../server/plante.js';

export type { Tache };
const lire = (id: string) => api.setting<any>(id);
export const NOM = 'Pétunia';
export const debutPlante = (): string | undefined => lire('plante:debut')?.d;
export const taches = () => echeances(lire);
export const dues = () => taches().filter((t) => t.le <= todayKey());
const facteur = (): number => lire('plante:f')?.f || 1;
export const rythmeDuJour = () => Math.round(rythme(todayKey(), facteur()));

export const TACHES: Record<Tache, { nom: string; fait: string; comment: string }> = {
  eau: { nom: 'Arroser', fait: 'arrosée', comment: "Enfonce un doigt dans la terre, sur 3 cm. Si c'est sec, verse doucement environ 1 litre d'eau à température ambiante, tout autour. Un quart d'heure après, vide l'eau restée dans le cache-pot." },
  soin: { nom: 'Dépoussiérer et tourner', fait: 'toilettée', comment: "Passe une éponge humide sur les palmes, dessus et dessous : elles respirent mieux. Puis tourne le pot d'un quart de tour, pour qu'elle pousse droit." },
  engrais: { nom: "Donner de l'engrais", fait: 'nourrie', comment: "Un engrais liquide pour plantes vertes, à demi-dose, dans l'eau d'arrosage. Toujours sur une terre déjà humide. Une fois par mois, d'avril à septembre seulement." },
  rempotage: { nom: 'Rempoter', fait: 'rempotée', comment: "Tous les deux ans environ, au printemps. Un pot percé, un peu plus large (3 à 4 cm de plus), avec du terreau pour palmiers ou plantes vertes. Ses racines sont fragiles : ne les démêle pas. Si elle n'est pas à l'étroit, touche « Plus tard »." },
  photo: { nom: 'La prendre en photo', fait: 'photographiée', comment: 'Une photo tous les six mois, toujours du même endroit : on la voit grandir.' },
};

/** « dans 5 jours », « demain », « en avril 2028 »… Jamais de retard affiché. */
export function dansCombien(le: string): string {
  const n = joursEntre(todayKey(), le);
  if (n <= 0) return 'Quand vous voulez';
  if (n === 1) return 'Demain';
  if (n < 60) return `Dans ${n} jours`;
  const d = new Date(`${le}T12:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  return `En ${d}`;
}

/** Premier réglage : quand a-t-elle été arrosée ? null : on ne sait pas, on vérifie aujourd'hui. */
export function commencer(ilYa: number | null) {
  const t = todayKey();
  save('plante:eau', ilYa === null ? { d: t, s: t } : { d: plusJours(t, -ilYa) });
  save('plante:debut', { d: t });
}

/** Fait ! Renvoie de quoi annuler. */
export function fait(k: Tache): () => void {
  const t = todayKey();
  const avant = lire(`plante:${k}`);
  const id = `plantelog:${newId()}`;
  const deja = avant?.d === t && journal().some((l) => l.k === k && l.d === t);
  save(`plante:${k}`, { d: t, by: api.config.me() });
  if (!deja) save(id, { k, d: t, by: api.config.me() });
  return () => {
    if (avant) save(`plante:${k}`, avant); else api.remove('settings', `plante:${k}`);
    if (!deja) api.remove('settings', id);
  };
}

const borne = (f: number) => Math.round(Math.min(1.8, Math.max(0.6, f)) * 100) / 100;
/** La terre est encore humide : on repasse plus tard, et les arrosages s'espacent un peu. */
export function encoreHumide() {
  const f = borne(facteur() * 1.1);
  save('plante:f', { f });
  save('plante:eau', { ...lire('plante:eau'), s: report(todayKey(), f) });
}
/** La terre est déjà sèche : c'est pour aujourd'hui, et les arrosages se rapprochent un peu. */
export function dejaSeche() {
  save('plante:f', { f: borne(facteur() * 0.9) });
  save('plante:eau', { ...lire('plante:eau'), s: todayKey() });
}
export const plusTard = (k: Tache) => save(`plante:${k}`, { ...lire(`plante:${k}`), s: plusJours(todayKey(), k === 'rempotage' ? 365 : 7) });

const lignes = <T,>(prefix: string) =>
  api.list<{ id: string }>('settings').filter((r) => r.id.startsWith(prefix)).flatMap((r) => {
    const v = api.setting<T>(r.id);
    return v ? [{ ...v, id: r.id }] : [];
  });
export const journal = () => lignes<{ k: Tache; d: string; by?: string }>('plantelog:').sort((a, b) => b.d.localeCompare(a.d) || b.id.localeCompare(a.id));
export const photosPlante = () => lignes<{ d: string; url: string; file_id: string }>('plantephoto:').sort((a, b) => a.d.localeCompare(b.d) || a.id.localeCompare(b.id));
export async function ajouterPhoto(file: File) {
  const p = await api.uploadPhoto(await compressPhoto(file));
  save(`plantephoto:${newId()}`, { d: todayKey(), url: p.url, file_id: p.file_id, by: api.config.me() });
  fait('photo');
}
