import React, { useState } from 'react';
import { Gift } from 'lucide-react';
import { Button } from './UI';
import { GAGES } from '../services/adeuxContent';
import { pickFresh } from '../services/random';
import { CONTEXT } from '../theme';

export const Confetti: React.FC<{ n?: number }> = ({ n = 26 }) => (
  <div className="confetti" aria-hidden="true">
    {Array.from({ length: n }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 7) * 0.09}s` }} />)}
  </div>
);

/** Fin d'une partie : qui l'emporte, et un gage tout doux si le cœur vous en dit. Rien n'est enregistré. */
export const FinDePartie: React.FC<{ scores: Record<string, number>; coop?: boolean; onReplay: () => void; onKeep?: () => void; onClose: () => void }> = ({ scores, coop, onReplay, onKeep, onClose }) => {
  const [gage, setGage] = useState<string | null>(null);
  const sorted = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  const tie = sorted.length > 1 && sorted[0][1] === sorted[1][1];
  const loser = !coop && !tie && sorted[1] ? sorted[1][0] : null;
  return (
    <div className="stack fin">
      <Confetti />
      <p className="fin-title">{coop ? 'Belle équipe !' : tie ? 'Égalité parfaite !' : `${sorted[0][0]} l'emporte`}</p>
      <p className="muted center">{coop ? `${sorted[0][1]} bonne${sorted[0][1] > 1 ? 's' : ''} réponse${sorted[0][1] > 1 ? 's' : ''} d'affilée, à vous deux.` : tie ? `${sorted[0][1]} partout.` : `${sorted[0][1]} à ${sorted[1]?.[1] ?? 0}`}</p>
      {loser && (gage ? (
        <button className="gage" onClick={() => setGage(pickFresh('gages', GAGES))} aria-label="Un autre gage">
          <small>Le gage de {loser}</small><span key={gage}>{gage}</span>
        </button>
      ) : (
        <Button full variant="secondary" onClick={() => setGage(pickFresh('gages', GAGES))} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}><Gift size={17} /> Un gage tout doux pour {loser} ?</Button>
      ))}
      <Button full size="lg" onClick={onReplay} style={{ background: CONTEXT.adeux, color: 'var(--on-tone)' }}>Rejouer</Button>
      <div className="row">
        {onKeep && <button className="link-btn grow" onClick={onKeep}>Garder cet instant</button>}
        <button className="link-btn quiet grow" onClick={onClose}>Fermer</button>
      </div>
    </div>
  );
};
