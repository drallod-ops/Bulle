import React, { useState } from 'react';
import { BellRing, Check, Heart, Pencil, Trash2, X } from 'lucide-react';
import { Button, Modal } from './UI';
import { Confetti } from './Fete';
import type { BucketItem } from '../types';
import { duo, setWants, useBulleData, wants } from '../services/bulle';
import { etapesOf, newEtape, setEtapes } from '../services/ensemble';
import { useBucketStore } from '../stores/bucketStore';
import { showUndo } from '../stores/undoStore';
import { formatDate, todayKey } from '../services/time';
import { CONTEXT } from '../theme';

const primary = { background: CONTEXT.envies, color: 'var(--on-tone)' };

/** Échéance facultative. Un rappel arrive sur vos deux téléphones 3 jours avant. */
export const DueField: React.FC<{ value: string; onChange: (v: string) => void }> = ({ value, onChange }) => (
  <div className="stack-sm">
    <label className="muted small" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <BellRing size={14} /> Pour quand ? (facultatif)
    </label>
    <div className="row">
      <input className="field grow" type="date" value={value} min={todayKey()} onChange={(e) => onChange(e.target.value)} />
      {value && <button className="link-btn quiet" onClick={() => onChange('')}>Retirer</button>}
    </div>
    {value && <p className="muted small" style={{ margin: 0 }}>Rappel 3 jours avant, sur vos deux téléphones.</p>}
  </div>
);

/** Une envie en grand : qui en a envie, pour quand, et les petites étapes pour y arriver. */
export const EnvieSheet: React.FC<{ item: BucketItem; onClose: () => void; onDone: (i: BucketItem) => void; onRemove: (i: BucketItem) => void }> = ({ item, onClose, onDone, onRemove }) => {
  useBulleData();
  const { me, other } = duo();
  const { updateTitle, restoreItem } = useBucketStore();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(item.title);
  const [step, setStep] = useState('');
  const etapes = etapesOf(item.id);
  const left = etapes.filter((e) => !e.d).length;
  const mine = !!wants(item, me);
  const theirs = wants(item, other);
  const addStep = () => { if (step.trim()) { setEtapes(item.id, [...etapes, newEtape(step)]); setStep(''); } };

  return (
    <Modal isOpen onClose={onClose} title={editing ? "Modifier l'envie" : 'Une envie'}>
      <div className="stack">
        {editing ? (
          <div className="row">
            <input className="field grow" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus aria-label="Envie" />
            <Button disabled={!title.trim()} onClick={() => { updateTitle(item.id, title.trim(), item.due_date || null); setEditing(false); }} style={primary}>OK</Button>
          </div>
        ) : <p className="envie-title">{item.title}</p>}

        <button className={`envie-duo${mine && theirs ? ' both' : ''}`} aria-pressed={mine} onClick={() => { setWants(item, !mine); if (!mine && theirs) showUndo('Vous en avez envie tous les deux !'); }}>
          <Heart size={22} fill={mine ? 'currentColor' : 'none'} />
          <span>{mine && theirs ? 'Vous en avez envie tous les deux' : mine ? (theirs === false ? `Tu en as envie, ${other} un peu moins` : `Tu en as envie. Et ${other} ?`) : theirs ? `${other} en a très envie. Et toi ?` : "Dire que j'en ai envie"}</span>
        </button>

        <div className="segmented">
          {([['ce_soir', 'Bientôt'], ['plus_tard', 'Un jour']] as const).map(([k, l]) => (
            <button key={k} className={item.timing === k ? 'on' : ''} onClick={() => restoreItem({ ...item, timing: k })}>{l}</button>
          ))}
        </div>
        <DueField value={item.due_date || ''} onChange={(v) => updateTitle(item.id, item.title, v || null)} />

        <section className="stack-sm">
          <h3 className="section-title">Pour y arriver{etapes.length > 0 && <span className="muted small" style={{ marginLeft: 8, fontWeight: 500 }}>{left ? `encore ${left} étape${left > 1 ? 's' : ''}` : 'tout est prêt !'}</span>}</h3>
          {!etapes.length && <p className="muted">Réserver, demander, acheter… Les petites étapes font avancer les grandes envies.</p>}
          {etapes.map((e) => (
            <div key={e.id} className={`etape${e.d ? ' fait' : ''}`}>
              <button className={`check${e.d ? ' done' : ''}`} style={{ borderColor: CONTEXT.envies, background: e.d ? CONTEXT.envies : undefined }} aria-pressed={!!e.d} aria-label={e.t}
                onClick={() => setEtapes(item.id, etapes.map((x) => (x.id === e.id ? { ...x, d: !x.d } : x)))}>{e.d && <Check size={13} />}</button>
              <span>{e.t}</span>
              <button className="icon-btn" aria-label={`Retirer « ${e.t} »`} onClick={() => setEtapes(item.id, etapes.filter((x) => x.id !== e.id))}><X size={16} /></button>
            </div>
          ))}
          <form className="row" onSubmit={(e) => { e.preventDefault(); addStep(); }}>
            <input className="field grow" placeholder="Une petite étape" value={step} onChange={(e) => setStep(e.target.value)} enterKeyHint="done" />
            <Button size="sm" variant="secondary" disabled={!step.trim()} onClick={addStep}>Ajouter</Button>
          </form>
        </section>

        <Button full size="lg" style={primary} onClick={() => { onClose(); onDone(item); }}>C'est fait !</Button>
        <div className="row" style={{ justifyContent: 'center', gap: 20 }}>
          <button className="link-btn quiet" onClick={() => { setTitle(item.title); setEditing(true); }}><Pencil size={14} style={{ verticalAlign: -2, marginRight: 5 }} />Renommer</button>
          <button className="link-btn quiet" onClick={() => { onClose(); onRemove(item); }}><Trash2 size={14} style={{ verticalAlign: -2, marginRight: 5 }} />Supprimer</button>
        </div>
        {item.author && <p className="muted small center">Idée de {item.author}, le {formatDate(item.created_at)}</p>}
      </div>
    </Modal>
  );
};

/** Une envie vient de se réaliser : on fête ça, et on la garde en souvenir. */
export const EnvieFete: React.FC<{ item: BucketItem; onKeep?: () => void; onUndo: () => void; onClose: () => void }> = ({ item, onKeep, onUndo, onClose }) => (
  <Modal isOpen onClose={onClose}>
    <div className="stack fin">
      <Confetti n={34} />
      <p className="fin-title">Vous l'avez fait !</p>
      <p className="envie-title center">{item.title}</p>
      {onKeep && <Button full size="lg" style={primary} onClick={onKeep}>Garder cet instant</Button>}
      <div className="row">
        <button className="link-btn quiet grow" onClick={onUndo}>Oups, pas encore</button>
        <button className="link-btn quiet grow" onClick={onClose}>Plus tard</button>
      </div>
    </div>
  </Modal>
);
