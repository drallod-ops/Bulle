import React, { useEffect, useState } from 'react';
import { BookOpen, Check, HandHeart, Mail, Pencil, Trash2, X } from 'lucide-react';
import { Button, Modal } from './UI';
import type { PrayerTopic } from '../types';
import { VERSETS } from '../services/adeuxContent';
import { addNouvelle, nouvellesOf, priedAt, priedWhen, removeNouvelle, setPried } from '../services/ensemble';
import { duo, readLocal, sendMot, useBulleData, writeLocal } from '../services/bulle';
import { shuffle } from '../services/random';
import { durationBetween, formatDate, stablePick, todayKey } from '../services/time';
import { usePrayerStore } from '../stores/prayerStore';
import { showNotice } from '../stores/undoStore';
import { CONTEXT } from '../theme';

const primary = { background: CONTEXT.priere, color: 'var(--on-tone)' };
export const versetDuJour = () => stablePick(VERSETS, `verset-${todayKey()}`);

/** Le verset du jour, le même sur vos deux téléphones. */
export const VersetCard: React.FC = () => {
  const { other } = duo();
  const v = versetDuJour();
  const [sent, setSent] = useState(() => readLocal('bulle_verset_envoye') === todayKey());
  if (!v) return null;
  return (
    <figure className="verset">
      <blockquote>{v.text}</blockquote>
      <figcaption>
        <span><BookOpen size={14} /> {v.ref}</span>
        <button className="link-btn" disabled={sent} onClick={() => {
          sendMot(`${v.text}\n${v.ref}`);
          writeLocal('bulle_verset_envoye', todayKey());
          setSent(true);
          showNotice(`Le verset est parti dans une enveloppe pour ${other}.`);
        }}>{sent ? <><Check size={14} /> Envoyé</> : <><Mail size={14} /> Envoyer à {other}</>}</button>
      </figcaption>
    </figure>
  );
};

/** Le geste « j'ai prié pour ça », et le signe laissé par l'autre. */
export const PrieBtn: React.FC<{ topic: PrayerTopic }> = ({ topic }) => {
  const { me } = duo();
  const today = priedWhen(priedAt(topic.id, me)) === "aujourd'hui";
  return (
    <button className={`prie-btn${today ? ' on' : ''}`} aria-pressed={today} aria-label={today ? "Tu as prié pour ça aujourd'hui" : "J'ai prié pour ça"}
      onClick={() => { if (!today) { setPried([topic.id]); showNotice("C'est confié.", undefined, undefined, 2000); } }}>
      <HandHeart size={21} />
    </button>
  );
};
export const PrieSigne: React.FC<{ topic: PrayerTopic }> = ({ topic }) => {
  const { other } = duo();
  const w = priedWhen(priedAt(topic.id, other));
  return w ? <span className="prie-signe">{other} a prié pour ça {w}</span> : null;
};

/** Un sujet en grand : le porter, donner des nouvelles, dire qu'il est exaucé. */
export const SujetSheet: React.FC<{ topic: PrayerTopic; onClose: () => void; onAnswer: (t: PrayerTopic) => void; onRemove: (t: PrayerTopic) => void; onArchive: (t: PrayerTopic) => void; onKeep?: (t: PrayerTopic) => void }> = ({ topic, onClose, onAnswer, onRemove, onArchive, onKeep }) => {
  useBulleData();
  const { me, other } = duo();
  const updateTitle = usePrayerStore((s) => s.updateTitle);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(topic.title);
  const [news, setNews] = useState('');
  const list = nouvellesOf(topic.id);
  const carried = topic.category === 'toport';
  const mine = priedWhen(priedAt(topic.id, me)) === "aujourd'hui";
  const add = () => { if (news.trim()) { addNouvelle(topic.id, news); setNews(''); } };
  return (
    <Modal isOpen onClose={onClose} title={carried ? 'Entre ses mains' : 'Reconnaissance'}>
      <div className="stack">
        {editing ? (
          <div className="row">
            <input className="field grow" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus aria-label="Sujet" />
            <Button style={primary} disabled={!title.trim()} onClick={() => { updateTitle(topic.id, title.trim()); setEditing(false); }}>OK</Button>
          </div>
        ) : <p className="envie-title">{topic.title}</p>}
        <p className="muted">
          {carried ? `Porté depuis ${durationBetween(topic.created_at, new Date().toISOString())}` : topic.answered_at ? `Exaucé le ${formatDate(topic.answered_at)}` : 'Merci'}
          {topic.author ? `, confié par ${topic.author === me ? 'toi' : topic.author}` : ''}.
          <PrieSigne topic={topic} />
        </p>
        {carried && <Button full variant={mine ? 'secondary' : 'primary'} style={mine ? undefined : primary} disabled={mine} onClick={() => setPried([topic.id])}>{mine ? "Tu as prié pour ça aujourd'hui" : "J'ai prié pour ça"}</Button>}

        <section className="stack-sm">
          <h3 className="section-title">Des nouvelles</h3>
          {!list.length && <p className="muted">Un coup de fil, un résultat, un petit mieux… Note-le ici, {other} le verra et vous prierez avec.</p>}
          {list.map((n) => (
            <div key={n.id} className="nouvelle">
              <p>{n.t}<small>{n.by === me ? 'Toi' : n.by}, le {formatDate(n.at, false)}</small></p>
              {n.by === me && <button className="icon-btn" aria-label="Retirer cette nouvelle" onClick={() => removeNouvelle(n)}><X size={16} /></button>}
            </div>
          ))}
          <form className="row" onSubmit={(e) => { e.preventDefault(); add(); }}>
            <input className="field grow" placeholder="Où en est-on ?" value={news} onChange={(e) => setNews(e.target.value)} enterKeyHint="done" />
            <Button size="sm" variant="secondary" disabled={!news.trim()} onClick={add}>Ajouter</Button>
          </form>
        </section>

        {carried
          ? <Button full variant="secondary" onClick={() => { onClose(); onAnswer(topic); }} style={{ border: `1.5px solid ${CONTEXT.priere}` }}>C'est exaucé</Button>
          : <div className="row">{onKeep && <Button full style={primary} onClick={() => { onClose(); onKeep(topic); }}>Garder un instant</Button>}<Button full variant="secondary" onClick={() => { onClose(); onArchive(topic); }}>Ranger</Button></div>}
        <div className="row" style={{ justifyContent: 'center', gap: 20 }}>
          <button className="link-btn quiet" onClick={() => { setTitle(topic.title); setEditing(true); }}><Pencil size={14} style={{ verticalAlign: -2, marginRight: 5 }} />Renommer</button>
          <button className="link-btn quiet" onClick={() => { onClose(); onRemove(topic); }}><Trash2 size={14} style={{ verticalAlign: -2, marginRight: 5 }} />Supprimer</button>
        </div>
      </div>
    </Modal>
  );
};

type Etape = { k: 'debut' } | { k: 'merci' | 'sujet'; t: PrayerTopic } | { k: 'silence' } | { k: 'amen' };

/** Un temps de prière guidé : une parole, les mercis, les sujets, un silence. Seul ou à deux. */
export const TempsDePriere: React.FC<{ topics: PrayerTopic[]; onAnswer: (t: PrayerTopic) => void; onClose: () => void }> = ({ topics, onAnswer, onClose }) => {
  const [steps] = useState<Etape[]>(() => [
    { k: 'debut' },
    ...shuffle(topics.filter((t) => t.category !== 'toport')).map((t): Etape => ({ k: 'merci', t })),
    ...shuffle(topics.filter((t) => t.category === 'toport')).map((t): Etape => ({ k: 'sujet', t })),
    { k: 'silence' }, { k: 'amen' },
  ]);
  const [i, setI] = useState(0);
  const step = steps[i];
  const v = versetDuJour();
  const next = () => {
    if (step.k === 'sujet') setPried([step.t.id]);
    setI(i + 1);
  };
  const news = 't' in step ? nouvellesOf(step.t.id)[0] : undefined;

  return (
    <div className="pray-screen" role="dialog" aria-modal="true" aria-label="Un temps de prière">
      <div className="story-top" style={{ padding: 0 }}>
        <div className="story-bars" aria-label={`${i + 1} sur ${steps.length}`}>{steps.map((_, n) => <i key={n} className={n <= i ? 'on' : ''} />)}</div>
        <button className="icon-btn" onClick={onClose} aria-label="Fermer"><X size={24} /></button>
      </div>
      <div className="pray-center" key={i}>
        {step.k === 'debut' && <><p className="pray-kind">Pour commencer</p><p className="pray-title verse-big">{v?.text}</p><p className="pray-sub">{v?.ref}</p></>}
        {step.k === 'merci' && <><p className="pray-kind">Merci pour</p><p className="pray-title">{step.t.title}</p>{step.t.answered_at && step.t.created_at < step.t.answered_at && <p className="pray-sub">Porté pendant {durationBetween(step.t.created_at, step.t.answered_at)}</p>}</>}
        {step.k === 'sujet' && (
          <>
            <p className="pray-kind">Nous te confions</p><p className="pray-title">{step.t.title}</p>
            {step.t.description && <p className="pray-sub">{step.t.description}</p>}
            {news ? <p className="pray-sub">Aux dernières nouvelles : {news.t}</p> : <p className="pray-sub">Porté depuis {durationBetween(step.t.created_at, new Date().toISOString())}</p>}
          </>
        )}
        {step.k === 'silence' && <Souffle />}
        {step.k === 'amen' && <><p className="pray-title">Amen.</p><p className="pray-sub">Merci d'avoir pris ce temps.</p></>}
      </div>
      <div className="pray-actions">
        {step.k === 'sujet' && <Button variant="secondary" full onClick={() => { onAnswer(step.t); setI(i + 1); }}>Exaucé</Button>}
        <Button full onClick={step.k === 'amen' ? onClose : next}>{step.k === 'debut' ? 'Commencer' : step.k === 'amen' ? 'Terminer' : step.k === 'silence' ? 'Conclure' : 'Suivant'}</Button>
      </div>
    </div>
  );
};

/** Une bulle qui respire, pour un instant de silence. */
const Souffle: React.FC = () => {
  const [inhale, setInhale] = useState(true);
  useEffect(() => {
    const id = setInterval(() => setInhale((x) => !x), 4500);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="souffle">
      <span aria-hidden="true" />
      <p className="pray-title" style={{ fontSize: 26 }}>Un instant de silence</p>
      <p className="pray-sub" key={String(inhale)}>{inhale ? 'Inspire…' : 'Expire…'}</p>
    </div>
  );
};
