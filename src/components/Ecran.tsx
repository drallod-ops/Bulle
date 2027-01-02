import React, { useEffect, useState } from 'react';
import { ArrowLeft, CircleHelp } from 'lucide-react';
import { refresh } from '../services/api';
import { DEFAULT_GAMES } from '../services/adeuxContent';
import { useEcranAllume } from '../services/ecranAllume';
import { CONTEXT } from '../theme';

export const primary = { background: CONTEXT.adeux, color: 'var(--on-tone)' };
export type KeepFn = (p: { text: string; source_id: string; photo?: File }) => void;

/**
 * Un jeu en plein écran : retour, titre, règles (« ? »), contenu.
 * enCours : une partie serait perdue ; on demande avant de quitter.
 */
export const Ecran: React.FC<{ title: string; onBack: () => void; enCours?: boolean; regles?: React.ReactNode; children: React.ReactNode; k?: string }> = ({ title, onBack, enCours, regles, children, k }) => {
  const [ask, setAsk] = useState(false);
  const [aide, setAide] = useState(false);
  useEcranAllume();
  useEffect(() => { if (!enCours) setAsk(false); }, [enCours]);
  const texte = regles || DEFAULT_GAMES.find((g) => g.name === title)?.description;
  return (
    <div className="quiz-screen" role="dialog" aria-modal="true" aria-label={title}>
      <div className="quiz-top">
        <button className="icon-btn" aria-label="Retour" onClick={() => (enCours ? setAsk(true) : onBack())}><ArrowLeft size={24} /></button>
        <span className="quiz-top-title">{title}</span>
        {texte ? <button className="icon-btn" aria-label="Les règles" aria-expanded={aide} onClick={() => setAide(!aide)}><CircleHelp size={22} /></button> : <span style={{ width: 44 }} />}
      </div>
      {ask && (
        <div className="live-end sous-titre" role="alert">
          <span>Arrêter la partie ?</span>
          <button className="link-btn quiet" onClick={() => setAsk(false)}>Continuer</button>
          <button className="link-btn" onClick={onBack}>Arrêter</button>
        </div>
      )}
      {aide && <button className="regles sous-titre" onClick={() => setAide(false)}>{texte}<small>Touche pour fermer</small></button>}
      <div className="quiz-body" key={k}>{children}</div>
    </div>
  );
};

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
