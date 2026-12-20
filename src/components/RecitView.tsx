import React, { useState } from 'react';
import { Star, MapPin } from 'lucide-react';
import { Button } from './UI';
import type { Memory, Voice } from '../types';
import { memoryPhotos } from '../services/album';
import { config } from '../services/api';
import { playersOrDefault } from '../services/settings';
import { formatDate } from '../services/time';
import { T, CONTEXT, SOURCE_COLORS, SOURCE_LINK_LABELS } from '../theme';

/** Photo retirée de l'album entre-temps : on masque la case plutôt qu'une image cassée. */
const hideBroken = (e: React.SyntheticEvent<HTMLImageElement>) => { e.currentTarget.style.visibility = 'hidden'; };

/** Pastille de prénom : une couleur stable par personne. */
export const NameChip: React.FC<{ name?: string }> = ({ name }) => {
  if (!name) return null;
  const idx = playersOrDefault().indexOf(name);
  const tone = idx === 1 ? CONTEXT.priere : CONTEXT.instants;
  return (
    <span style={{
      alignSelf: 'flex-start', fontSize: 12, fontWeight: 700, padding: '3px 9px', borderRadius: 999,
      color: tone, background: `color-mix(in srgb, ${tone} 14%, transparent)`,
    }}>
      {name}
    </span>
  );
};

/** Lecture d'un moment ou d'un récit, avec la version de l'autre en dessous. */
export const RecitView: React.FC<{ memory: Memory; onToggleFavorite: () => void; onSaveVoices: (voices: Voice[]) => void }> = ({
  memory, onToggleFavorite, onSaveVoices,
}) => {
  const me = config.me();
  const photos = memoryPhotos(memory);
  const voices = Array.isArray(memory.voices) ? memory.voices : [];
  const myVoice = voices.find((v) => v.author === me);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(myVoice?.text || '');
  const isAuthor = !memory.author || memory.author === me;

  const save = () => {
    const text = draft.trim();
    const rest = voices.filter((v) => v.author !== me);
    onSaveVoices(text ? [...rest, { author: me, text, at: new Date().toISOString() }] : rest);
    setEditing(false);
  };

  return (
    <div className="stack">
      {photos.length > 0 && (
        <div style={{ display: 'flex', gap: 6, overflowX: 'auto', scrollSnapType: 'x mandatory', margin: '0 -4px', padding: '0 4px' }}>
          {photos.map((url) => (
            <img key={url} src={url} alt="" loading="lazy" onError={hideBroken} style={{
              flex: photos.length === 1 ? '1 0 100%' : '0 0 85%', height: 260, objectFit: 'cover', borderRadius: 'var(--radius-md)', scrollSnapAlign: 'center',
            }} />
          ))}
        </div>
      )}

      <div className="stack-sm">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
          <p className="muted small" style={{ margin: 0 }}>
            {memory.poetic || formatDate(memory.date)}
            {memory.location && <><MapPin size={12} style={{ verticalAlign: -1, margin: '0 2px 0 8px' }} />{memory.location}</>}
          </p>
          <button onClick={onToggleFavorite} aria-label={memory.favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2 }}>
            <Star size={18} fill={memory.favorite ? CONTEXT.envies : 'none'} color={CONTEXT.envies} />
          </button>
        </div>
        {memory.title && <h3 style={{ margin: 0, fontFamily: T.display, fontSize: 22, lineHeight: 1.2 }}>{memory.title}</h3>}
        {memory.source === 'thecouple' ? (
          <p className="muted small" style={{ margin: 0 }}>Écrit dans The Couple</p>
        ) : memory.source !== 'manual' && (
          <p style={{ fontSize: 13, color: SOURCE_COLORS[memory.source], fontWeight: 600, margin: 0 }}>{SOURCE_LINK_LABELS[memory.source]}</p>
        )}
      </div>

      <div className="stack-sm">
        {(voices.length > 0 || memory.title) && <NameChip name={memory.author} />}
        <p style={{ fontSize: 16, lineHeight: 1.55, margin: 0, whiteSpace: 'pre-wrap' }}>{memory.text}</p>
      </div>

      {voices.filter((v) => !(editing && v.author === me)).map((v) => (
        <div key={v.author} className="stack-sm divider">
          <NameChip name={v.author} />
          <p style={{ fontSize: 16, lineHeight: 1.55, margin: 0, whiteSpace: 'pre-wrap' }}>{v.text}</p>
          {v.author === me && !editing && (
            <button className="link-btn quiet" style={{ alignSelf: 'flex-start' }} onClick={() => { setDraft(v.text); setEditing(true); }}>Modifier ma version</button>
          )}
        </div>
      ))}

      {editing ? (
        <div className="stack-sm divider">
          <textarea className="field" rows={5} autoFocus placeholder="Ta version de ce moment…" value={draft} onChange={(e) => setDraft(e.target.value)} />
          <div className="row">
            <Button full variant="secondary" onClick={() => setEditing(false)}>Annuler</Button>
            <Button full onClick={save}>{draft.trim() || !myVoice ? 'Garder ma version' : 'Retirer ma version'}</Button>
          </div>
        </div>
      ) : (
        !myVoice && (
          <Button full variant="secondary" onClick={() => { setDraft(''); setEditing(true); }}>
            {isAuthor ? 'Compléter' : 'Ajouter ma version'}
          </Button>
        )
      )}
    </div>
  );
};
