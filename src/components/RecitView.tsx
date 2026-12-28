import React, { useRef, useState } from 'react';
import { Emotions } from './Emotions';
import { Star, MapPin } from 'lucide-react';
import { Button } from './UI';
import type { Memory, Voice } from '../types';
import { memoryPhotos, useMemoryPlace } from '../services/album';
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
  const place = useMemoryPlace()(memory);
  const voices = Array.isArray(memory.voices) ? memory.voices : [];
  const myVoice = voices.find((v) => v.author === me);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(myVoice?.text || '');
  const isAuthor = !memory.author || memory.author === me;
  // Les versions : celle de l'auteur, puis celles ajoutées en dessous.
  const versions = [
    { label: memory.author || 'Récit', text: memory.text, mine: false },
    ...voices.map((v) => ({ label: v.author === memory.author ? `${v.author} · suite` : v.author, text: v.text, mine: v.author === me })),
  ];
  const [active, setActive] = useState(0);
  const [zoom, setZoom] = useState<number | null>(null);
  const startX = useRef<number | null>(null);

  const save = () => {
    const text = draft.trim();
    const rest = voices.filter((v) => v.author !== me);
    onSaveVoices(text ? [...rest, { author: me, text, at: new Date().toISOString() }] : rest);
    setEditing(false);
  };

  return (
    <div className="stack">
      {zoom !== null && photos[zoom] && <PhotoZoom photos={photos} index={zoom} onChange={setZoom} onClose={() => setZoom(null)} />}
      {photos.length > 0 && (
        <div style={{ display: 'flex', gap: 6, overflowX: 'auto', scrollSnapType: 'x mandatory', margin: '0 -4px', padding: '0 4px' }}>
          {photos.map((url, i) => (
            <img key={url} src={url} alt="" loading="lazy" onError={hideBroken}
              {...longPress(() => setZoom(i))}
              onClick={() => setZoom(i)}
              onContextMenu={(e) => e.preventDefault()}
              style={{
                flex: photos.length === 1 ? '1 0 100%' : '0 0 85%', height: 260, objectFit: 'cover', borderRadius: 'var(--radius-md)', scrollSnapAlign: 'center',
                WebkitTouchCallout: 'none', userSelect: 'none', cursor: 'zoom-in',
              } as React.CSSProperties} />
          ))}
        </div>
      )}

      <div className="stack-sm">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
          <p className="muted small" style={{ margin: 0 }}>
            {memory.poetic || formatDate(memory.date)}
            {place && <><MapPin size={12} style={{ verticalAlign: -1, margin: '0 2px 0 8px' }} />{place}</>}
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

      {versions.length > 1 && !editing ? (
        <div className="stack-sm">
          {/* Une version par onglet : on touche un prénom ou on glisse le texte. */}
          <div className="segmented" role="tablist" aria-label="Versions">
            {versions.map((v, i) => (
              <button key={i} role="tab" aria-selected={i === active} className={i === active ? 'on' : ''} onClick={() => setActive(i)}>
                {v.label}
              </button>
            ))}
          </div>
          <div
            onPointerDown={(e) => { startX.current = e.clientX; }}
            onPointerUp={(e) => {
              if (startX.current === null) return;
              const dx = e.clientX - startX.current;
              startX.current = null;
              if (dx < -50) setActive((a) => Math.min(versions.length - 1, a + 1));
              else if (dx > 50) setActive((a) => Math.max(0, a - 1));
            }}
            onPointerCancel={() => { startX.current = null; }}
            style={{ touchAction: 'pan-y', minHeight: 80 }}
          >
            <p key={active} className="copiable" style={{ fontSize: 16, lineHeight: 1.55, margin: 0, whiteSpace: 'pre-wrap', animation: 'fadeIn 0.2s ease-out' }}>{versions[active].text}</p>
          </div>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 6 }} aria-hidden="true">
            {versions.map((_, i) => (
              <span key={i} style={{ width: 6, height: 6, borderRadius: '50%', background: i === active ? 'var(--context-instants)' : 'var(--border)' }} />
            ))}
          </div>
          {versions[active].mine && (
            <button className="link-btn quiet" style={{ alignSelf: 'flex-start' }} onClick={() => { setDraft(versions[active].text); setEditing(true); }}>Modifier ma version</button>
          )}
        </div>
      ) : (
        <>
          <div className="stack-sm">
            {(voices.length > 0 || memory.title) && <NameChip name={memory.author} />}
            <p className="copiable" style={{ fontSize: 16, lineHeight: 1.55, margin: 0, whiteSpace: 'pre-wrap' }}>{memory.text}</p>
          </div>

          {voices.filter((v) => !(editing && v.author === me)).map((v) => (
            <div key={v.author} className="stack-sm divider">
              <NameChip name={v.author} />
              <p className="copiable" style={{ fontSize: 16, lineHeight: 1.55, margin: 0, whiteSpace: 'pre-wrap' }}>{v.text}</p>
              {v.author === me && !editing && (
                <button className="link-btn quiet" style={{ alignSelf: 'flex-start' }} onClick={() => { setDraft(v.text); setEditing(true); }}>Modifier ma version</button>
              )}
            </div>
          ))}
        </>
      )}

      {!memory.draft && <Emotions memoryId={memory.id} />}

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

/** Appui long (environ une demi-seconde). */
function longPress(fn: () => void) {
  let t: ReturnType<typeof setTimeout> | null = null;
  const clear = () => { if (t) clearTimeout(t); t = null; };
  return {
    onTouchStart: () => { clear(); t = setTimeout(fn, 450); },
    onTouchMove: clear,
    onTouchEnd: clear,
    onTouchCancel: clear,
  };
}

/** Photo en grand, plein écran : on touche à droite pour avancer, à gauche pour revenir (glisser marche aussi). */
const PhotoZoom: React.FC<{ photos: string[]; index: number; onChange: (i: number) => void; onClose: () => void }> = ({ photos, index, onChange, onClose }) => {
  const startX = useRef<number | null>(null);
  return (
    <div role="dialog" aria-modal="true" aria-label="Photo en grand"
      onClick={photos.length > 1 ? undefined : onClose}
      onPointerDown={(e) => { startX.current = e.clientX; }}
      onPointerUp={(e) => {
        if (startX.current === null) return;
        const dx = e.clientX - startX.current;
        startX.current = null;
        if (dx < -50 && index < photos.length - 1) { e.stopPropagation(); onChange(index + 1); }
        else if (dx > 50 && index > 0) { e.stopPropagation(); onChange(index - 1); }
        else if (Math.abs(dx) < 12 && photos.length > 1 && !(e.target as Element).closest('button')) {
          onChange(Math.max(0, Math.min(photos.length - 1, index + (e.clientX < window.innerWidth * 0.32 ? -1 : 1))));
        }
      }}
      style={{ position: 'fixed', inset: 0, zIndex: 2000, background: 'rgba(0,0,0,0.92)', display: 'flex', alignItems: 'center', justifyContent: 'center', touchAction: 'none' }}>
      <img src={photos[index]} alt="" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', WebkitTouchCallout: 'none' } as React.CSSProperties}
        onClick={(e) => e.stopPropagation()} />
      {photos.length > 1 && (
        <span style={{ position: 'absolute', bottom: 'calc(20px + env(safe-area-inset-bottom))', left: 0, right: 0, textAlign: 'center', color: '#fff', fontSize: 13, opacity: 0.8 }}>
          {index + 1} / {photos.length}
        </span>
      )}
      <button onClick={onClose} aria-label="Fermer" style={{ position: 'absolute', top: 'calc(14px + env(safe-area-inset-top))', right: 14, background: 'rgba(255,255,255,0.15)', color: '#fff', border: 'none', borderRadius: '50%', width: 36, height: 36, fontSize: 20, cursor: 'pointer' }}>×</button>
    </div>
  );
};
