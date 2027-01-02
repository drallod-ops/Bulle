import React, { useState } from 'react';
import { Button } from './UI';
import { Confetti } from './Fete';
import { Ecran, primary, type KeepFn } from './Ecran';
import { ONDES } from '../services/adeuxContent';
import { playersOrDefault } from '../services/settings';
import { pickFresh } from '../services/random';

const TOURS = 6;
// Écart avec la cible → points.
const ZONES = [[4, 4], [10, 3], [17, 2]] as const;
const points = (d: number) => ZONES.find(([w]) => d <= w)?.[1] || 0;
const at = (v: number, r: number) => { const a = Math.PI * (1 - v / 100); return [160 + r * Math.cos(a), 160 - r * Math.sin(a)]; };
const part = (from: number, to: number, r: number) => {
  const [x1, y1] = at(Math.max(0, from), r);
  const [x2, y2] = at(Math.min(100, to), r);
  return `M160 160L${x1} ${y1}A${r} ${r} 0 0 1 ${x2} ${y2}Z`;
};
const tirer = (used: string[]) => {
  const line = pickFresh('ondes', ONDES.filter((o) => !used.includes(o))) || ONDES[0];
  return { line, cible: 6 + Math.round(Math.random() * 88) };
};
type Phase = 'passer' | 'cible' | 'deviner' | 'resultat';

/** « L'aiguille » : l'un voit la cible et donne un indice, l'autre règle l'aiguille. */
export const Onde: React.FC<{ onClose: () => void; onKeep?: KeepFn }> = ({ onClose, onKeep }) => {
  const players = playersOrDefault();
  const [first, setFirst] = useState(() => (Math.random() < 0.5 ? 0 : 1));
  const [tour, setTour] = useState(0);
  const [used, setUsed] = useState<string[]>([]);
  const [q, setQ] = useState(() => tirer([]));
  const [phase, setPhase] = useState<Phase>('passer');
  const [v, setV] = useState(50);
  const [total, setTotal] = useState(0);
  const a = players[(first + tour) % 2];
  const b = players[(first + tour + 1) % 2];
  const [left, right] = q.line.split('|').map((x) => x.trim());
  const pts = points(Math.abs(v - q.cible));
  const next = () => { const u = [...used, q.line]; setUsed(u); setQ(tirer(u)); setV(50); setTour(tour + 1); setPhase('passer'); };
  const swap = () => { const u = [...used, q.line]; setUsed(u); setQ(tirer(u)); };

  if (tour >= TOURS) {
    const max = TOURS * 4;
    return (
      <Ecran title="L'aiguille" onBack={onClose} k="fin">
        <div className="stack">
          <Confetti />
          <p className="fin-title">{total >= max * 0.75 ? 'Télépathie confirmée' : total >= max * 0.45 ? 'Vous captez bien !' : 'Deux planètes, une belle histoire'}</p>
          <p className="muted center">{total} points sur {max}, à vous deux.</p>
          <Button full size="lg" style={primary} onClick={() => { setTour(0); setTotal(0); setFirst(1 - first); setPhase('passer'); }}>Rejouer</Button>
          {onKeep && <button className="link-btn" onClick={() => onKeep({ text: `Une partie de « L'aiguille » : ${total} points sur ${max} à nous deux.`, source_id: 'onde' })}>Garder cet instant</button>}
          <button className="link-btn quiet" onClick={onClose}>Fermer</button>
        </div>
      </Ecran>
    );
  }
  const [nx, ny] = at(v, 118);
  const showCible = phase === 'cible' || phase === 'resultat';
  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    if (phase !== 'deviner' || (e.type === 'pointermove' && !e.buttons)) return;
    const box = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * 320 - 160;
    const y = 160 - ((e.clientY - box.top) / box.height) * 172;
    setV(Math.round(Math.min(100, Math.max(0, 100 * (1 - Math.atan2(Math.max(0, y), x) / Math.PI)))));
  };
  return (
    <Ecran title="L'aiguille" onBack={onClose} enCours={tour > 0 || phase === 'deviner' || phase === 'resultat'} k={`${tour}`}>
      <div className="stack">
        <p className="muted small center" style={{ margin: 0 }}>Tour {tour + 1} sur {TOURS} · {total} point{total > 1 ? 's' : ''}</p>
        <p className="fin-title">{phase === 'passer' ? `Le téléphone est pour ${a}` : phase === 'cible' ? `${a}, donne un indice` : phase === 'deviner' ? `${b}, règle l'aiguille` : ['Raté, mais avec style', '', 'Pas loin !', 'Tout près !', 'En plein dedans !'][pts]}</p>
        <svg className={`cadran ${phase}`} viewBox="0 0 320 172" onPointerDown={(e) => { if (phase === 'deviner') e.currentTarget.setPointerCapture(e.pointerId); move(e); }} onPointerMove={move} aria-hidden="true">
          <path d={part(0, 100, 152)} className="fond" />
          {showCible && [...ZONES].reverse().map(([w, p]) => <path key={p} d={part(q.cible - w, q.cible + w, 152)} className={`zone z${p}`} />)}
          {showCible && <text x={at(q.cible, 134)[0]} y={at(q.cible, 134)[1] + 5} className="pts">4</text>}
          {(phase === 'deviner' || phase === 'resultat') && <line x1="160" y1="160" x2={nx} y2={ny} className="aiguille" />}
          <circle cx="160" cy="160" r="13" className="axe" />
        </svg>
        <div className="poles"><span>{left}</span><span>{right}</span></div>
        {phase === 'passer' && <><p className="moment-text">{b}, regarde ailleurs : {a} va voir où se cache la cible.</p><div className="bas"><button className="link-btn quiet" onClick={swap}>Changer de thème</button><Button full size="lg" style={primary} onClick={() => setPhase('cible')}>Voir la cible</Button></div></>}
        {phase === 'cible' && <><p className="moment-text">Dis à voix haute une chose, un lieu, un plat, un souvenir… qui se placerait là.</p><div className="bas"><Button full size="lg" style={primary} onClick={() => setPhase('deviner')}>C'est dit, je cache</Button></div></>}
        {phase === 'deviner' && <><p className="moment-text">Fais glisser l'aiguille là où {a} place son indice.</p><input type="range" className="onde-range" min={0} max={100} value={v} onChange={(e) => setV(Number(e.target.value))} aria-label={`Entre ${left} et ${right}`} /><div className="bas"><Button full size="lg" style={primary} onClick={() => { setTotal(total + pts); setPhase('resultat'); }}>C'est là !</Button></div></>}
        {phase === 'resultat' && <>{pts === 4 && <Confetti />}<p className="muted center">{pts ? `${pts} points de plus pour vous deux.` : 'Et maintenant, il faut vous expliquer.'}</p><div className="bas"><Button full size="lg" style={primary} onClick={next}>{tour + 1 === TOURS ? 'Voir le résultat' : 'Tour suivant'}</Button></div></>}
      </div>
    </Ecran>
  );
};
