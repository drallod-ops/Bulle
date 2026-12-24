// Les cartes de « Une soirée à deux », et leur tri.
//
// Rien ne sort en soirée sans avoir été gardé dans « Sélectionne tes questions ».
// Rangement dans `settings` (marche aussi sur la version de test) :
//   carte:<id>     = { k, c, t, by, at }   (carte ajoutée par vous : type, chapitre, texte)
//   cartetri:<id>  = { ok: 1 | 0, by }     (gardée ou écartée ; pas de ligne = encore à trier)
// Les cartes livrées avec Bulle viennent de content/soiree.txt ; leur identifiant vient de leur texte.
import * as api from './api';
import { newId, save } from './bulle';
import { CHAPITRES, SOIREE, type Carte, type CarteKind } from './adeuxContent';
import { mix, normalize, ordered } from './questionBank';

export interface CarteTri extends Carte { id: string; by?: string }

export const CARTE_LABELS: Record<CarteKind, string> = {
  question: 'Question', geste: 'Geste', jeu: 'Petit jeu', merci: 'Merci', choix: 'Tu préfères', photo: 'Photo', secret: 'Mission secrète',
};

const BUILT_IN: CarteTri[] = SOIREE.map((c) => ({ ...c, id: `b${mix(c.text).toString(36)}` }));

/** Toutes les cartes, avec votre choix (undefined : à trier). */
function all(): (CarteTri & { ok?: boolean })[] {
  const own: CarteTri[] = [];
  const choix = new Map<string, { ok: 0 | 1; by?: string }>();
  for (const r of api.list<{ id: string }>('settings')) {
    if (r.id.startsWith('cartetri:')) {
      const v = api.setting<{ ok: 0 | 1; by?: string }>(r.id);
      if (v) choix.set(r.id.slice(9), v);
    } else if (r.id.startsWith('carte:')) {
      const v = api.setting<{ k: CarteKind; c: string; t: string }>(r.id);
      if (v?.t) own.push({ id: r.id.slice(6), kind: v.k in CARTE_LABELS ? v.k : 'question', chapter: v.c, text: v.t });
    }
  }
  return [...BUILT_IN, ...own].map((c) => {
    const v = choix.get(c.id);
    return { ...c, by: v?.by, ok: v ? !!v.ok : undefined };
  });
}

export const keptCartes = () => all().filter((c) => c.ok === true);
export const cartesToSort = (name: string): CarteTri[] => ordered(all().filter((c) => c.ok === undefined), name);
const choose = (id: string, ok: 0 | 1) => save(`cartetri:${id}`, { ok, by: api.config.me() });
export const keepCarte = (id: string) => choose(id, 1);
export const skipCarte = (id: string) => choose(id, 0);
export const undoCarte = (id: string) => api.remove('settings', `cartetri:${id}`);

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const kindOf = (s: string): CarteKind =>
  (Object.keys(CARTE_LABELS) as CarteKind[]).find((k) => plain(s) === k || plain(s) === plain(CARTE_LABELS[k])) || 'question';

/** Ajoute des cartes à trier : une par ligne, « type | texte » ou juste le texte (question). « ## Chapitre » range les suivantes. */
export function importCartes(raw: string): number {
  const known = new Set(all().map((c) => normalize(c.text)));
  let chapter = CHAPITRES[1];
  let added = 0;
  for (const rawLine of raw.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith('#')) {
      const title = plain(line.replace(/^#+\s*/, ''));
      chapter = CHAPITRES.find((c) => plain(c).startsWith(title) || title.startsWith(plain(c))) || CHAPITRES[1];
      continue;
    }
    const cut = line.indexOf('|');
    const text = (cut < 0 ? line : line.slice(cut + 1)).replace(/^[-•*\s]+/, '').trim();
    if (!text || known.has(normalize(text))) continue;
    known.add(normalize(text));
    const kind = cut < 0 ? 'question' : kindOf(line.slice(0, cut).replace(/^[-•*\s]+/, '').trim());
    save(`carte:${newId()}`, { k: kind, c: chapter, t: text, by: api.config.me(), at: new Date().toISOString() });
    added++;
  }
  return added;
}

/** Suite du bilan « Copier pour Claude ». */
export function bilanCartes(): string {
  const list = all();
  const lines = (ok: boolean) => list.filter((c) => c.ok === ok).map((c) => `- ${c.kind} | ${c.text} (${c.chapter})`).join('\n') || '(aucune)';
  return [`## Cartes de soirée gardées`, lines(true), `## Cartes de soirée écartées`, lines(false),
    `## Cartes de soirée encore à trier : ${list.filter((c) => c.ok === undefined).length}`].join('\n\n');
}
