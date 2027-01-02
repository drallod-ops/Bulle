import { useEcranAllume } from '../services/ecranAllume';
import React, { useEffect, useState } from 'react';
import { ChevronLeft, Heart, HandHeart, MessageCircleHeart, Dices, Sparkles, Timer, X, Split, Image as ImageIcon, EyeOff, ListChecks, type LucideIcon } from 'lucide-react';
import { Button } from './UI';
import { Confetti } from './Fete';
import { CHAPITRES, type Carte, type CarteKind } from '../services/adeuxContent';
import { CARTE_LABELS, cartesToSort, keptCartes } from '../services/cartes';
import { memoryPhotos } from '../services/album';
import { useMemoryStore } from '../stores/memoryStore';
import { showNotice } from '../stores/undoStore';
import { keptQuestions, tonOf } from '../services/questionBank';
import { playersOrDefault } from '../services/settings';
import { pickFresh, shuffle } from '../services/random';
import { readLocal, thumb, writeLocal } from '../services/bulle';
import { config } from '../services/api';
import { useTape } from '../services/tape';
import { CONTEXT } from '../theme';

const KINDS: Record<CarteKind, { icon: LucideIcon; tone: string }> = {
  question: { icon: MessageCircleHeart, tone: CONTEXT.adeux },
  geste: { icon: Sparkles, tone: CONTEXT.priere },
  jeu: { icon: Dices, tone: CONTEXT.instants },
  merci: { icon: HandHeart, tone: CONTEXT.envies },
  choix: { icon: Split, tone: CONTEXT.envies },
  photo: { icon: ImageIcon, tone: CONTEXT.instants },
  secret: { icon: EyeOff, tone: CONTEXT.priere },
};
const [, ALLIES, DEEP, END] = CHAPITRES;
/** En dessous, une soirée serait trop courte : on propose d'abord de trier. */
const MIN = 6;
type Mood = 'leger' | 'melange' | 'profond';
type Length = 'court' | 'moyen' | 'long';
// Nombre de cartes par chapitre : échauffement, complices, profond, fin.
const PLAN: Record<Length, Record<Mood, number[]>> = {
  court: { leger: [3, 2, 0, 1], melange: [2, 2, 1, 1], profond: [1, 1, 3, 1] },
  moyen: { leger: [5, 5, 0, 2], melange: [3, 4, 3, 2], profond: [2, 3, 5, 2] },
  long: { leger: [7, 9, 0, 2], melange: [4, 6, 6, 2], profond: [2, 5, 9, 2] },
};

interface Partie { cards: Carte[]; i: number; kept: string[]; first: number; at: number; /** Missions secrètes données pendant la soirée. */ missions?: { who: string; text: string }[] }
const KEY = 'bulle_soiree';
const saved = (): Partie | null => {
  try {
    const p = JSON.parse(readLocal(KEY) || 'null') as Partie | null;
    return p && Date.now() - p.at < 12 * 3600 * 1000 && p.i < p.cards.length ? p : null;
  } catch { return null; }
};

const photos = () => useMemoryStore.getState().memories.flatMap((m) => memoryPhotos(m).slice(0, 3));

/** Les cartes d'un chapitre : seulement ce que vous avez gardé au tri (cartes et questions). */
function poolOf(chapter: string): Carte[] {
  const own = chapter === ALLIES || chapter === DEEP
    ? keptQuestions().filter((q) => (tonOf(q) === 'Profonde') === (chapter === DEEP)).map((q): Carte => ({ kind: 'question', text: q.question, chapter }))
    : [];
  const withPhoto = photos().length > 0;
  return [...keptCartes().filter((c) => c.chapter === chapter && (c.kind !== 'photo' || withPhoto)).map(({ kind, text }) => ({ kind, text, chapter })), ...shuffle(own).slice(0, 12)];
}
function draw(chapter: string, n: number, used: Carte[] = []): Carte[] {
  const out: Carte[] = [];
  for (let k = 0; k < n; k++) {
    const seen = [...used, ...out];
    // Deux missions secrètes par soirée au plus : une chacun.
    const left = poolOf(chapter).filter((c) => !seen.some((x) => x.text === c.text) && (c.kind !== 'secret' || seen.filter((x) => x.kind === 'secret').length < 2));
    // On varie : pas deux cartes du même type à la suite quand on peut l'éviter.
    const varied = left.filter((c) => c.kind !== out[out.length - 1]?.kind);
    const from = varied.length ? varied : left;
    const text = pickFresh(`soiree-${chapter}`, from.map((c) => c.text));
    const card = from.find((c) => c.text === text);
    if (!card) break;
    out.push(card.kind === 'photo' ? { ...card, photo: shuffle(photos().filter((p) => !seen.some((x) => x.photo === p)))[0] || shuffle(photos())[0] } : card);
  }
  return out;
}
/** Une soirée : le plan prévu ; s'il manque des cartes dans un chapitre, les autres complètent. */
function compose(plan: number[]): Carte[] {
  const cards: Carte[] = [];
  CHAPITRES.forEach((c, k) => cards.push(...draw(c, plan[k], cards)));
  const total = plan.reduce((a, b) => a + b, 0);
  // La fin reste une fin, et « Rire » n'ajoute rien de profond tant qu'il reste autre chose.
  const order = CHAPITRES.filter((c) => c !== END).sort((a, b) => plan[CHAPITRES.indexOf(b)] - plan[CHAPITRES.indexOf(a)]);
  for (const c of order) if (cards.length < total) cards.push(...draw(c, total - cards.length, cards));
  return CHAPITRES.flatMap((c) => cards.filter((x) => x.chapter === c));
}

/** Durée écrite dans la carte (« trente secondes ») : un minuteur est proposé. */
const secondsIn = (t: string) => (/trente secondes/.test(t) ? 30 : /deux minutes/.test(t) ? 120 : /une minute/.test(t) ? 60 : 0);

/** Une soirée à deux : un seul téléphone entre vous, une carte à la fois. */
export const Soiree: React.FC<{ onClose: () => void; onKeep?: (p: { text: string; source_id: string }) => void; /** Ouvre le tri des cartes. */ onTrier: () => void }> = ({ onClose, onKeep, onTrier }) => {
  const [p, setP] = useState<Partie | null>(null);
  const [resume] = useState(saved);
  const [length, setLength] = useState<Length>('moyen');
  const [mood, setMood] = useState<Mood>('melange');
  const players = playersOrDefault();
  useEcranAllume();
  useEffect(() => { if (p) writeLocal(KEY, JSON.stringify({ ...p, at: Date.now() })); }, [p]);
  const [shown, setShown] = useState(-1); // mission secrète découverte (numéro de carte)

  const next = () => { if (p && p.i < p.cards.length) { setShown(-1); setP({ ...p, i: p.i + 1 }); } };
  const back = () => { if (p && p.i > 0) { setShown(-1); setP({ ...p, i: p.i - 1 }); } };
  const tape = useTape(back, next);

  const start = () => {
    const plan = PLAN[length][mood];
    setP({ cards: compose(plan), i: 0, kept: [], first: Math.random() < 0.5 ? 0 : 1, at: Date.now() });
  };

  if (!p) {
    const ready = CHAPITRES.reduce((n, c) => n + poolOf(c).length, 0);
    const left = cartesToSort(config.me()).length;
    if (ready < MIN) {
      return (
        <Screen tone={CONTEXT.adeux} onClose={onClose}>
          <div className="soiree-body">
            <h2>Une soirée à deux</h2>
            <p className="moment-text">Des questions, des gestes, des petits jeux, des missions secrètes… Vous choisissez d'abord les cartes qui vous plaisent, et vos soirées ne piochent que dedans.</p>
            <p className="moment-text">{left ? `${left} cartes vous attendent. Dès que vous en avez gardé une dizaine, c'est parti.` : 'Ajoutez quelques cartes à votre goût pour commencer.'}</p>
          </div>
          <div className="moment-foot"><Button full size="lg" style={{ background: CONTEXT.adeux, color: 'var(--on-tone)' }} onClick={onTrier}>Choisir nos cartes</Button></div>
        </Screen>
      );
    }
    return (
      <Screen tone={CONTEXT.adeux} onClose={onClose}>
        <div className="soiree-body">
          <h2>Une soirée à deux</h2>
          <p className="moment-text">Posez un seul téléphone entre vous. Bulle sort une à une les cartes que vous avez gardées.</p>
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
          <button className="link-btn quiet" onClick={onTrier}><ListChecks size={16} style={{ verticalAlign: -3, marginRight: 6 }} />{left ? `Choisir d'autres cartes (${left} à trier)` : 'Voir et ajouter des cartes'}</button>
        </div>
      </Screen>
    );
  }

  const done = p.i >= p.cards.length;
  const missions = p.missions || [];
  if (done) {
    const keep = () => {
      const lines = p.kept.map((t) => `« ${t} »`);
      onKeep?.({ text: `Notre soirée à deux.${lines.length ? `\n\nCe qu'on veut garder :\n${lines.join('\n')}` : ''}`, source_id: 'soiree' });
    };
    return (
      <Screen tone={CONTEXT.envies} onClose={onClose} onBack={back}>
        <Confetti n={34} />
        <div className="soiree-body" {...tape}>
          <h2>C'était bien, non ?</h2>
          {p.kept.length > 0 ? (
            <><p className="moment-text">Vos cartes préférées de ce soir :</p><ul className="soiree-kept">{p.kept.map((t) => <li key={t}>{t}</li>)}</ul></>
          ) : <p className="moment-text">{p.cards.length} cartes, et un peu plus de vous deux.</p>}
          {missions.length > 0 && (
            <><p className="moment-text">Au fait, il y avait {missions.length > 1 ? 'des missions secrètes' : 'une mission secrète'} :</p>
              <ul className="soiree-kept">{missions.map((m) => <li key={m.text}><strong>{m.who}</strong> : {m.text}</li>)}</ul></>
          )}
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
  const secret = card.kind === 'secret';
  const hidden = secret && shown !== p.i;
  const reveal = () => { setShown(p.i); if (!missions.some((m) => m.text === text)) setP({ ...p, missions: [...missions, { who: a, text }] }); };
  const swap = () => { const [c] = draw(card.chapter, 1, p.cards); if (!c) showNotice('Plus d\'autre carte ici. Gardez-en de nouvelles dans le tri.'); else setP({ ...p, cards: p.cards.map((x, n) => (n === p.i ? c : x)) }); };
  const secs = secondsIn(card.text);
  return (
    <Screen tone={k.tone} onClose={onClose} onBack={p.i > 0 ? back : undefined} at={p.i} n={p.cards.length}>
      <div className="soiree-body" {...tape}>
        <p className="soiree-chapter">{card.chapter}</p>
        <article className="soiree-card" key={card.text}>
          <span className="soiree-kind"><Icon size={18} /> {CARTE_LABELS[card.kind] || 'Question'}</span>
          {card.photo && <img className="soiree-photo" src={thumb(card.photo)} alt="" onError={(e) => { e.currentTarget.style.display = 'none'; }} />}
          {hidden ? (
            <><p>Une mission pour {a}</p><small>{b}, ferme les yeux !</small><button className="minuteur" onClick={reveal}>Voir ma mission</button></>
          ) : <p>{text}</p>}
          {secret && !hidden && <small>N'en dis rien. {b} la découvrira à la fin.</small>}
          {card.kind === 'choix' && <small>À trois, répondez en même temps. Puis dites pourquoi.</small>}
          {!card.text.includes('{A}') && card.kind === 'question' && <small>{a} répond en premier</small>}
          {secs > 0 && !hidden && <Minuteur key={card.text} seconds={secs} />}
          {!secret && <button className={`soiree-heart${liked ? ' on' : ''}`} aria-pressed={liked} aria-label="Garder cette carte" onClick={() => setP({ ...p, kept: liked ? p.kept.filter((t) => t !== text) : [...p.kept, text] })}><Heart size={24} fill={liked ? 'currentColor' : 'none'} /></button>}
        </article>
      </div>
      <div className="moment-foot">
        <Button full size="lg" style={{ background: k.tone, color: 'var(--on-tone)' }} onClick={next}>{secret && !hidden ? "C'est lu, je cache" : p.i + 1 === p.cards.length ? 'Terminer' : 'Carte suivante'}</Button>
        <button className="link-btn quiet" onClick={swap}>Changer cette carte</button>
      </div>
    </Screen>
  );
};

const Screen: React.FC<{ tone: string; at?: number; n?: number; onClose: () => void; onBack?: () => void; children: React.ReactNode }> = ({ tone, at, n, onClose, onBack, children }) => (
  <div className="moment" role="dialog" aria-modal="true" aria-label="Une soirée à deux" style={{ ['--tint' as string]: tone }}>
    <div className="story-top">
      {onBack && <button className="icon-btn" onClick={onBack} aria-label="Revenir"><ChevronLeft size={24} /></button>}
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
