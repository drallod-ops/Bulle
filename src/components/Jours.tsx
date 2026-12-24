import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Check, HandHeart, Mail, PlayCircle } from 'lucide-react';
import { Button, Modal } from './UI';
import { CielIcon, MiniBubble } from './Bubble';
import { useMemoryStore } from '../stores/memoryStore';
import { useBucketStore } from '../stores/bucketStore';
import { usePrayerStore } from '../stores/prayerStore';
import { useAlbum, memoryPhotos, useMemoryPlace } from '../services/album';
import { questionOfDay } from '../services/daily';
import { todayKey } from '../services/time';
import { buildJours, cielOf, dayLabel, duo, fillOf, thumb, useBulleData, type Jour } from '../services/bulle';
import { buildRetro, periodLabel } from '../services/retro';
import { CONTEXT } from '../theme';

/** Les journées d'une période, à partir de tout ce que l'app sait déjà. */
export function useJours(prefix: string): Map<string, Jour> {
  const tick = useBulleData();
  const memories = useMemoryStore((s) => s.memories);
  const envies = useBucketStore((s) => s.items);
  const prieres = usePrayerStore((s) => s.topics);
  const album = useAlbum();
  return useMemo(
    () => buildJours(prefix, { memories, envies, prieres, album: Array.isArray(album) ? album : null }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tick, prefix, memories, envies, prieres, album]
  );
}

interface JoursProps {
  /** null : fermé ; « 2026-12 » : ce mois ; « 2026-12-24 » : ce jour. */
  start: string | null;
  onClose: () => void;
  onOpenMemory: (id: string) => void;
  onRaconter: (day: string) => void;
  onRetro: (prefix: string) => void;
}

export const JoursModal: React.FC<JoursProps> = ({ start, ...rest }) => (start ? <Jours key={start} start={start} {...rest} /> : null);

const Jours: React.FC<JoursProps & { start: string }> = ({ start, onClose, onOpenMemory, onRaconter, onRetro }) => {
  const [month, setMonth] = useState(start.slice(0, 7));
  const [day, setDay] = useState<string | null>(start.length === 10 ? start : null);
  const jours = useJours(month);
  const today = todayKey();
  const [y, m] = month.split('-').map(Number);
  const shift = (n: number) => setMonth(todayKey(new Date(y, m - 1 + n, 15)).slice(0, 7));
  const blanks = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const count = new Date(y, m, 0).getDate();
  const fulls = [...jours.values()].filter((j) => fillOf(j) === 1).length;

  const memories = useMemoryStore((s) => s.memories);
  const envies = useBucketStore((s) => s.items);
  const prieres = usePrayerStore((s) => s.topics);
  const album = useAlbum();
  const placeOf = useMemoryPlace();
  const retros = useMemo(() => {
    const data = { memories, envies, prieres, album: Array.isArray(album) ? album : null };
    return [month, month.slice(0, 4)].filter((p) => buildRetro(p, data, placeOf).chapters >= 2);
  }, [month, memories, envies, prieres, album, placeOf]);

  if (day) return <JourSheet day={day} onBack={() => setDay(null)} onClose={onClose} onOpenMemory={onOpenMemory} onRaconter={onRaconter} />;

  return (
    <Modal isOpen onClose={onClose} title="Nos jours">
      <div className="stack">
        <div className="cal-head">
          <button className="icon-btn" onClick={() => shift(-1)} aria-label="Mois précédent"><ChevronLeft size={22} /></button>
          <strong>{periodLabel(month)}</strong>
          <button className="icon-btn" onClick={() => shift(1)} disabled={month >= today.slice(0, 7)} aria-label="Mois suivant"><ChevronRight size={22} /></button>
        </div>
        <div className="cal">
          {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => <span key={i} className="cal-d">{d}</span>)}
          {Array.from({ length: blanks }, (_, i) => <span key={`b${i}`} />)}
          {Array.from({ length: count }, (_, i) => {
            const d = `${month}-${String(i + 1).padStart(2, '0')}`;
            return (
              <button key={d} className={`cal-cell${d === today ? ' today' : ''}`} disabled={d > today} onClick={() => setDay(d)} aria-label={`${dayLabel(d)}${jours.has(d) ? '' : ', rien de noté'}`}>
                <MiniBubble jour={jours.get(d)}>{i + 1}</MiniBubble>
              </button>
            );
          })}
        </div>
        <p className="muted small center">
          {fulls ? `${fulls} bulle${fulls > 1 ? 's' : ''} complète${fulls > 1 ? 's' : ''} ce mois-ci.` : 'Touche un jour pour le relire.'}
        </p>
        {retros.map((p) => (
          <button key={p} className="add-line quiet" onClick={() => onRetro(p)}><PlayCircle size={18} /> Revivre {p.length === 4 ? `l'année ${p}` : periodLabel(p).toLowerCase()}</button>
        ))}
      </div>
    </Modal>
  );
};

/** Une journée entière : vos ciels, vos réponses, et tout ce que vous avez vécu. */
const JourSheet: React.FC<{ day: string; onBack: () => void; onClose: () => void; onOpenMemory: (id: string) => void; onRaconter: (day: string) => void }> = ({ day, onBack, onClose, onOpenMemory, onRaconter }) => {
  const { me, other } = duo();
  const j = useJours(day).get(day);
  const answered = j ? Object.keys(j.answers).length : 0;
  return (
    <Modal isOpen onClose={onClose} title={dayLabel(day, true)}>
      <div className="stack">
        {!j && <p className="empty">Rien de noté ce jour-là.</p>}
        {j && Object.keys(j.meteo).length > 0 && (
          <div className="jour-skies">
            {[me, other].map((n) => j.meteo[n] && (
              <div key={n} style={{ ['--c' as string]: cielOf(j.meteo[n].c)!.color }}>
                <span><CielIcon ciel={j.meteo[n].c} size={22} /></span>
                <p><strong>{n === me ? 'Toi' : n}</strong><br />{cielOf(j.meteo[n].c)!.label}{j.meteo[n].t && <em>« {j.meteo[n].t} »</em>}</p>
              </div>
            ))}
          </div>
        )}
        {j && j.memories.map((m) => (
          <button key={m.id} className="today-card" style={{ ['--tone' as string]: CONTEXT.instants }} onClick={() => onOpenMemory(m.id)}>
            <span className="today-body">
              <span className="today-label">{m.title || 'Un instant'}</span>
              <span className="today-text">{m.text.length > 120 ? `${m.text.slice(0, 120).trimEnd()}…` : m.text}</span>
            </span>
            {memoryPhotos(m)[0] && <img className="today-photo" src={thumb(memoryPhotos(m)[0])} alt="" />}
          </button>
        ))}
        {answered > 0 && (
          <section className="stack-sm">
            <h3 className="section-title">{questionOfDay(day)}</h3>
            {j!.answers[me] && <div className="answer"><span className="answer-who">Toi</span>{j!.answers[me]}</div>}
            {j!.answers[other] && (j!.answers[me]
              ? <div className="answer"><span className="answer-who">{other}</span>{j!.answers[other]}</div>
              : <p className="muted">{other} a répondu. Réponds dans « La question du jour » pour découvrir sa réponse.</p>)}
          </section>
        )}
        {j && (j.envies.length + j.prieres.length + j.mots.length > 0) && (
          <ul className="jour-list">
            {j.envies.map((e) => <li key={e.id} style={{ ['--c' as string]: CONTEXT.envies }}><Check size={16} />Envie réalisée : {e.title}</li>)}
            {j.prieres.map((p) => <li key={p.id} style={{ ['--c' as string]: CONTEXT.priere }}><HandHeart size={16} />Exaucé : {p.title}</li>)}
            {j.mots.map((x) => <li key={x.id} style={{ ['--c' as string]: CONTEXT.adeux }}><Mail size={16} /><span><strong>{x.from === me ? 'Toi' : x.from}</strong> : {x.text}</span></li>)}
          </ul>
        )}
        <div className="row">
          <Button full variant="secondary" onClick={onBack}>Tous nos jours</Button>
          {!j?.memories.length && <Button full onClick={() => onRaconter(day)} style={{ background: CONTEXT.instants, color: 'var(--on-tone)' }}>Raconter ce jour</Button>}
        </div>
      </div>
    </Modal>
  );
};
