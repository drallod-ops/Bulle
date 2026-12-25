import { Game, GameSession } from '../types';
import { getGameSessionsRemote, createGameSessionRemote } from './db';

// Contenu chargé depuis des fichiers texte modifiables à la main, dans
// /content à la racine du projet (un fichier par banque de contenu).
// Éditer ces .txt, pousser sur GitHub, puis redéployer : le contenu se
// met à jour automatiquement au prochain build, sans toucher au code.
import ideesRaw from '../../content/idees.txt?raw';
import soireeRaw from '../../content/soiree.txt?raw';
import gagesRaw from '../../content/gages.txt?raw';
import jePenseRaw from '../../content/jepense.txt?raw';
import questionsRaw from '../../content/questions.txt?raw';
import etSiRaw from '../../content/etsi.txt?raw';
import defisRaw from '../../content/defis.txt?raw';
import chronoMotsRaw from '../../content/chronomots.txt?raw';
import motsRaw from '../../content/mots.txt?raw';
import ondesRaw from '../../content/ondes.txt?raw';
import personnagesRaw from '../../content/personnages.txt?raw';
import patateRaw from '../../content/patate.txt?raw';
import debutsRaw from '../../content/debuts.txt?raw';
import versetsRaw from '../../content/versets.txt?raw';

// Une ligne = une entrée. Lignes vides ignorées.
function parseLines(raw: string): string[] {
  return raw
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
}

// Blocs séparés par des titres "## Nom du thème".
function parseThemedBlocks(raw: string): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  let currentTheme: string | null = null;
  for (const rawLine of raw.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith('##')) {
      currentTheme = line.replace(/^##\s*/, '').trim();
      result[currentTheme] = [];
    } else if (currentTheme) {
      result[currentTheme].push(line);
    }
  }
  return result;
}

// ─── À deux : les expériences ────────────────────────────────────
// duree : pour l'écran « Vous avez combien de temps ? ».
export type Duree = 'rapide' | 'moyen' | 'soiree';
export const DUREE_LABELS: Record<Duree, string> = { rapide: '2 minutes', moyen: '10 minutes', soiree: 'Une soirée' };

export const DEFAULT_GAMES: (Game & { duree: Duree[]; distance?: boolean; scored?: 'versus' | 'coop' })[] = [
  {
    id: 'question-du-jour',
    name: 'La question du jour',
    description: 'Chacun répond de son côté. Les réponses se dévoilent quand vous avez répondu tous les deux.',
    icon: 'MessageCircleHeart',
    enabled: true,
    duree: ['rapide'],
    distance: true,
  },
  {
    id: 'tri-questions',
    name: 'Sélectionne tes questions',
    description: 'Garde ou écarte les questions, les défis et les cartes de soirée. Seul ce que l’un de vous garde ressort ensuite dans vos jeux.',
    icon: 'ListChecks',
    enabled: true,
    duree: ['rapide', 'moyen'],
    distance: true,
  },
  {
    id: 'defi-semaine',
    name: 'Le défi de la semaine',
    description: 'Un petit défi à relever ensemble avant dimanche.',
    icon: 'Target',
    enabled: true,
    duree: ['rapide'],
    distance: true,
  },
  {
    id: 'qui-connait-mieux',
    name: 'À propos de toi',
    description: 'Des questions pour mieux se connaître, et des « Et si… » pour rêver.',
    icon: 'Users',
    enabled: true,
    duree: ['moyen', 'soiree'],
  },
  {
    id: 'tu-preferes',
    name: 'Tu préfères…',
    description: 'Un thème, six questions. Réponds pour toi, puis devine les réponses de l’autre. Chacun joue quand il veut.',
    icon: 'Split',
    enabled: true,
    duree: ['rapide', 'moyen'],
    distance: true,
    scored: 'versus',
  },
  {
    id: 'dessine',
    name: 'Dessine, je devine',
    description: 'Tu dessines un mot, et l’autre voit ton dessin se faire sous ses yeux pour le deviner. Chacun joue quand il veut.',
    icon: 'Brush',
    enabled: true,
    duree: ['rapide'],
    distance: true,
  },
  {
    id: 'mot-cache',
    name: 'Le mot caché',
    description: 'Chaque jour, le même mot à trouver pour vous deux, en six essais. Et tu peux en cacher un pour l’autre, avec un message.',
    icon: 'WholeWord',
    enabled: true,
    duree: ['rapide'],
    distance: true,
  },
  {
    id: 'quatre',
    name: 'Quatre à la suite',
    description: 'Un jeton chacun son tour, quand tu as une minute. Quatre alignés et c’est gagné.',
    icon: 'Grid3x3',
    enabled: true,
    duree: ['rapide'],
    distance: true,
  },
  {
    id: 'histoire',
    name: 'Histoire à quatre mains',
    description: 'Écrivez une histoire phrase après phrase, en ne voyant que la dernière. Vous la découvrez en entier à la fin.',
    icon: 'Feather',
    enabled: true,
    duree: ['rapide'],
    distance: true,
  },
  {
    id: 'qui-suis-je',
    name: 'Qui suis-je ?',
    description: 'Le téléphone sur le front, l’autre te fait deviner le personnage. Bascule-le vers le haut quand c’est trouvé, vers le bas pour passer.',
    icon: 'Drama',
    enabled: true,
    duree: ['moyen', 'soiree'],
  },
  {
    id: 'onde',
    name: 'Sur la même onde',
    description: 'L’un voit une cible cachée et donne un indice, l’autre règle l’aiguille. Six tours, un score pour vous deux.',
    icon: 'Gauge',
    enabled: true,
    duree: ['moyen', 'soiree'],
  },
  {
    id: 'patate',
    name: 'La patate chaude',
    description: 'Un thème, une réponse chacun, et vite, on passe. Gare à qui tient le téléphone quand ça saute !',
    icon: 'Flame',
    enabled: true,
    duree: ['moyen', 'soiree'],
  },
  {
    id: 'verset',
    name: 'Verset à compléter',
    description: 'Retrouvez ensemble le mot manquant ou la référence.',
    icon: 'BookOpen',
    enabled: true,
    duree: ['rapide', 'moyen'],
    scored: 'coop',
  },
  {
    id: 'souvenirs',
    name: 'Nos souvenirs',
    description: 'Photo mystère, chronologie ou « Où était-ce ? », avec vos Instants.',
    icon: 'Images',
    enabled: true,
    duree: ['moyen', 'soiree'],
    distance: true,
  },
  {
    id: 'je-pense',
    name: 'Je pense à…',
    description: "L'un pense à ce qu'il veut, l'autre devine avec des questions fermées.",
    icon: 'Brain',
    enabled: true,
    duree: ['moyen', 'soiree'],
  },
  {
    id: 'chrono-mots',
    name: 'Chrono-mots',
    description: 'Faire deviner un maximum de mots avant la fin du sablier. Vous choisissez qui joue.',
    icon: 'Timer',
    enabled: true,
    duree: ['moyen', 'soiree'],
  },
];

// Idées classées par catégorie (« # Catégorie » dans le fichier).
export const JE_PENSE_CATEGORIES: Record<string, string[]> = (() => {
  const out: Record<string, string[]> = {};
  let current = 'Divers';
  parseLines(jePenseRaw).forEach((line) => {
    if (line.startsWith('#')) current = line.slice(1).trim();
    else (out[current] ||= []).push(line);
  });
  return out;
})();
export const JE_PENSE_ITEMS = Object.values(JE_PENSE_CATEGORIES).flat();
export const categoryOf = (item: string) =>
  Object.entries(JE_PENSE_CATEGORIES).find(([, items]) => items.includes(item))?.[0] || '';

export const JE_PENSE_GUIDING_QUESTIONS = [
  "Est-ce qu'on l'a vécu ensemble ?",
  "C'est arrivé cette année ?",
  "C'est plutôt joyeux ou intense ?",
  "C'est lié à un voyage ?",
  'Est-ce que je connais cette personne ?',
];

export const QUI_CONNAIT_THEMES: Record<string, string[]> = parseThemedBlocks(questionsRaw);

export const ET_SI_QUESTIONS = parseLines(etSiRaw);

export const DEFIS = parseLines(defisRaw);

// Mots classés par catégorie (« # Catégorie » dans le fichier).
export const CHRONO_CATEGORIES: Record<string, string[]> = (() => {
  const out: Record<string, string[]> = {};
  let current = 'Divers';
  parseLines(chronoMotsRaw).forEach((line) => {
    if (line.startsWith('#')) current = line.slice(1).trim();
    else (out[current] ||= []).push(line);
  });
  return out;
})();
/** « Qui suis-je ? » : les personnages par catégorie. */
export const PERSONNAGES: Record<string, string[]> = (() => {
  const out: Record<string, string[]> = {};
  let current = 'Divers';
  parseLines(personnagesRaw).forEach((line) => {
    if (line.startsWith('#')) current = line.slice(1).trim();
    else (out[current] ||= []).push(line);
  });
  return out;
})();
export const CHRONO_MOTS = Object.values(CHRONO_CATEGORIES).flat();

// Idées à essayer (Envies), classées par catégorie.
export interface Idee { text: string; cat: string }
export const IDEES: Idee[] = (() => {
  let cat = 'Idée';
  return parseLines(ideesRaw).flatMap((line) => {
    if (line.startsWith('#')) { cat = line.slice(1).trim(); return []; }
    return [{ text: line, cat }];
  });
})();

// « Une soirée à deux » : des cartes par chapitre, du plus léger au plus profond.
export type CarteKind = 'question' | 'geste' | 'jeu' | 'merci' | 'choix' | 'photo' | 'secret';
export interface Carte { kind: CarteKind; text: string; chapter: string; /** Carte « photo » : l'image tirée pour cette soirée. */ photo?: string }
export const CHAPITRES = ["Pour s'échauffer", 'Complices', 'Plus profond', 'Pour finir'];
export const SOIREE: Carte[] = Object.entries(parseThemedBlocks(soireeRaw)).flatMap(([chapter, lines]) =>
  lines.filter((l) => l.includes('|')).map((l) => {
    const [kind, text] = l.split('|').map((x) => x.trim());
    return { kind: kind as CarteKind, text, chapter };
  }));

export const GAGES = parseLines(gagesRaw);
/** « Le mot caché » : 5 ou 6 lettres, sans accents. */
export const MOTS = parseLines(motsRaw);
/** « Sur la même onde » : « un extrême | l'autre ». */
export const ONDES = parseLines(ondesRaw);
export const PATATES = parseLines(patateRaw);
export const DEBUTS = parseLines(debutsRaw);

export interface Verset {
  ref: string;
  text: string;
  word: string;
  wordDecoys: string[];
  refDecoys: string[];
}
// Une ligne = référence | texte | mot caché | 3 mots leurres | 3 références leurres
const splitList = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);
export const VERSETS: Verset[] = parseLines(versetsRaw)
  .filter((l) => !l.startsWith('#'))
  .map((l) => l.split('|').map((x) => x.trim()))
  .filter((p) => p.length === 5 && p[1].includes(p[2]))
  .map(([ref, text, word, words, refs]) => ({ ref, text, word, wordDecoys: splitList(words), refDecoys: splitList(refs) }));

// Conservé pour compatibilité (utilisé comme secours dans le modal de jeu)
export const GAME_PROMPTS: Record<string, string[]> = {
  'je-pense': JE_PENSE_ITEMS,
  'et-si': ET_SI_QUESTIONS,
  defis: DEFIS,
};

export async function getGames(): Promise<Game[]> {
  return DEFAULT_GAMES;
}

export async function getGameSessions(): Promise<GameSession[]> {
  return getGameSessionsRemote();
}

export interface SessionResult {
  scores?: Record<string, number>;
  mode?: 'libre' | 'versus' | 'coop';
  funFact?: string;
}

/** Vainqueur d'une partie en versus (ou « égalité »). */
export function winnerOf(scores?: Record<string, number>): string | undefined {
  if (!scores) return undefined;
  const entries = Object.entries(scores);
  if (entries.length < 2) return undefined;
  const best = Math.max(...entries.map(([, v]) => v));
  const top = entries.filter(([, v]) => v === best);
  return top.length > 1 ? 'égalité' : top[0][0];
}

export async function createGameSession(gameId: string, summary?: string, result?: SessionResult): Promise<GameSession> {
  const mode = result?.mode || (result?.scores ? 'versus' : 'libre');
  return createGameSessionRemote({
    game_id: gameId,
    played_at: new Date().toISOString(),
    summary,
    scores: result?.scores,
    mode,
    winner: mode === 'versus' ? winnerOf(result?.scores) : undefined,
    fun_fact: result?.funFact,
  } as Omit<GameSession, 'id'>);
}
