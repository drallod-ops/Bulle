import React from 'react';
import { Heart, Laugh, Plane } from 'lucide-react';
import { EMOTIONS, emotionOf, setEmotion, type Emotion } from '../services/ensemble';
import { duo, useBulleData } from '../services/bulle';

export const EmoIcon: React.FC<{ e: Emotion; on?: boolean; size?: number }> = ({ e, on, size = 20 }) =>
  e === 'coeur' ? <Heart size={size} fill={on ? 'currentColor' : 'none'} /> : e === 'rire' ? <Laugh size={size} /> : <Plane size={size} />;

/** Ce que ce souvenir te fait, en un geste. L'autre le voit. */
export const Emotions: React.FC<{ memoryId: string }> = ({ memoryId }) => {
  useBulleData();
  const { me, other } = duo();
  const mine = emotionOf(memoryId, me);
  const theirs = emotionOf(memoryId, other);
  return (
    <div className="stack-sm">
      <div className="mot-reacts">
        {(Object.keys(EMOTIONS) as Emotion[]).map((e) => (
          <button key={e} className={mine === e ? 'on' : ''} aria-pressed={mine === e} onClick={() => setEmotion(memoryId, mine === e ? null : e)}>
            <EmoIcon e={e} on={mine === e} size={19} />{EMOTIONS[e].label}
          </button>
        ))}
      </div>
      {theirs && <p className="muted center emo-other"><EmoIcon e={theirs} on size={15} /> {mine === theirs ? `${other} ressent la même chose` : EMOTIONS[theirs].said(other)}</p>}
    </div>
  );
};
