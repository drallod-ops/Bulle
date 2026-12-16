import { create } from 'zustand';
import { Game, GameSession } from '../types';
import type { SessionResult } from '../services/adeuxContent';
import { deleteGameSessionRemote } from '../services/db';

interface GameStore {
  games: Game[];
  sessions: GameSession[];
  setGames: (games: Game[]) => void;
  setSessions: (sessions: GameSession[]) => void;
  loadSessions: () => Promise<void>;
  logSession: (gameId: string, summary?: string, result?: SessionResult) => Promise<void>;
  deleteSession: (id: string) => Promise<void>;
  getRandomGame: () => Game | null;
}

export const useGameStore = create<GameStore>((set, get) => ({
  games: [],
  sessions: [],
  setGames: (games) => set({ games }),
  setSessions: (sessions) => set({ sessions }),
  loadSessions: async () => {},
  // Les parties et les scores ne sont plus enregistrés (choix de Steve, déc. 2026).
  logSession: async () => {},
  deleteSession: async (id) => {
    set((state) => ({ sessions: state.sessions.filter((s) => s.id !== id) }));
    await deleteGameSessionRemote(id);
  },
  getRandomGame: () => {
    const games = get().games.filter((g) => g.enabled);
    return games.length ? games[Math.floor(Math.random() * games.length)] : null;
  },
}));
