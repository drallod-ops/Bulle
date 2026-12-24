import React, { useRef, useState } from 'react';
import { ArrowLeft, Heart, Undo2, X } from 'lucide-react';
import { Button } from './UI';
import { Confetti } from './Fete';
import type { Idee } from '../services/adeuxContent';
import { ideesToSee, markIdeesOk, unvoteIdee, voteIdee } from '../services/ensemble';
import { duo, save } from '../services/bulle';
import { useBucketStore } from '../stores/bucketStore';
import { CONTEXT } from '../theme';

/** Range dans vos envies les idées qui vous tentent tous les deux, avec vos deux cœurs. */
export async function addIdees(list: Idee[]) {
  const { me, other } = duo();
  markIdeesOk(list);
  for (const i of list) {
    await useBucketStore.getState().addItem(i.text, 'plus_tard');
    const item = useBucketStore.getState().items.find((x) => x.title === i.text && !x.completed);
    if (item) [me, other].forEach((n) => save(`coeur:${item.id}:${n}`, true));
  }
}

const SWIPE = 90;

/** « Des idées ? » : chacun dit de son côté ce qui le tente. Seules celles qui plaisent à vous deux se dévoilent. */
export const Idees: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { other } = duo();
  const [deck] = useState(ideesToSee);
  const [i, setI] = useState(0);
  const [match, setMatch] = useState<Idee | null>(null);
  const [last, setLast] = useState<{ yes: boolean; matched: boolean } | null>(null);
  const [dx, setDx] = useState(0);
  const start = useRef<number | null>(null);
  const idee = deck[i];

  const vote = (yes: boolean) => {
    if (!idee) return;
    const both = voteIdee(idee.text, yes);
    setDx(0);
    setI(i + 1);
    setLast({ yes, matched: both });
    if (both) { addIdees([idee]); setMatch(idee); }
  };
  const undo = () => { unvoteIdee(deck[i - 1].text); setI(i - 1); setLast(null); };
  const up = () => {
    if (start.current === null) return;
    start.current = null;
    if (dx > SWIPE) vote(true);
    else if (dx < -SWIPE) vote(false);
    else setDx(0);
  };

  return (
    <div className="quiz-screen" role="dialog" aria-modal="true" aria-label="Des idées ?" style={{ ['--section' as string]: CONTEXT.envies }}>
      <div className="quiz-top">
        <button className="icon-btn" aria-label="Retour" onClick={onClose}><ArrowLeft size={24} /></button>
        <span className="quiz-top-title">Des idées ?</span>
        <button className="icon-btn" aria-label="Revenir à l'idée d'avant" disabled={!last || last.matched} style={{ opacity: last && !last.matched ? 1 : 0.25 }} onClick={undo}><Undo2 size={22} /></button>
      </div>
      {match ? (
        <div className="idees">
          <Confetti n={34} />
          <div className="idee-stack"><article className="idee match"><Heart size={34} fill="currentColor" /><p>{match.text}</p><small>Vous en avez envie tous les deux. C'est ajouté à vos envies.</small></article></div>
          <Button full size="lg" style={{ background: CONTEXT.envies, color: 'var(--on-tone)' }} onClick={() => setMatch(null)}>Continuer</Button>
        </div>
      ) : idee ? (
        <div className="idees">
          <p className="muted center">Réponds pour toi. Bulle ne dévoile que ce qui vous tente tous les deux.</p>
          <div className="idee-stack">
            {deck[i + 1] && <article className="idee under" aria-hidden="true"><small>{deck[i + 1].cat}</small></article>}
            <article className="idee" key={idee.text}
              onPointerDown={(e) => { start.current = e.clientX; try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ } }}
              onPointerMove={(e) => start.current !== null && setDx(e.clientX - start.current)}
              onPointerUp={up} onPointerCancel={() => { start.current = null; setDx(0); }}
              style={{ transform: `translateX(${dx}px) rotate(${dx / 22}deg)`, transition: start.current === null ? 'transform 0.2s ease-out' : 'none' }}>
              <small>{idee.cat}</small>
              <p>{idee.text}</p>
              <b className="oui" style={{ opacity: Math.max(0, Math.min(1, dx / SWIPE)) }}>Ça me tente</b>
              <b className="non" style={{ opacity: Math.max(0, Math.min(1, -dx / SWIPE)) }}>Pas pour moi</b>
            </article>
          </div>
          <div className="idee-btns">
            <button className="non" onClick={() => vote(false)}><X size={26} /><span>Pas pour moi</span></button>
            <button className="oui" onClick={() => vote(true)}><Heart size={26} fill="currentColor" /><span>Ça me tente</span></button>
          </div>
        </div>
      ) : (
        <div className="idees" style={{ justifyContent: 'center' }}>
          <p className="empty">Tu as tout vu. Dès que {other} aura envie de la même chose que toi, l'idée rejoindra vos envies.</p>
          <Button full variant="secondary" onClick={onClose}>Revenir aux envies</Button>
        </div>
      )}
    </div>
  );
};
