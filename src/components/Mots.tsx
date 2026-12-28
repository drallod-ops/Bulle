import React, { useState } from 'react';
import { Heart, Laugh, HandHeart, Send, X, Clock, type LucideIcon } from 'lucide-react';
import { Button, Modal } from './UI';
import { CONTEXT } from '../theme';
import { showUndo } from '../stores/undoStore';
import { allMots, dayLabel, duo, readMot, removeMot, sendMot, useBulleData, type Mot, type MotWhen, type Reaction } from '../services/bulle';
import { todayKey } from '../services/time';

const REACTIONS: { id: Reaction; label: string; Icon: LucideIcon }[] = [
  { id: 'coeur', label: "J'adore", Icon: Heart },
  { id: 'rire', label: 'Je souris', Icon: Laugh },
  { id: 'merci', label: 'Merci', Icon: HandHeart },
];
const ReactionIcon: React.FC<{ r: Reaction }> = ({ r }) => {
  const x = REACTIONS.find((k) => k.id === r);
  return x ? <span className="mot-react" title={x.label}><x.Icon size={13} /></span> : null;
};

/** Écrire un mot : maintenant, ou glissé pour ce soir ou demain matin. */
export const MotComposer: React.FC<{ onSent: () => void; autoFocus?: boolean; sendLabel?: string; /** Pour garder le texte si on quitte cet écran puis qu'on y revient. */ brouillon?: { text: string } }> = ({ onSent, autoFocus, sendLabel = 'Envoyer', brouillon }) => {
  const { other } = duo();
  const [text, setTextState] = useState(brouillon?.text || '');
  const setText = (t: string) => { setTextState(t); if (brouillon) brouillon.text = t; };
  const [when, setWhen] = useState<MotWhen>('maintenant');
  const choices: [MotWhen, string][] = [
    ['maintenant', 'Tout de suite'],
    ...(new Date().getHours() < 19 ? [['soir', 'Ce soir, 20 h'] as [MotWhen, string]] : []),
    ['matin', 'Au réveil, 7 h'],
  ];
  const send = () => {
    if (!text.trim()) return;
    sendMot(text, when);
    showUndo(when === 'maintenant' ? `Mot envoyé à ${other}.` : `${other} le découvrira ${when === 'soir' ? 'ce soir' : 'au réveil'}.`);
    setText('');
    onSent();
  };
  return (
    <div className="stack-sm">
      <textarea className="field" rows={3} maxLength={600} autoFocus={autoFocus} placeholder={`Un petit mot pour ${other}…`} value={text} onChange={(e) => setText(e.target.value)} aria-label={`Petit mot pour ${other}`} />
      <div className="segmented" role="group" aria-label="Quand le remettre">
        {choices.map(([id, label]) => <button key={id} className={when === id ? 'on' : ''} aria-pressed={when === id} onClick={() => setWhen(id)}>{label}</button>)}
      </div>
      <Button full disabled={!text.trim()} onClick={send} style={text.trim() ? { background: CONTEXT.adeux, color: 'var(--on-tone)' } : undefined}>
        <Send size={15} style={{ verticalAlign: -2, marginRight: 8 }} />{sendLabel}
      </Button>
    </div>
  );
};

/** Écrire un mot et relire les anciens. */
export const MotsModal: React.FC<{ isOpen: boolean; onClose: () => void; onRead: (m: Mot) => void }> = ({ isOpen, onClose, onRead }) => {
  useBulleData();
  const { me, other } = duo();
  const [all, setAll] = useState(false);
  if (!isOpen) return null;
  const mots = allMots();
  const now = new Date().toISOString();
  return (
    <Modal isOpen onClose={onClose} title="Nos petits mots">
      <div className="stack">
        <MotComposer onSent={() => undefined} />
        {!mots.length && <p className="empty">Vos mots seront gardés ici, pour les relire quand vous voulez.</p>}
        <div className="stack-sm">
          {(all ? mots : mots.slice(0, 12)).map((m) => {
            const mine = m.from === me;
            const sealed = !mine && !m.readAt;
            const waiting = mine && m.open > now;
            return (
              <div key={m.id} className={`mot-line${mine ? ' mine' : ''}`}>
                {sealed ? (
                  <button className="mot-bubble sealed" onClick={() => onRead(m)}>Un mot de {other} à ouvrir</button>
                ) : (
                  <div className="mot-bubble">{m.text}{m.reaction && <ReactionIcon r={m.reaction} />}</div>
                )}
                <span className="mot-meta">
                  {waiting && <Clock size={11} />}
                  {waiting ? `S'ouvrira ${todayKey(new Date(m.open)) === todayKey() ? "aujourd'hui" : 'demain'} à ${new Date(m.open).getHours()} h` : dayLabel(todayKey(new Date(m.open)))}
                  {mine && !waiting && (m.readAt ? ' · Lu' : ' · Pas encore lu')}
                  {mine && !m.readAt && <button className="link-btn quiet" onClick={() => removeMot(m)}>Reprendre</button>}
                </span>
              </div>
            );
          })}
        </div>
        {!all && mots.length > 12 && <button className="link-btn quiet" onClick={() => setAll(true)}>Voir les {mots.length} mots</button>}
      </div>
    </Modal>
  );
};

/** L'enveloppe reçue, en plein écran : on la touche, elle s'ouvre. */
export const MotReader: React.FC<{ mot: Mot | null; onClose: () => void; onReply: () => void }> = ({ mot, onClose, onReply }) => {
  const [open, setOpen] = useState(false);
  const [reaction, setReaction] = useState<Reaction | undefined>();
  React.useEffect(() => { setOpen(false); setReaction(undefined); }, [mot?.id]);
  if (!mot) return null;
  const openIt = () => { setOpen(true); readMot(mot); };
  const react = (r: Reaction) => { setReaction(r); readMot({ ...mot, readAt: mot.readAt || new Date().toISOString() }, r); };
  return (
    <div className="mot-screen" role="dialog" aria-modal="true" aria-label={`Un mot de ${mot.from}`}>
      <button className="icon-btn mot-close" onClick={onClose} aria-label="Fermer"><X size={24} /></button>
      {!open ? (
        <button className="mot-envelope" onClick={openIt}>
          <Envelope />
          <strong>Un mot de {mot.from}</strong>
          <span>Touche pour l'ouvrir</span>
        </button>
      ) : (
        <div className="mot-letter">
          <p className={mot.text.length > 160 ? 'long' : ''}>{mot.text}</p>
          <span className="mot-sign">{mot.from}</span>
          <div className="mot-reacts">
            {REACTIONS.map(({ id, label, Icon }) => (
              <button key={id} className={reaction === id ? 'on' : ''} aria-pressed={reaction === id} onClick={() => react(id)}><Icon size={20} />{label}</button>
            ))}
          </div>
          <div className="row">
            <Button full variant="secondary" onClick={onClose}>Fermer</Button>
            <Button full style={{ background: CONTEXT.adeux, color: 'var(--on-tone)' }} onClick={onReply}>Répondre</Button>
          </div>
        </div>
      )}
    </div>
  );
};

export const Envelope: React.FC<{ size?: number }> = ({ size = 148 }) => (
  <svg width={size} height={size * 0.7} viewBox="0 0 148 104" aria-hidden="true">
    <rect x="2" y="2" width="144" height="100" rx="12" fill="var(--surface)" stroke="var(--border)" strokeWidth="2" />
    <path d="M4 98 L58 50 M144 98 L90 50" stroke="var(--border)" strokeWidth="2" fill="none" />
    <path d="M5 8 L66 58 Q74 64 82 58 L143 8" fill="var(--paper2)" stroke="var(--border)" strokeWidth="2" strokeLinejoin="round" />
    <circle cx="74" cy="58" r="15" fill="var(--rust)" />
    <path d="M74 66 c-9-6-9-14-4.500-14 c2.500 0 4 2 4.500 3 c.5-1 2-3 4.500-3 c4.500 0 4.500 8-4.500 14z" fill="#FBF6EE" />
  </svg>
);
