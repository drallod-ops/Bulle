import { setSharedSetting } from './services/settings';

export const T = {
  paper: 'var(--paper)',
  paper2: 'var(--paper2)',
  surface: 'var(--surface)',
  ink: 'var(--ink)',
  muted: 'var(--muted)',
  sage: 'var(--accent)',
  border: 'var(--border)',
  radius: 'var(--radius)',
  radiusMd: 'var(--radius-md)',
  radiusSm: 'var(--radius-sm)',
  rust: 'var(--rust)',
  font: "'Figtree',-apple-system,'SF Pro Text','Helvetica Neue',sans-serif",
  display: "'Bricolage Grotesque','Figtree',-apple-system,sans-serif",
};

// Couleurs contextuelles par module — jamais liées à une émotion, juste à une section.
// Partagées entre tous les thèmes (via variables CSS), pilotables en
// direct par l'éditeur de couleurs (voir ColorEditor).
export const CONTEXT = {
  adeux: 'var(--context-adeux)', // rouge orangé
  priere: 'var(--context-priere)', // vieux rose brun
  envies: 'var(--context-envies)', // miel
  instants: 'var(--context-instants)', // vert canapé
  libre: 'var(--context-libre)', // brun clair
};

// Valeurs par défaut (utilisées par l'éditeur de couleurs pour l'état
// initial et le bouton "Réinitialiser").
export const DEFAULT_CONTEXT_COLORS = {
  adeux: '#B94B28',
  priere: '#85596A',
  envies: '#A06A22',
  instants: '#4E6E55',
  libre: '#8F7A66',
};
export const DEFAULT_RADIUS = { radius: 18, radiusMd: 14, radiusSm: 999 };

export type ThemeName = 'salon' | 'mer' | 'papier' | 'soiree' | 'sousbois';
export const THEME_ORDER: ThemeName[] = ['salon', 'mer', 'papier', 'soiree', 'sousbois'];
export const THEME_LABELS: Record<ThemeName, string> = {
  salon: 'Salon',
  soiree: 'Soirée',
  papier: 'Papier',
  mer: 'Bord de mer',
  sousbois: 'Sous-bois',
};

// Palette de base par thème (valeurs par défaut, définies aussi dans
// index.css). Servent de référence à l'éditeur de couleurs.
export const THEME_VARS = ['paper', 'paper2', 'surface', 'ink', 'muted', 'border', 'accent'] as const;
export type ThemeVar = (typeof THEME_VARS)[number];

export const DEFAULT_THEME_PALETTES: Record<ThemeName, Record<ThemeVar, string>> = {
  salon: { paper: '#F3EADC', paper2: '#E9DCC7', surface: '#FBF6EE', ink: '#33241B', muted: '#73604F', border: '#DECDB3', accent: '#3F5E47' },
  soiree: { paper: '#211813', paper2: '#2D221B', surface: '#2A2019', ink: '#F2E7D8', muted: '#B8A08A', border: '#45362B', accent: '#7FA588' },
  papier: { paper: '#F7F3EC', paper2: '#EDE8DF', surface: '#FFFFFF', ink: '#2E2B27', muted: '#736C61', border: '#E4DED2', accent: '#5C7A64' },
  mer: { paper: '#E6EEEF', paper2: '#D3E0E2', surface: '#FAFCFB', ink: '#1D2F38', muted: '#50646C', border: '#C0D2D5', accent: '#2A5D72' },
  sousbois: { paper: '#131C17', paper2: '#203027', surface: '#1B2720', ink: '#ECE9D9', muted: '#A6B09D', border: '#35463B', accent: '#D3AC5A' },
};

// Couleur automatique d'un instant selon ce à quoi il est lié — jamais
// choisie manuellement à la création.
export type MemorySource = 'manual' | 'game' | 'bucket' | 'prayer' | 'thecouple';
export const SOURCE_COLORS: Record<MemorySource, string> = {
  manual: 'var(--context-libre)',
  game: CONTEXT.adeux,
  bucket: CONTEXT.envies,
  prayer: CONTEXT.priere,
  thecouple: 'var(--context-libre)',
};

/** Sources qu'on peut choisir en créant un instant (The Couple n'en fait pas partie). */
export const SOURCE_LABELS: Record<Exclude<MemorySource, 'thecouple'>, string> = {
  manual: 'Libre',
  game: 'À deux',
  bucket: 'Envies',
  prayer: 'Prière',
};

// Libellé affiché sur les cartes d'instants ("Lié à un moment à deux"...)
export const SOURCE_LINK_LABELS: Partial<Record<MemorySource, string>> = {
  game: 'Lié à un moment à deux',
  bucket: 'Lié à une envie',
  prayer: 'Lié à une prière',
  thecouple: 'Écrit dans The Couple',
};

const STORAGE_KEY = 'bulle_theme';

/** Change le thème et le partage avec l'autre téléphone. */
export function chooseTheme(name: ThemeName) {
  applyTheme(name);
  setSharedSetting('theme', name);
}

export function applyTheme(name: ThemeName) {
  document.body.setAttribute('data-theme', name);
  try {
    localStorage.setItem(STORAGE_KEY, name);
  } catch {
    /* ignore */
  }
}

export function getStoredTheme(): ThemeName {
  try {
    const t = localStorage.getItem(STORAGE_KEY) as ThemeName | null;
    if (t && THEME_ORDER.includes(t)) return t;
  } catch {
    /* ignore */
  }
  return 'salon';
}
