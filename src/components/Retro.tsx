import React, { useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { CielIcon, Rising } from './Bubble';
import { useMemoryStore } from '../stores/memoryStore';
import { useBucketStore } from '../stores/bucketStore';
import { usePrayerStore } from '../stores/prayerStore';
import { useAlbum, useMemoryPlace } from '../services/album';
import { getTogetherSince } from '../services/togetherSince';
import { formatDate } from '../services/time';
import { cielOf } from '../services/bulle';
import { buildRetro, type Retro as RetroData } from '../services/retro';
import { CONTEXT } from '../theme';

const s = (n: number) => (n > 1 ? 's' : '');
interface Slide { id: string; tone: string; body: React.ReactNode }

/** Une rétrospective en plein écran : on touche à droite pour avancer, à gauche pour revenir. */
export const Retro: React.FC<{ prefix: string; onClose: () => void }> = ({ prefix, onClose }) => {
  const memories = useMemoryStore((st) => st.memories);
  const envies = useBucketStore((st) => st.items);
  const prieres = usePrayerStore((st) => st.topics);
  const album = useAlbum();
  const placeOf = useMemoryPlace();
  const r = useMemo(
    () => buildRetro(prefix, { memories, envies, prieres, album: Array.isArray(album) ? album : null }, placeOf),
    [prefix, memories, envies, prieres, album, placeOf]
  );
  const slides = useMemo(() => buildSlides(r), [r]);
  const [i, setI] = useState(0);
  const at = Math.min(i, slides.length - 1);
  const go = (n: number) => (at + n >= slides.length ? onClose() : setI(Math.max(0, at + n)));
  const x0 = useRef<number | null>(null);
  const slide = slides[at];

  return (
    <div className="retro" role="dialog" aria-modal="true" aria-label={`${r.label}, en bulles`} style={{ ['--tone' as string]: slide.tone }}
      onTouchStart={(e) => { x0.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => {
        const d = x0.current === null ? 0 : e.changedTouches[0].clientX - x0.current;
        x0.current = null;
        if (Math.abs(d) > 60) { e.preventDefault(); go(d < 0 ? 1 : -1); }
      }}>
      <div className="story-top">
        <div className="story-bars" aria-label={`${at + 1} sur ${slides.length}`}>{slides.map((x, k) => <i key={x.id} className={k <= at ? 'on' : ''} />)}</div>
        <button className="icon-btn" onClick={onClose} aria-label="Fermer"><X size={24} /></button>
      </div>
      <button className="retro-zone left" onClick={() => go(-1)} aria-label="Précédent" />
      <button className="retro-zone right" onClick={() => go(1)} aria-label={at + 1 === slides.length ? 'Terminer' : 'Suivant'} />
      <div className="retro-body" key={slide.id}>{slide.body}</div>
      {(at === 0 || at === slides.length - 1) && <Rising n={14} />}
      {at === 0 && <p className="retro-tip">Touche l'écran pour avancer</p>}
    </div>
  );
};

function buildSlides(r: RetroData): Slide[] {
  const year = r.prefix.length === 4;
  const out: Slide[] = [];
  const add = (id: string, tone: string, body: React.ReactNode) => out.push({ id, tone, body });
  const list = (items: string[]) => <ul>{items.slice(0, 5).map((t, i) => <li key={i}>{t}</li>)}{items.length > 5 && <li className="more">et {items.length - 5} autre{s(items.length - 5)}</li>}</ul>;

  add('debut', CONTEXT.adeux, <><p className="retro-big">{r.label}</p><p>en bulles, rien que pour vous deux.</p></>);

  if (r.memories.length) {
    const n = r.memories.length;
    add('instants', CONTEXT.instants, (
      <>
        {r.photos.length > 2 && <div className={`retro-photos n${r.photos.length >= 9 ? 9 : r.photos.length >= 6 ? 6 : 3}`}>{r.photos.slice(0, r.photos.length >= 9 ? 9 : r.photos.length >= 6 ? 6 : 3).map((p) => <img key={p} src={p} alt="" />)}</div>}
        <p className="retro-num">{n}</p>
        <p>instant{s(n)} gardé{s(n)}{r.albumCount ? ` et ${r.albumCount.toLocaleString('fr-FR')} photos` : ''}.{r.topMonth && r.topMonth.count > 1 ? ` Le mois le plus raconté : ${r.topMonth.label}.` : ''}</p>
      </>
    ));
    const first = r.memories[0];
    if (n > 1) add('premier', CONTEXT.libre, <><p className="retro-kicker">Votre premier instant {year ? "de l'année" : 'du mois'}</p><p className="retro-quote">{first.title || clip(first.text)}</p><p>{formatDate(first.date)}</p></>);
  }
  if (r.places.length > 1) add('lieux', CONTEXT.envies, <><p className="retro-kicker">Vos décors</p>{r.places.map((p, i) => <p key={p.name} className="retro-place" style={{ fontSize: `${Math.max(22, 44 - i * 6)}px` }}>{p.name}</p>)}</>);
  if (r.envies.length) add('envies', CONTEXT.envies, <><p className="retro-num">{r.envies.length}</p><p>envie{s(r.envies.length)} devenue{s(r.envies.length)} réalité</p>{list(r.envies)}</>);
  if (r.questions.count) {
    const { count, pick } = r.questions;
    add('questions', CONTEXT.adeux, (
      <>
        <p>{count} question{s(count)} partagée{s(count)}. Vous vous souvenez de celle-ci ?</p>
        {pick && <><p className="retro-quote">{pick.question}</p>{pick.answers.map(([who, a]) => <p key={who} className="retro-answer"><strong>{who}</strong>{clip(a)}</p>)}</>}
      </>
    ));
  }
  if (r.quiz) add('quiz', CONTEXT.instants, <><p className="retro-kicker">En jouant à « Tu préfères »</p><p className="retro-num">{r.quiz.percent} %</p><p>de bonnes réponses, à vous deux. {r.quiz.percent >= 60 ? 'Vous vous connaissez vraiment bien.' : 'Il vous reste plein de choses à découvrir.'}</p></>);
  if (r.ciel) add('ciel', CONTEXT.priere, <><span className="retro-ciel"><CielIcon ciel={r.ciel.id} size={96} /></span><p className="retro-kicker">Le ciel le plus fréquent</p><p className="retro-quote">{cielOf(r.ciel.id)!.label}</p></>);
  if (r.prieres.length) add('prieres', CONTEXT.priere, <><p className="retro-num">{r.prieres.length}</p><p>prière{s(r.prieres.length)} exaucée{s(r.prieres.length)}</p>{list(r.prieres.map((p) => (p.carried && p.carried !== "moins d'un jour" ? `${p.title}, après ${p.carried}` : p.title)))}</>);
  if (r.mots) add('mots', CONTEXT.adeux, <><p className="retro-num">{r.mots}</p><p>petit{s(r.mots)} mot{s(r.mots)} glissé{s(r.mots)} dans une enveloppe</p></>);

  const since = getTogetherSince();
  add('fin', 'var(--accent)', <><p className="retro-quote">{since ? `${Math.floor((Date.now() - Date.parse(since)) / 86400000).toLocaleString('fr-FR')} jours ensemble.` : 'Et ce n’est que le début.'}</p><p>La suite s'écrit à deux.</p></>);
  return out;
}

const clip = (t: string) => (t.length > 150 ? `${t.slice(0, 150).trimEnd()}…` : t);
