import React, { useEffect, useMemo, useState } from 'react';
import { Palette, HandHeart, MessageCircleHeart, Target, Sparkles, Image as ImageIcon, ChevronRight, Heart, PencilLine, Split } from 'lucide-react';
import { useMemoryStore } from '../stores/memoryStore';
import { useBucketStore } from '../stores/bucketStore';
import { usePrayerStore } from '../stores/prayerStore';
import { useCustomContentStore } from '../stores/customContentStore';
import { Button, Modal } from '../components/UI';
import { CONTEXT, ThemeName, THEME_LABELS } from '../theme';
import { getTogetherSince, setTogetherSince, getFunDurationSince } from '../services/togetherSince';
import { config, onRefresh } from '../services/api';
import { playersOrDefault } from '../services/settings';
import { questionOfDay, dailyAnswers, defiOfWeek, defiDone } from '../services/daily';
import { stablePick, todayKey, formatDate } from '../services/time';
import { useAlbum, albumPhotoUrl, memoryPhotos, daysToTell } from '../services/album';
import { upcomingKeyDate } from '../services/keyDates';
import { quizPending } from '../services/quiz';
import { NotificationsNudge } from '../components/Notifications';

interface HomeProps {
  onNavigate: (tab: string, game?: string) => void;
  theme: ThemeName;
  onCycleTheme: () => void;
  onOpenColorEditor: () => void;
  /** Ouvre l'écriture d'un récit pour un jour donné. */
  onRaconter: (day: string) => void;
  /** Ouvre mes brouillons dans Instants. */
  onOpenDrafts: () => void;
}

const LATER_KEY = 'bulle_raconter_plus_tard';

function laterDays(): string[] {
  try {
    return JSON.parse(localStorage.getItem(LATER_KEY) || '[]');
  } catch {
    return [];
  }
}

const LAST_SEEN_KEY = 'bulle_last_seen';

function greeting(): string {
  const h = new Date().getHours();
  if (h >= 5 && h < 12) return 'Bonjour';
  if (h >= 12 && h < 18) return 'Bel après-midi';
  if (h >= 18 && h < 23) return 'Bonsoir';
  return 'On ne dort pas ?';
}

export const HomePage: React.FC<HomeProps> = ({ onNavigate, theme, onCycleTheme, onOpenColorEditor, onRaconter, onOpenDrafts }) => {
  const memories = useMemoryStore((s) => s.memories);
  const drafts = useMemoryStore((s) => s.drafts);
  const album = useAlbum();
  const envies = useBucketStore((s) => s.items);
  const prayers = usePrayerStore((s) => s.topics);
  const customQuestions = useCustomContentStore((s) => s.questions);
  const customDefis = useCustomContentStore((s) => s.defis);
  const [, setTick] = useState(0);
  useEffect(() => onRefresh(() => setTick((t) => t + 1)), []);

  const me = config.me();
  const [other] = playersOrDefault().filter((p) => p !== me);
  const day = todayKey();

  // Dernière visite : lue une fois à l'ouverture, puis mise à jour.
  const [lastSeen] = useState(() => {
    let prev: string | null = null;
    try {
      prev = localStorage.getItem(LAST_SEEN_KEY);
      localStorage.setItem(LAST_SEEN_KEY, new Date().toISOString());
    } catch {
      /* ignore */
    }
    return prev || new Date(Date.now() - 3 * 86400000).toISOString();
  });

  const news = useMemo(() => {
    if (!other) return [];
    const out: { at: string; text: string; tab: string }[] = [];
    envies.forEach((e) => {
      if (e.author === other && e.created_at > lastSeen) out.push({ at: e.created_at, text: `a ajouté l'envie « ${e.title} »`, tab: 'envies' });
      if (e.completed_by === other && e.completed_at && e.completed_at > lastSeen) out.push({ at: e.completed_at, text: `a coché « ${e.title} »`, tab: 'envies' });
    });
    prayers.forEach((p) => {
      if (p.author === other && p.created_at > lastSeen) out.push({ at: p.created_at, text: `a confié « ${p.title} »`, tab: 'priere' });
      if (p.answered_by === other && p.answered_at && p.answered_at > lastSeen) out.push({ at: p.answered_at, text: `a noté que « ${p.title} » est exaucé`, tab: 'priere' });
    });
    memories.forEach((m) => {
      if (m.author === other && m.created_at > lastSeen) out.push({ at: m.created_at, text: m.title ? `a raconté « ${m.title} »` : 'a gardé un nouvel instant', tab: 'instants' });
      (m.voices || []).forEach((v) => {
        if (v.author === other && v.at > lastSeen && m.author !== other) out.push({ at: v.at, text: `a ajouté sa version à « ${m.title || m.text.slice(0, 40)} »`, tab: 'instants' });
      });
    });
    return out.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 5);
  }, [envies, prayers, memories, other, lastSeen]);

  const prayerOfDay = stablePick(prayers.filter((p) => p.category === 'toport'), `priere-${day}`);
  const pending = envies.filter((e) => !e.completed);
  const envieOfDay = stablePick(pending.filter((e) => e.timing === 'ce_soir').length ? pending.filter((e) => e.timing === 'ce_soir') : pending, `envie-${day}`);
  const souvenir = useMemo(() => {
    const md = day.slice(5);
    const sameDay = memories.filter((m) => m.date?.slice(5, 10) === md && m.date.slice(0, 4) < day.slice(0, 4));
    if (sameDay.length) {
      const m = stablePick(sameDay, `souv-${day}`)!;
      const years = Number(day.slice(0, 4)) - Number(m.date.slice(0, 4));
      return { m, label: `Il y a ${years} an${years > 1 ? 's' : ''}, jour pour jour`, sameDay: true };
    }
    // Pas de récit ce jour-là : les photos de l'album prises le même jour, les années passées.
    if (Array.isArray(album)) {
      const shots = album.filter((p) => (p.date || '').slice(5, 10) === md && (p.date || '').slice(0, 4) < day.slice(0, 4));
      if (shots.length) {
        const year = shots.map((p) => p.date.slice(0, 4)).sort().reverse()[0];
        const photos = shots.filter((p) => p.date.startsWith(year));
        const years = Number(day.slice(0, 4)) - Number(year);
        return { m: null, photos, photoDay: `${year}-${md}`, label: `Il y a ${years} an${years > 1 ? 's' : ''}, jour pour jour`, sameDay: true };
      }
    }
    const older = memories.filter((m) => m.date && Date.now() - new Date(m.date).getTime() > 30 * 86400000);
    const m = stablePick(older, `souv-${day}`);
    return m ? { m, label: `Le ${formatDate(m.date)}`, sameDay: false } : null;
  }, [memories, day, album]);

  // Une seule carte en plus de la question et du défi : un souvenir « jour pour jour »
  // passe en premier ; sinon, souvenir, prière ou envie, à tour de rôle selon le jour.
  const third = useMemo(() => {
    if (souvenir?.sameDay) return 'souvenir';
    const options = [souvenir && 'souvenir', prayerOfDay && 'priere', envieOfDay && 'envie'].filter(Boolean) as string[];
    return stablePick(options, `carte-${day}`) || null;
  }, [souvenir, prayerOfDay, envieOfDay, day]);

  // ─── À raconter ───────────────────────────────────────────
  const [later, setLater] = useState<string[]>(laterDays);
  // Sur l'accueil, seulement de temps en temps (un jour sur trois) : la liste complète est dans Instants → À raconter.
  const showTellToday = Math.floor(Date.parse(`${day}T12:00:00Z`) / 86400000) % 3 === 0;
  const toTell = useMemo(() => {
    if (!Array.isArray(album) || !showTellToday) return null;
    const days = daysToTell(album, [...memories, ...drafts], day).filter((d) => !later.includes(d.day));
    return days.length ? { day: days[0].day, photos: days[0].photos, others: days.length - 1 } : null;
  }, [album, memories, drafts, later, day, showTellToday]);
  const putOff = (d: string) => {
    const next = [...later, d];
    setLater(next);
    try {
      localStorage.setItem(LATER_KEY, JSON.stringify(next));
    } catch {
      /* ignore */
    }
  };
  const keyDate = upcomingKeyDate();
  const keyDateDay = keyDate ? (keyDate.when === 'demain' ? todayKey(new Date(Date.now() + 86400000)) : day) : null;

  const quiz = quizPending();

  const answers = dailyAnswers();
  const qdjStatus = answers[me]
    ? other && answers[other] ? 'Vos deux réponses sont là' : `En attente de ${other}`
    : other && answers[other] ? `${other} a répondu, à toi !` : 'Pas encore répondu';
  const done = defiDone();
  const defiStatus = Object.values(done).every(Boolean) ? 'Relevé tous les deux' : done[me] ? `Fait pour toi, et ${other} ?` : 'À relever avant dimanche';

  const [togetherSince, setTogetherSinceState] = useState(getTogetherSince());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [dateInput, setDateInput] = useState(togetherSince || '');
  let pressTimer: ReturnType<typeof setTimeout> | null = null;

  return (
    <div className="stack page home">
      <header className="home-head">
        <div>
          <h1 className="home-title">{greeting()}{me ? `, ${me}` : ''}</h1>
          <button className="link-btn quiet" style={{ padding: '4px 0', textAlign: 'left' }} onClick={() => setShowDatePicker(true)}>
            {togetherSince ? `Ensemble depuis ${getFunDurationSince(togetherSince)}` : 'Depuis quand êtes-vous ensemble ?'}
          </button>
        </div>
        <button
          className="icon-btn"
          onClick={onCycleTheme}
          onTouchStart={() => (pressTimer = setTimeout(onOpenColorEditor, 600))}
          onTouchEnd={() => pressTimer && clearTimeout(pressTimer)}
          onContextMenu={(e) => { e.preventDefault(); onOpenColorEditor(); }}
          aria-label={`Thème ${THEME_LABELS[theme]}. Appui long pour régler les couleurs.`}
          title={`Thème : ${THEME_LABELS[theme]}`}
        >
          <Palette size={20} />
        </button>
      </header>

      {news.length > 0 && (
        <section className="news">
          <h2 className="section-title">Du nouveau de {other}</h2>
          {news.map((n, i) => (
            <button key={i} className="news-line" onClick={() => onNavigate(n.tab)}>
              <span className="news-dot" />
              <span><strong>{other}</strong> {n.text}</span>
            </button>
          ))}
        </section>
      )}

      <NotificationsNudge />

      {drafts.length > 0 && (
        <TodayCard icon={<PencilLine size={18} />} color={CONTEXT.instants}
          label={drafts.length > 1 ? `${drafts.length} brouillons pas finis` : 'Un brouillon pas fini'}
          text={drafts[0].title || drafts[0].text || 'Sans titre'} status="Visible seulement par toi" onClick={onOpenDrafts} />
      )}

      {(toTell || keyDate) && (
        <section className="stack-sm">
          <h2 className="section-title">À raconter</h2>
          {toTell && (
            <div className="today-card" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 12, cursor: 'default', ['--tone' as string]: CONTEXT.instants }}>
              <button onClick={() => onRaconter(toTell.day)} aria-label="Raconter cette journée"
                style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6, padding: 0, border: 'none', background: 'none', cursor: 'pointer' }}>
                {toTell.photos.slice(0, 3).map((p, i) => (
                  <span key={p.id} style={{ position: 'relative', aspectRatio: '1 / 1', borderRadius: 10, overflow: 'hidden', background: 'var(--paper2)' }}>
                    <img src={albumPhotoUrl(p.id)} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                    {i === 2 && toTell.photos.length > 3 && (
                      <span style={{ position: 'absolute', inset: 0, background: 'color-mix(in srgb, var(--context-instants) 80%, transparent)', color: '#FBF6EE', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 18 }}>
                        +{toTell.photos.length - 2}
                      </span>
                    )}
                  </span>
                ))}
              </button>
              <span className="today-body">
                <span className="today-label">Album TS · {new Date(`${toTell.day}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</span>
                <span className="today-text">{toTell.photos.length} photos de cette journée. On la raconte ?</span>
                {toTell.others > 0 && <span className="today-status">Et {toTell.others} autre{toTell.others > 1 ? 's' : ''} journée{toTell.others > 1 ? 's' : ''} à raconter</span>}
              </span>
              <span className="row">
                <Button onClick={() => onRaconter(toTell.day)}>Raconter ce moment</Button>
                <button className="link-btn quiet" onClick={() => putOff(toTell.day)}>Plus tard</button>
              </span>
            </div>
          )}
          {keyDate && keyDateDay && (
            <TodayCard icon={<Heart size={18} />} color={CONTEXT.priere}
              label={`${keyDate.when === 'demain' ? 'Demain' : "Aujourd'hui"}, ${keyDate.text}`}
              text="Un mot pour l'occasion ?" onClick={() => onRaconter(keyDateDay)} />
          )}
        </section>
      )}

      <section className="stack-sm">
        <h2 className="section-title">Aujourd'hui</h2>
        <TodayCard icon={<MessageCircleHeart size={18} />} color={CONTEXT.adeux} label="La question du jour" status={qdjStatus}
          text={questionOfDay(day, customQuestions.filter((q) => !q.theme.startsWith('__')).map((q) => q.question))}
          onClick={() => onNavigate('adeux', 'question-du-jour')} />
        <TodayCard icon={<Target size={18} />} color={CONTEXT.adeux} label="Le défi de la semaine" status={defiStatus}
          text={defiOfWeek(undefined, customDefis.map((d) => d.text))} onClick={() => onNavigate('adeux', 'defi-semaine')} />
        {quiz.length > 0 && (
          <TodayCard icon={<Split size={18} />} color={CONTEXT.adeux} label="Tu préfères"
            text={quiz[0].kind === 'play' ? `${other} a joué à « ${quiz[0].theme.title} ». À toi !` : `« ${quiz[0].theme.title} » : les résultats sont là`}
            status={quiz.length > 1 ? `Et ${quiz.length - 1} autre${quiz.length > 2 ? 's' : ''} thème${quiz.length > 2 ? 's' : ''} en attente` : undefined}
            onClick={() => onNavigate('adeux', `tu-preferes:${quiz[0].theme.id}`)} />
        )}
        {third === 'priere' && prayerOfDay && (
          <TodayCard icon={<HandHeart size={18} />} color={CONTEXT.priere} label="Prions pour" text={prayerOfDay.title} onClick={() => onNavigate('priere')} />
        )}
        {third === 'envie' && envieOfDay && (
          <TodayCard icon={<Sparkles size={18} />} color={CONTEXT.envies} label="Et si vous faisiez ça ?" text={envieOfDay.title} onClick={() => onNavigate('envies')} />
        )}
        {third === 'souvenir' && souvenir && (souvenir.m ? (
          <TodayCard icon={<ImageIcon size={18} />} color={CONTEXT.instants} label={souvenir.label} text={souvenir.m.title || souvenir.m.text} photo={memoryPhotos(souvenir.m)[0]} onClick={() => onNavigate('instants')} />
        ) : souvenir.photos && souvenir.photoDay && (
          <TodayCard icon={<ImageIcon size={18} />} color={CONTEXT.instants} label={souvenir.label}
            text={`${souvenir.photos.length} photo${souvenir.photos.length > 1 ? 's' : ''} de ce jour-là. On le raconte ?`}
            photo={albumPhotoUrl(souvenir.photos[0].id)} onClick={() => onRaconter(souvenir.photoDay!)} />
        ))}
      </section>

      <Modal isOpen={showDatePicker} onClose={() => setShowDatePicker(false)} title="Ensemble depuis…">
        <div className="stack">
          <input className="field" type="date" value={dateInput} onChange={(e) => setDateInput(e.target.value)} />
          <Button full disabled={!dateInput} onClick={() => { setTogetherSince(dateInput); setTogetherSinceState(dateInput); setShowDatePicker(false); }}>
            Enregistrer
          </Button>
        </div>
      </Modal>
    </div>
  );
};

const TodayCard: React.FC<{ icon: React.ReactNode; color: string; label: string; text: string; status?: string; photo?: string; onClick: () => void }> = ({
  icon, color, label, text, status, photo, onClick,
}) => (
  <button className="today-card" onClick={onClick} style={{ ['--tone' as string]: color }}>
    <span className="today-icon">{icon}</span>
    <span className="today-body">
      <span className="today-label">{label}</span>
      <span className="today-text">{text.length > 120 ? `${text.slice(0, 120)}…` : text}</span>
      {status && <span className="today-status">{status}</span>}
    </span>
    {photo ? <img className="today-photo" src={photo} alt="" /> : <ChevronRight size={18} className="today-chevron" />}
  </button>
);
