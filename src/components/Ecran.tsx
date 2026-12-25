import React, { useEffect } from 'react';
import { ArrowLeft } from 'lucide-react';
import { refresh } from '../services/api';
import { CONTEXT } from '../theme';

export const primary = { background: CONTEXT.adeux, color: 'var(--on-tone)' };
export type KeepFn = (p: { text: string; source_id: string; photo?: File }) => void;

/** Un jeu en plein écran : retour, titre, contenu. */
export const Ecran: React.FC<{ title: string; onBack: () => void; children: React.ReactNode; k?: string }> = ({ title, onBack, children, k }) => (
  <div className="quiz-screen" role="dialog" aria-modal="true" aria-label={title}>
    <div className="quiz-top">
      <button className="icon-btn" aria-label="Retour" onClick={onBack}><ArrowLeft size={24} /></button>
      <span className="quiz-top-title">{title}</span>
      <span style={{ width: 32 }} />
    </div>
    <div className="quiz-body" key={k}>{children}</div>
  </div>
);

/** Va chercher ce que l'autre a joué : à l'ouverture, puis régulièrement tant qu'on l'attend. */
export function useSuite(waiting: boolean) {
  useEffect(() => {
    const go = () => document.visibilityState === 'visible' && refresh().catch(() => undefined);
    go();
    if (!waiting) return;
    const id = setInterval(go, 15000);
    return () => clearInterval(id);
  }, [waiting]);
}
