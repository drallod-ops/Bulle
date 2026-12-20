// Bandeau « Untel t'invite à jouer » : visible tant que l'invitation attend.
// Vérifie toutes les 10 secondes quand l'app est ouverte (serveur maison uniquement).
import React, { useEffect, useState } from 'react';
import { config } from '../services/api';
import { checkLive, liveGet, liveJoin, type LiveGame } from '../services/live';

const NAMES: Record<string, string> = { 'tu-preferes': 'Tu préfères', souvenirs: 'Nos souvenirs' };

export const LiveInvite: React.FC<{ onJoin: (g: LiveGame) => void; hiddenId?: string | null }> = ({ onJoin, hiddenId }) => {
  const [invite, setInvite] = useState<LiveGame | null>(null);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    let alive = true;
    const check = async () => {
      if (document.visibilityState !== 'visible' || !(await checkLive())) return;
      try {
        const g = await liveGet();
        if (alive) setInvite(g && g.status === 'waiting' && g.guest === config.me() ? g : null);
      } catch { /* hors ligne */ }
    };
    check();
    const id = setInterval(check, 10000);
    document.addEventListener('visibilitychange', check);
    return () => { alive = false; clearInterval(id); document.removeEventListener('visibilitychange', check); };
  }, []);

  if (!invite || invite.id === hiddenId) return null;
  const join = async () => {
    setJoining(true);
    try {
      const g = await liveJoin(invite.id);
      setInvite(null);
      if (g.status === 'playing') onJoin(g);
    } catch { setInvite(null); }
    setJoining(false);
  };

  return (
    <div role="status" style={{
      position: 'fixed', zIndex: 30, left: 16, right: 16, maxWidth: 520, margin: '0 auto',
      bottom: 'calc(150px + env(safe-area-inset-bottom))',
      background: 'var(--surface)', color: 'var(--ink)', border: '2px solid var(--context-adeux)',
      borderRadius: 'var(--radius-md)', padding: '12px 14px', boxShadow: '0 8px 24px rgba(33,24,19,0.25)',
      display: 'flex', alignItems: 'center', gap: 12,
    }}>
      <span style={{ flex: 1, fontSize: 15 }}>
        <strong>{invite.host}</strong> t'invite à jouer à « {NAMES[invite.game] || invite.game} ».
      </span>
      <button className="choice" style={{ width: 'auto', padding: '8px 14px', fontWeight: 700 }} onClick={join} disabled={joining}>
        {joining ? '…' : 'Rejoindre'}
      </button>
    </div>
  );
};
