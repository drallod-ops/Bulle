import React, { useEffect, useRef, useState } from 'react';
import { Heart, HandHeart, MessageCircleHeart, Dices, Sparkles, Timer, X, type LucideIcon } from 'lucide-react';
import { Button } from './UI';
import { Confetti } from './Fete';
import { SOIREE, type Carte, type CarteKind } from '../services/adeuxContent';
import { keptQuestions, tonOf } from '../services/questionBank';
import { playersOrDefault } from '../services/settings';
import { pickFresh, shuffle } from '../services/random';
import { readLocal, writeLocal } from '../services/bulle';
import { CONTEXT } from '../theme';

const KINDS: Record<CarteKind, { label: string; icon: LucideIcon; tone: string }> = {
  question: { label: 'Question', icon: MessageCircleHeart, tone: CONTEXT.adeux },
  geste: { label: 'Geste', icon: Sparkles, tone: CONTEXT.priere },
  jeu: { label: 'Petit jeu', icon: Dices, tone: CONTEXT.instants },
  merci: { label: 'Merci', icon: HandHeart, tone: CONTEXT.envies },
};
const [WARM, ALLIES, DEEP, END] = ["Pour s'échauffer", 'Complices', 'Plus profond', 'Pour finir'];
type Mood = 'leger' | 'melange' | 'profond';
type Length = 'court' | 'moyen' | 'long';
// Nombre de cartes par chapitre : échauffement, complices, profond, fin.
const PLAN: Record<Length, Record<Mood, number[]>> = {
  court: { leger: [3, 2, 0, 1], melange: [2, 2, 1, 1], profond: [1, 1, 3, 1] },
  moyen: { leger: [5, 5, 0, 2], melange: [3, 4, 3, 2], profond: [2, 3, 5, 2] },
  long: { leger: [7, 9, 0, 2], melange: [4, 6, 6, 2], profond: [2, 5, 9, 2] },
};

interface Partie { cards: Carte[]; i: number; kept: string[]; first: number; at: number }
const KEY = 'bulle_soiree';
const saved = (): Partie | null => {
  try {
    const p = JSON.parse(readLocal(KEY) || 'null') as Partie | null;
    return p && Date.now() - p.at < 12 * 3600 * 1000 && p.i < p.cards.length ? p : null;
  } catch { return null; }
};

/** Les cartes d'un chapitre : celles de Bulle, et vos questions gardées au tri. */
function poolOf(chapter: string): Carte[] {
  const own = chapter === ALLIES || chapter === DEEP
    ? keptQuestions().filter((q) => (tonOf(q) === 'Profonde') === (chapter === DEEP)).map((q): Carte => ({ kind: 'question', text: q.question, chapter }))
    : [];
  return [...SOIREE.filter((c) => c.chapter === chapter), ...shuffle(own).slice(0, 12)];
}
function draw(chapter: string, n: number, used: string[] = []): Carte[] {
  const out: Carte[] = [];
  for (let k = 0; k < n; k++) {
    const left = poolOf(chapter).filter((c) => ![...used, ...out.map((x) => x.text)].includes(c.text));
    // On varie : pas deux cartes du même type à la suite quand on peut l'éviter.
    const varied = left.filter((c) => c.kind !== out[out.length - 1]?.kind);
    const from = varied.length ? varied : left;
    const text = pickFresh(`soiree-${chapter}`, from.map((c) => c.text));
    const card = from.find((c) => c.text === text);
    if (card) out.push(card);
  }
  return out;
}

/** Durée écrite dans la carte (« trente secondes ») : un minuteur est proposé. */
const secondsIn = (t: string) => (/trente secondes/.test(t) ? 30 : /deux minutes/.test(t) ? 120 : /une minute/.test(t) ? 60 : 0);

/** Une soirée à deux : un seul téléphone entre vous, une carte à la fois. */
export const Soiree: React.FC<{ onClose: () => void; onKeep?: (p: { text: string; source_id: string }) => void }> = ({ onClose, onKeep }) => {
  const [p, setP] = useState<Partie | null>(null);
  const [resume] = useState(saved);
  const [length, setLength] = useState<Length>('moyen');
  const [mood, setMood] = useState<Mood>('melange');
  const players = playersOrDefault();
  useEffect(() => { if (p) writeLocal(KEY, JSON.stringify({ ...p, at: Date.now() })); }, [p]);
  const x0 = useRef<number | null>(null);

  const start = () => {
    const plan = PLAN[length][mood];
    setP({ cards: [WARM, ALLIES, DEEP, END].flatMap((c, k) => draw(c, plan[k])), i: 0, kept: [], first: Math.random() < 0.5 ? 0 : 1, at: Date.now() });
  };

  if (!p) {
    return (
      <Screen tone={CONTEXT.adeux} onClose={onClose}>
        <div className="soiree-body">
          <h2>Une soirée à deux</h2>
          <p className="moment-text">Posez un seul téléphone entre vous. Bulle sort les cartes une à une : des questions, des gestes, des petits jeux.</p>
          <p className="soiree-label">Vous avez combien de temps ?</p>
          <div className="segmented">
            {([['court', '15 min'], ['moyen', '45 min'], ['long', 'La soirée']] as const).map(([k, l]) => <button key={k} className={length === k ? 'on' : ''} onClick={() => setLength(k)}>{l}</button>)}
          </div>
          <p className="soiree-label">Et l'envie du moment ?</p>
          <div className="segmented">
            {([['leger', 'Rire'], ['melange', 'Un peu de tout'], ['profond', 'Se parler']] as const).map(([k, l]) => <button key={k} className={mood === k ? 'on' : ''} onClick={() => setMood(k)}>{l}</button>)}
          </div>
        </div>
        <div className="moment-foot">
          <Button full size="lg" style={{ background: CONTEXT.adeux, color: 'var(--on-tone)' }} onClick={start}>Commencer la soirée</Button>
          {resume && <button className="link-btn" onClick={() => setP(resume)}>Reprendre là où vous en étiez (carte {resume.i + 1} sur {resume.cards.length})</button>}
        </div>
      </Screen>
    );
  }

  const done = p.i >= p.cards.length;
  const next = () => setP({ ...p, i: p.i + 1 });
  if (done) {
    const keep = () => {
      const lines = p.kept.map((t) => `« ${t} »`);
      onKeep?.({ text: `Notre soirée à deux.${lines.length ? `\n\nCe qu'on veut garder :\n${lines.join('\n')}` : ''}`, source_id: 'soiree' });
    };
    return (
      <Screen tone={CONTEXT.envies} onClose={onClose}>
        <Confetti n={34} />
        <div className="soiree-body">
          <h2>C'était bien, non ?</h2>
          {p.kept.length > 0 ? (
            <><p className="moment-text">Vos cartes préférées de ce soir :</p><ul className="soiree-kept">{p.kept.map((t) => <li key={t}>{t}</li>)}</ul></>
          ) : <p className="moment-text">{p.cards.length} cartes, et un peu plus de vous deux.</p>}
        </div>
        <div className="moment-foot">
          {onKeep && <Button full size="lg" style={{ background: CONTEXT.envies, color: 'var(--on-tone)' }} onClick={keep}>Garder cette soirée</Button>}
          <button className="link-btn quiet" onClick={onClose}>Terminer</button>
        </div>
      </Screen>
    );
  }

  const card = p.cards[p.i];
  const k = KINDS[card.kind] || KINDS.question;
  const Icon = k.icon;
  const a = players[(p.first + p.i) % 2];
  const b = players[(p.first + p.i + 1) % 2];
  // Jamais un « ? » tout seul au début d'une ligne.
  const text = card.text.replace(/ ([?!:;»])/g, '\u00a0$1').split('{A}').join(a).split('{B}').join(b);
  const liked = p.kept.includes(text);
  const swap = () => { const [c] = draw(card.chapter, 1, p.cards.map((x) => x.text)); if (c) setP({ ...p, cards: p.cards.map((x, n) => (n === p.i ? c : x)) }); };
  const secs = secondsIn(card.text);
  return (
    <Screen tone={k.tone} onClose={onClose} at={p.i} n={p.cards.length}>
      <div className="soiree-body"
        onTouchStart={(e) => { x0.current = e.touches[0].clientX; }}
        onTouchEnd={(e) => {
          const d = x0.current === null ? 0 : e.changedTouches[0].clientX - x0.current;
          x0.current = null;
          if (d < -60) next();
          else if (d > 60 && p.i > 0) setP({ ...p, i: p.i - 1 });
        }}>
        <p className="soiree-chapter">{card.chapter}</p>
        <article className="soiree-card" key={card.text}>
          <span className="soiree-kind"><Icon size={18} /> {k.label}</span>
          <p>{text}</p>
          {!card.text.includes('{A}') && card.kind === 'question' && <small>{a} répond en premier</small>}
          {secs > 0 && <Minuteur key={card.text} seconds={secs} />}
          <button className={`soiree-heart${liked ? ' on' : ''}`} aria-pressed={liked} aria-label="Garder cette carte" onClick={() => setP({ ...p, kept: liked ? p.kept.filter((t) => t !== text) : [...p.kept, text] })}><Heart size={24} fill={liked ? 'currentColor' : 'none'} /></button>
        </article>
      </div>
      <div className="moment-foot">
        <Button full size="lg" style={{ background: k.tone, color: 'var(--on-tone)' }} onClick={next}>{p.i + 1 === p.cards.length ? 'Terminer' : 'Carte suivante'}</Button>
        <button className="link-btn quiet" onClick={swap}>Changer cette carte</button>
      </div>
    </Screen>
  );
};

const Screen: React.FC<{ tone: string; at?: number; n?: number; onClose: () => void; children: React.ReactNode }> = ({ tone, at, n, onClose, children }) => (
  <div className="moment" role="dialog" aria-modal="true" aria-label="Une soirée à deux" style={{ ['--tint' as string]: tone }}>
    <div className="story-top">
      {n !== undefined && <div className="story-bars" aria-label={`Carte ${at! + 1} sur ${n}`}>{Array.from({ length: n }, (_, i) => <i key={i} className={i <= at! ? 'on' : ''} />)}</div>}
      <button className="icon-btn" onClick={onClose} aria-label="Fermer"><X size={24} /></button>
    </div>
    {children}
  </div>
);

const Minuteur: React.FC<{ seconds: number }> = ({ seconds }) => {
  const [end, setEnd] = useState<number | null>(null);
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    if (!end) return;
    const id = setInterval(() => {
      const l = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setLeft(l);
      if (!l) { clearInterval(id); navigator.vibrate?.(300); }
    }, 250);
    return () => clearInterval(id);
  }, [end]);
  return (
    <button className="minuteur" disabled={!!end && left > 0} onClick={() => { setLeft(seconds); setEnd(Date.now() + seconds * 1000); }}>
      <Timer size={17} /> {!end ? `Lancer ${seconds < 60 ? `${seconds} secondes` : seconds === 60 ? 'une minute' : 'deux minutes'}` : left ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : "C'est fini. Encore ?"}
    </button>
  );
};
