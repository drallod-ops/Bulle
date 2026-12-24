import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Dices, Laugh, MapPin, Star, X } from 'lucide-react';
import { Button } from './UI';
import type { Collection, Memory } from '../types';
import { memoryPhotos, useMemoryPlace } from '../services/album';
import { EMOTIONS, emotionOf, setEmotion, type Emotion } from '../services/ensemble';
import { duo, thumb, useBulleData } from '../services/bulle';
import { formatDate } from '../services/time';
import { shuffle } from '../services/random';
import { EmoIcon } from './Emotions';

export interface Album { id: string; name: string; items: Memory[]; icon?: React.ReactNode }

const byDate = (a: Memory, b: Memory) => (a.date || '').localeCompare(b.date || '');
const year = (m: Memory) => (m.date || '').slice(0, 4);

/** Les albums se font tout seuls : coups de cœur, fous rires, collections, lieux et années. */
export function useAlbums(memories: Memory[], collections: Collection[]): Album[] {
  const tick = useBulleData();
  const placeOf = useMemoryPlace();
  return useMemo(() => {
    const { me, other } = duo();
    const felt = (e: Emotion) => (m: Memory) => emotionOf(m.id, me) === e || emotionOf(m.id, other) === e;
    const out: Album[] = [];
    const add = (id: string, name: string, items: Memory[], min: number, icon?: React.ReactNode) => { if (items.length >= min) out.push({ id, name, items: [...items].sort(byDate), icon }); };
    add('coeur', 'Coups de cœur', memories.filter((m) => m.favorite || felt('coeur')(m)), 1, <Star size={20} />);
    add('rire', 'Fous rires', memories.filter(felt('rire')), 1, <Laugh size={20} />);
    collections.forEach((c) => add(`c-${c.id}`, c.name, memories.filter((m) => (m.collection_ids || []).includes(c.id)), 1));
    const places = new Map<string, Memory[]>();
    memories.forEach((m) => { const p = placeOf(m); if (p) places.set(p, [...(places.get(p) || []), m]); });
    const years = [...new Set(memories.map(year).filter(Boolean))].sort().reverse();
    if (years.length > 1) years.forEach((y) => add(`y-${y}`, y, memories.filter((m) => year(m) === y), 1));
    [...places].sort((a, b) => b[1].length - a[1].length).slice(0, 10).forEach(([p, items]) => add(`p-${p}`, p, items, 2, <MapPin size={20} />));
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memories, collections, placeOf, tick]);
}

export const AlbumStrip: React.FC<{ memories: Memory[]; collections: Collection[]; onOpen: (m: Memory) => void }> = ({ memories, collections, onOpen }) => {
  const albums = useAlbums(memories, collections);
  const [playing, setPlaying] = useState<Album | null>(null);
  if (memories.length < 3) return null;
  const surprise = (): Album => ({ id: `hasard-${Date.now()}`, name: 'Au hasard', items: shuffle(memories).slice(0, 10) });
  const other = (id: string) => { const rest = albums.filter((a) => a.id !== id); return rest[Math.floor(Math.random() * rest.length)] || surprise(); };
  return (
    <>
      <div className="albums" aria-label="Albums à feuilleter">
        <button onClick={() => setPlaying(surprise())}>
          <span className="album-cover tone"><Dices size={26} /></span><strong>Au hasard</strong>
        </button>
        {albums.map((a) => {
          const cover = [...a.items].reverse().map((m) => memoryPhotos(m)[0]).find(Boolean);
          return (
            <button key={a.id} onClick={() => setPlaying(a)}>
              <span className={`album-cover${cover ? '' : ' tone'}`}>{cover ? <img src={thumb(cover)} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} /> : a.icon || <BookOpen size={20} />}<em>{a.items.length}</em></span>
              <strong>{a.name}</strong>
            </button>
          );
        })}
      </div>
      {playing && <Feuilleter key={playing.id} album={playing} onClose={() => setPlaying(null)} onOpen={(m) => { setPlaying(null); onOpen(m); }} onOther={() => setPlaying(other(playing.id))} />}
    </>
  );
};

/** Un album en plein écran : on touche à droite pour avancer, à gauche pour revenir. */
export const Feuilleter: React.FC<{ album: Album; onClose: () => void; onOpen: (m: Memory) => void; onOther: () => void }> = ({ album, onClose, onOpen, onOther }) => {
  useBulleData();
  const { me } = duo();
  const placeOf = useMemoryPlace();
  const [items] = useState(album.items);
  const [i, setI] = useState(0);
  const [photo, setPhoto] = useState(0);
  const x0 = useRef<number | null>(null);
  const m = items[i];
  const photos = m ? memoryPhotos(m) : [];
  const go = (n: number) => {
    // Dans un même souvenir, on passe d'abord ses photos (cinq au plus).
    if (n > 0 && photo + 1 < Math.min(photos.length, 5)) return setPhoto(photo + 1);
    if (n < 0 && photo > 0) return setPhoto(photo - 1);
    setPhoto(0);
    setI(Math.max(0, Math.min(items.length, i + n)));
  };
  useEffect(() => {
    const next = photos[photo + 1] || (items[i + 1] && memoryPhotos(items[i + 1])[0]);
    if (next) new Image().src = next;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, photo]);
  const mine = m && emotionOf(m.id, me);

  return (
    <div className={`feuilleter${photos.length ? ' photo' : ''}`} role="dialog" aria-modal="true" aria-label={album.name}
      onTouchStart={(e) => { x0.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => {
        const d = x0.current === null ? 0 : e.changedTouches[0].clientX - x0.current;
        x0.current = null;
        if (Math.abs(d) > 60) { e.preventDefault(); go(d < 0 ? 1 : -1); }
      }}>
      {photos[photo] && <img key={photos[photo]} className={`feuilleter-img${i % 2 ? ' alt' : ''}`} src={photos[photo]} alt="" />}
      <div className="story-top">
        <div style={{ flex: 1 }}>
          {items.length <= 16 && <div className="story-bars" aria-hidden="true">{items.map((x, n) => <i key={x.id} className={n <= i ? 'on' : ''} />)}</div>}
          <p className="feuilleter-name">{album.name}{m && items.length > 16 ? ` · ${i + 1} sur ${items.length}` : ''}</p>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="Fermer"><X size={24} /></button>
      </div>
      {m ? (
        <>
          <button className="retro-zone left" onClick={() => go(-1)} aria-label="Précédent" />
          <button className="retro-zone right" onClick={() => go(1)} aria-label="Suivant" />
          <div className="feuilleter-text" key={m.id}>
            <p className="feuilleter-date">{formatDate(m.date)}{placeOf(m) ? ` · ${placeOf(m)}` : ''}</p>
            {m.title && <h2>{m.title}</h2>}
            <p className={m.title || photos.length ? '' : 'big'}>{m.text.length > 180 ? `${m.text.slice(0, 180).trimEnd()}…` : m.text}</p>
            <div className="feuilleter-acts">
              {(Object.keys(EMOTIONS) as Emotion[]).map((e) => (
                <button key={e} className={mine === e ? 'on' : ''} aria-pressed={mine === e} aria-label={EMOTIONS[e].label} onClick={() => setEmotion(m.id, mine === e ? null : e)}><EmoIcon e={e} on={mine === e} /></button>
              ))}
              <button className="lire" onClick={() => onOpen(m)}>Ouvrir</button>
            </div>
          </div>
        </>
      ) : (
        <div className="feuilleter-fin">
          <h2>Et ça continue…</h2>
          <p>La suite de cet album, c'est vous.</p>
          <Button full size="lg" onClick={onOther} style={{ background: '#FBF6EE', color: '#33241B' }}>Un autre album</Button>
          <button className="link-btn" style={{ color: 'inherit' }} onClick={() => { setPhoto(0); setI(0); }}>Revoir celui-ci</button>
        </div>
      )}
    </div>
  );
};
