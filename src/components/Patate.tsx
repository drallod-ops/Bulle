import React, { useEffect, useRef, useState } from 'react';
import { Flame, X } from 'lucide-react';
import { Button } from './UI';
import { FinDePartie } from './Fete';
import { Ecran, primary, type KeepFn } from './Ecran';
import { PATATES } from '../services/adeuxContent';
import { playersOrDefault } from '../services/settings';
import { pickFresh } from '../services/random';
import { useEcranAllume } from '../services/ecranAllume';

const MANCHES = 3;
type Phase = 'pret' | 'jeu' | 'boum' | 'fin';

/** « La patate chaude » : une réponse, on passe. Celui qui l'a dans les mains quand ça saute a perdu la manche. */
export const Patate: React.FC<{ onClose: () => void; onKeep?: KeepFn }> = ({ onClose, onKeep }) => {
  const players = playersOrDefault();
  const [scores, setScores] = useState<Record<string, number>>({ [players[0]]: 0, [players[1]]: 0 });
  const [phase, setPhase] = useState<Phase>('pret');
  const [who, setWho] = useState(() => (Math.random() < 0.5 ? 0 : 1));
  const [theme, setTheme] = useState(() => pickFresh('patate', PATATES) || '');
  const [ready, setReady] = useState(false); // le bouton d'après l'explosion attend un peu : pas d'appui par erreur
  const holder = useRef(who);
  holder.current = who;
  const audio = useRef<AudioContext | null>(null);
  const son = (f: number, d: number, vol: number, type: OscillatorType = 'sine') => {
    const c = audio.current;
    if (!c) return;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, c.currentTime);
    if (d > 0.3) o.frequency.exponentialRampToValueAtTime(40, c.currentTime + d);
    g.gain.setValueAtTime(vol, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + d);
    o.connect(g).connect(c.destination);
    o.start();
    o.stop(c.currentTime + d);
  };
  useEffect(() => () => { audio.current?.close().catch(() => undefined); }, []);
  useEffect(() => {
    if (phase !== 'jeu') return;
    // Entre 15 et 40 secondes : personne ne sait quand.
    const end = setTimeout(() => {
      const winner = players[1 - holder.current];
      son(180, 0.7, 0.5, 'sawtooth');
      navigator.vibrate?.([200, 60, 300]);
      setScores((s) => ({ ...s, [winner]: s[winner] + 1 }));
      setReady(false);
      setPhase('boum');
    }, 15000 + Math.random() * 25000);
    const tic = setInterval(() => son(820, 0.05, 0.12), 600);
    return () => { clearTimeout(end); clearInterval(tic); };
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (phase !== 'boum') return;
    const id = setTimeout(() => setReady(true), 1200);
    return () => clearTimeout(id);
  }, [phase]);

  // Une double tape ne rend pas la patate à la même personne.
  const passee = useRef(0);
  const passer = () => { if (Date.now() - passee.current < 400) return; passee.current = Date.now(); setWho(1 - holder.current); };
  useEcranAllume(phase === 'jeu');

  const start = () => {
    try { audio.current ||= new AudioContext(); audio.current.resume().catch(() => undefined); } catch { /* sans son */ }
    setPhase('jeu');
  };
  const other = (t: string) => pickFresh('patate', PATATES.filter((x) => x !== t)) || t;
  // Celui qui vient de perdre recommence avec la patate.
  const next = () => { if (Object.values(scores).some((n) => n >= MANCHES)) { setPhase('fin'); return; } setTheme(other(theme)); setPhase('pret'); };

  if (phase === 'jeu') {
    return (
      <div className="patate-page">
      <button className="icon-btn patate-x" aria-label="Arrêter la manche" onClick={() => setPhase('pret')}><X size={26} /></button>
      <button className={`patate ${who ? 'them' : 'me'}`} onPointerDown={passer} onClick={(e) => e.detail === 0 && passer()} aria-label={`Passer à ${players[1 - who]}`}>
        <span className="patate-theme">{theme}</span>
        <span className="patate-bulle" key={who}><Flame size={74} /></span>
        <strong key={`n${who}`}>{players[who]}</strong>
        <span>Une réponse, puis touche l'écran pour passer à {players[1 - who]}</span>
      </button>
      </div>
    );
  }
  return (
    <Ecran title="La patate chaude" onBack={onClose} enCours={phase !== 'fin' && Object.values(scores).some((n) => n > 0)} k={phase + theme}>
      <div className="stack">
        {phase === 'fin' ? (
          <FinDePartie scores={scores} onReplay={() => { setScores({ [players[0]]: 0, [players[1]]: 0 }); setTheme(other(theme)); setPhase('pret'); }} onClose={onClose}
            onKeep={onKeep && (() => onKeep({ text: 'Une partie de « La patate chaude »', source_id: 'patate' }))} />
        ) : (
          <>
            <div className="score-strip">{players.map((n) => <div key={n} className="score-cell"><span className="name">{n}</span><span className="pts">{scores[n]}</span></div>)}</div>
            {phase === 'pret' ? (
              <>
                <p className="moment-text">{players[who]} commence. Donnez une réponse chacun, sans jamais répéter. Ne gardez pas le téléphone trop longtemps…</p>
                <p className="phrase">{theme}</p>
                <div className="bas">
                  <button className="link-btn quiet" onClick={() => setTheme(other(theme))}>Changer de thème</button>
                  <Button full size="lg" style={primary} onClick={start}>Allumer la mèche</Button>
                </div>
              </>
            ) : (
              <div className="attente boum">
                <Flame size={56} />
                <p className="fin-title">Boum !</p>
                <p className="moment-text">La patate a éclaté chez {players[who]}. Un point pour {players[1 - who]}.</p>
                <Button full size="lg" style={ready ? primary : undefined} disabled={!ready} onClick={next}>{Object.values(scores).some((n) => n >= MANCHES) ? 'Voir le résultat' : 'Manche suivante'}</Button>
              </div>
            )}
          </>
        )}
      </div>
    </Ecran>
  );
};
