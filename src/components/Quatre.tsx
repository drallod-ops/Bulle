import React, { useEffect, useState } from 'react';
import { Button } from './UI';
import { Confetti } from './Fete';
import { Ecran, primary, useSuite } from './Ecran';
import { COLS, LIGNES, currentQuatre, markVue, newQuatre, plateau, plateauOf, playQuatre } from '../services/parties';
import { duo, useBulleData } from '../services/bulle';

/** « Quatre à la suite » : un jeton chacun son tour, quand on veut. */
export const Quatre: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  useBulleData();
  const { me, other } = duo();
  const g = currentQuatre();
  const p = g ? plateau(g) : plateauOf({ a: me, m: '' }, other);
  const over = !!g && (!!p.winner || p.full);
  const mine = !over && p.turn === me;
  const [col, setCol] = useState<number | null>(null); // colonne visée : un premier appui montre, le second pose
  useSuite(!!g && !over && !mine);
  useEffect(() => { if (over && g) markVue(g.id); }, [over, g]);
  useEffect(() => setCol(null), [g?.m, g?.id]);
  const free = (c: number) => !p.cells[c + (LIGNES - 1) * COLS];
  const tap = (c: number) => {
    if (!mine || !free(c)) return;
    if (col !== c) { setCol(c); return; }
    if (g) playQuatre(g, c);
    else newQuatre(me, String(c));
  };
  let landing = -1;
  if (col !== null) { let r = 0; while (p.cells[col + r * COLS]) r++; landing = col + r * COLS; }
  const title = p.winner ? (p.winner === me ? 'Bien joué !' : `${other} l'emporte`) : over ? 'Égalité, plus une case !' : mine ? 'À toi de jouer' : `Au tour de ${other}`;
  const help = over ? 'Une revanche ?' : mine ? (col === null ? 'Aligne quatre jetons. Touche une colonne.' : 'Touche encore pour poser ton jeton.') : `C'est posé. ${other} jouera quand le moment sera bon, tu peux fermer.`;
  const loser = p.winner ? (p.winner === me ? other : me) : g?.a === me ? other : me;
  return (
    <Ecran title="Quatre à la suite" onBack={onClose}>
      <div className="stack">
        {p.winner === me && <Confetti />}
        <div className="p4-qui"><span className="me"><i />Toi</span><span className="them"><i />{other}</span></div>
        <p className="fin-title" aria-live="polite">{title}</p>
        <div className="p4">
          {Array.from({ length: COLS }, (_, c) => (
            <button key={c} className={col === c ? 'vise' : ''} disabled={!mine || !free(c)} onClick={() => tap(c)} aria-label={`Colonne ${c + 1}`}>
              {Array.from({ length: LIGNES }, (_, k) => {
                const i = c + (LIGNES - 1 - k) * COLS;
                const who = p.cells[i];
                return <span key={k} className={`${who ? (who === me ? 'me' : 'them') : ''}${i === p.last ? ' last' : ''}${p.line.includes(i) ? ' win' : ''}${i === landing ? ' ici' : ''}`} style={{ ['--k' as string]: k + 1 }}><i /></span>;
              })}
            </button>
          ))}
        </div>
        <p className="muted center">{help}</p>
        {over && <Button full size="lg" style={primary} onClick={() => newQuatre(loser)}>{loser === me ? 'Revanche, je commence' : `Revanche, ${other} commence`}</Button>}
      </div>
    </Ecran>
  );
};
