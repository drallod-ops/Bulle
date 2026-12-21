// Parties à distance : chacun sur son téléphone (serveur maison uniquement).
// Le serveur garde la partie ; chaque téléphone la relit toutes les 1,5 s.
import { useEffect, useRef, useState } from 'react';
import { call, config } from './api';

export type LiveGameId = 'souvenirs';
export interface LiveRound<R = any, A = any> { round: R; answers: Record<string, A> }
export interface LiveGame<R = any, A = any> {
  id: string;
  game: LiveGameId;
  host: string;
  guest: string;
  status: 'waiting' | 'playing' | 'ended' | 'cancelled';
  reason?: 'timeout' | 'host' | 'idle';
  ended_by?: string;
  n: number;
  round: R;
  /** Réponses visibles : la mienne, et celle de l'autre seulement quand les deux ont répondu. */
  answers: Record<string, A>;
  /** Qui a déjà répondu à la manche en cours. */
  answered: string[];
  revealed: boolean;
  /** Qui a demandé la manche suivante, et la manche proposée. */
  ready?: string[];
  proposed?: R | null;
  history: LiveRound<R, A>[];
  expires_at: number;
  now: number;
}

const me = () => config.me();
export const liveGet = () => call<LiveGame | null>('liveGet', { name: me() });
export const liveStart = (game: LiveGameId, round: unknown) => call<LiveGame>('liveStart', { name: me(), game, round });
export const liveJoin = (id: string) => call<LiveGame>('liveJoin', { name: me(), id });
export const liveAnswer = (id: string, n: number, answer: unknown) => call<LiveGame>('liveAnswer', { name: me(), id, n, answer });
export const liveNext = (id: string, n: number, round: unknown) => call<LiveGame>('liveNext', { name: me(), id, n, round });
export const liveEnd = (id: string) => call<LiveGame>('liveEnd', { name: me(), id });

// La version de test (Google) ne connaît pas ces actions : le mode à distance s'y masque.
let available: boolean | null = null;
let checking: Promise<boolean> | null = null;
export function checkLive(): Promise<boolean> {
  if (available !== null) return Promise.resolve(available);
  if (!checking) {
    checking = liveGet()
      .then(() => (available = true))
      .catch((e) => {
        // Hors ligne : on réessaiera plus tard.
        if (/Action inconnue|unknown/i.test(String(e?.message))) available = false;
        return false;
      })
      .finally(() => { checking = null; });
  }
  return checking;
}

export function useLiveAvailable(): boolean | null {
  const [ok, setOk] = useState<boolean | null>(available);
  useEffect(() => {
    let alive = true;
    checkLive().then((v) => alive && setOk(v));
    return () => { alive = false; };
  }, []);
  return ok;
}

/** Suit une partie : relecture toutes les 1,5 s tant qu'elle est en cours. */
export function useLiveGame(initial: LiveGame) {
  const [game, setGame] = useState<LiveGame>(initial);
  const ref = useRef(game);
  ref.current = game;
  useEffect(() => {
    let alive = true;
    const tick = async () => {
      const g = ref.current;
      if (g.status !== 'waiting' && g.status !== 'playing') return;
      try {
        const fresh = await liveGet();
        if (!alive) return;
        if (!fresh || fresh.id !== g.id) setGame({ ...g, status: 'ended', reason: 'idle' });
        else setGame(fresh);
      } catch { /* réseau : on réessaie au prochain tour */ }
    };
    const id = setInterval(tick, 1500);
    return () => { alive = false; clearInterval(id); };
  }, []);
  /** Applique une action et affiche tout de suite la réponse du serveur. */
  const act = async (fn: () => Promise<LiveGame>) => {
    try { setGame(await fn()); } catch { /* ignoré : la relecture suivante corrigera */ }
  };
  return { game, act };
}
