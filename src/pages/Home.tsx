import React, { useMemo, useState } from 'react';
import { Droplet, Palette, HandHeart, MessageCircleHeart, Target, Sparkles, ChevronRight, Heart, PencilLine, Check, PlayCircle, CloudSun, Mail, Image as ImageIcon } from 'lucide-react';
import { useMemoryStore } from '../stores/memoryStore';
import { useBucketStore } from '../stores/bucketStore';
import { usePrayerStore } from '../stores/prayerStore';
import { useCustomContentStore } from '../stores/customContentStore';
import { Button, Modal } from '../components/UI';
import { jeuxAMoi } from '../services/parties';
import { dessinsToGuess } from '../services/ensemble';
import { CONTEXT, ThemeName, THEME_LABELS } from '../theme';
import { getTogetherSince, setTogetherSince, getFunDurationSince } from '../services/togetherSince';
import { config } from '../services/api';
import { playersOrDefault } from '../services/settings';
import { PlanteDessin } from '../components/Plante';
import { NOM, TACHES, debutPlante, dues } from '../services/plante';
import { GameIcon } from '../components/GameIcon';
import { waitingForMe, questionOfDay, dailyAnswers, defiOfWeek, defiDone } from '../services/daily';
import { stablePick, todayKey } from '../services/time';
import { useAlbum, albumPhotoUrl, memoryPhotos, daysToTell, useMemoryPlace } from '../services/album';
import { upcomingKeyDate, nextKeyDate } from '../services/keyDates';
import { quizPending } from '../services/quiz';
import { NotificationsNudge } from '../components/Notifications';
import { Bubble, MiniBubble } from '../components/Bubble';
import { Envelope } from '../components/Mots';
import { useJours } from '../components/Jours';
import { allMots, canPense, dayLabel, fillOf, lastPensee, readLocal, sendPensee, souvenirOfDay, unreadMots, useBulleData, writeLocal, type Mot } from '../services/bulle';
import { buildRetro, retroToOffer } from '../services/retro';
import { showNotice } from '../stores/undoStore';

interface HomeProps {
  onNavigate: (tab: string, game?: string) => void;
  theme: ThemeName;
  onCycleTheme: () => void;
  onOpenColorEditor: () => void;
  /** Ouvre l'écriture d'un récit pour un jour donné. */
  onRaconter: (day: string) => void;
  /** Ouvre mes brouillons dans Instants. */
  onOpenDrafts: () => void;
  onOpenMemory: (id: string) => void;
  /** Le moment du jour (« meteo » : seulement cette étape). */
  onMoment: (only?: 'meteo') => void;
  /** Le calendrier « Nos jours », sur un mois ou sur un jour. */
  onJours: (start: string) => void;
  onMots: () => void;
  onReadMot: (m: Mot) => void;
  onRetro: (prefix: string) => void;
  onPlante: () => void;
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
const PENSEE_KEY = 'bulle_pensee_vue';
const RETRO_KEY = 'bulle_retro_vue';
const NEW_KEY = 'bulle_nouveautes_vues';
const NEW_VERSION = 'petunia';

// « Du nouveau » reste affiché le temps d'une visite, même en passant d'un onglet à l'autre.
// Au-delà d'une demi-heure, c'est une nouvelle visite.
let visit: { since: string; at: number } | null = null;
function lastVisit(): string {
  if (!visit || Date.now() - visit.at > 30 * 60 * 1000) {
    visit = { since: readLocal(LAST_SEEN_KEY) || new Date(Date.now() - 3 * 86400000).toISOString(), at: Date.now() };
    writeLocal(LAST_SEEN_KEY, new Date().toISOString());
  }
  return visit.since;
}

function greeting(): string {
  const h = new Date().getHours();
  if (h >= 5 && h < 12) return 'Bonjour';
  if (h >= 12 && h < 18) return 'Bel après-midi';
  if (h >= 18 && h < 23) return 'Bonsoir';
  return 'On ne dort pas ?';
}

export const HomePage: React.FC<HomeProps> = ({ onNavigate, theme, onCycleTheme, onOpenColorEditor, onRaconter, onOpenDrafts, onOpenMemory, onMoment, onJours, onMots, onReadMot, onRetro, onPlante }) => {
  const memories = useMemoryStore((s) => s.memories);
  const drafts = useMemoryStore((s) => s.drafts);
  const album = useAlbum();
  const envies = useBucketStore((s) => s.items);
  const prayers = usePrayerStore((s) => s.topics);
  const customQuestions = useCustomContentStore((s) => s.questions);
  const customDefis = useCustomContentStore((s) => s.defis);
  useBulleData();

  const me = config.me();
  const [other] = playersOrDefault().filter((p) => p !== me);
  const day = todayKey();

  // Dernière visite : lue une fois à l'ouverture, puis mise à jour.
  const [lastSeen] = useState(lastVisit);

  const news = useMemo(() => {
    if (!other) return [];
    const out: { at: string; text: string; tab: string; memory?: string }[] = [];
    envies.forEach((e) => {
      if (e.author === other && e.created_at > lastSeen) out.push({ at: e.created_at, text: `a ajouté l'envie « ${e.title} »`, tab: 'envies' });
      if (e.completed_by === other && e.completed_at && e.completed_at > lastSeen) out.push({ at: e.completed_at, text: `a coché « ${e.title} »`, tab: 'envies' });
    });
    prayers.forEach((p) => {
      if (p.author === other && p.created_at > lastSeen) out.push({ at: p.created_at, text: `a confié « ${p.title} »`, tab: 'priere' });
      if (p.answered_by === other && p.answered_at && p.answered_at > lastSeen) out.push({ at: p.answered_at, text: `a noté que « ${p.title} » est exaucé`, tab: 'priere' });
    });
    memories.forEach((m) => {
      if (m.author === other && m.created_at > lastSeen) out.push({ at: m.created_at, text: m.title ? `a raconté « ${m.title} »` : 'a gardé un nouvel instant', tab: 'instants', memory: m.id });
      (m.voices || []).forEach((v) => {
        if (v.author === other && v.at > lastSeen && m.author !== other) out.push({ at: v.at, text: `a ajouté sa version à « ${m.title || m.text.slice(0, 40)} »`, tab: 'instants', memory: m.id });
      });
    });
    return out.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 5);
  }, [envies, prayers, memories, other, lastSeen]);

  const prayerOfDay = stablePick(prayers.filter((p) => p.category === 'toport'), `priere-${day}`);
  const pending = envies.filter((e) => !e.completed);
  const envieOfDay = stablePick(pending.filter((e) => e.timing === 'ce_soir').length ? pending.filter((e) => e.timing === 'ce_soir') : pending, `envie-${day}`);
  const souvenir = useMemo(() => souvenirOfDay(memories, Array.isArray(album) ? album : null, day), [memories, day, album]);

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
  const dessins = dessinsToGuess();
  const jeux = jeuxAMoi();

  const answers = dailyAnswers();
  const qdjStatus = answers[me]
    ? other && answers[other] ? 'Vos deux réponses sont là' : 'Ta réponse est posée'
    : other && answers[other] ? `${other} a répondu, à toi !` : 'Quand tu veux';
  const late = waitingForMe().length;
  const done = defiDone();
  const defiStatus = Object.values(done).every(Boolean) ? 'Relevé tous les deux' : done[me] ? `Fait pour toi, et ${other} ?` : other && done[other] ? `${other} l'a relevé. Et toi ?` : 'Si ça vous tente';

  // ─── La bulle du jour ─────────────────────────────────────
  const jours = useJours('');
  // Seulement les journées vécues, sans date ni case vide : rien ne montre celles sans Bulle.
  const bulles = useMemo(() => [...jours.keys()].filter((d) => d < day).sort().slice(-6).reverse(), [jours, day]);
  const jour = jours.get(day);
  const mineDone = { meteo: !!jour?.meteo[me], question: !!answers[me] };
  const theirsDone = { meteo: !!jour?.meteo[other], question: !!answers[other] };
  const mySide = mineDone.meteo && mineDone.question;
  const theirSide = theirsDone.meteo && theirsDone.question;
  const full = mySide && theirSide;
  const motToday = allMots().filter((m) => todayKey(new Date(m.at)) === day);
  const hero = full
    ? { title: 'Votre bulle est complète', cta: 'Relire notre journée', run: () => onJours(day) }
    : mySide
      ? { title: `C'est posé. La suite quand ${other} voudra`, cta: 'Voir notre journée', run: () => onJours(day) }
      : { title: theirSide ? `${other} a mis sa part dans la bulle` : theirsDone.meteo || theirsDone.question ? `${other} a commencé la bulle` : 'Une minute pour vous deux ?', cta: mineDone.meteo || mineDone.question ? 'Continuer notre moment' : 'Commencer notre moment', run: () => onMoment() };

  const unread = unreadMots();
  const pensee = lastPensee(other);
  const [penseeSeen, setPenseeSeen] = useState(() => readLocal(PENSEE_KEY) || '');
  const showPensee = !!pensee && pensee > penseeSeen && Date.now() - Date.parse(pensee) < 24 * 3600 * 1000;
  const seePensee = () => { writeLocal(PENSEE_KEY, pensee!); setPenseeSeen(pensee!); };
  const [beat, setBeat] = useState(0);
  const pense = () => {
    if (!canPense()) { showNotice(`C'est déjà envoyé. ${other} le verra en ouvrant Bulle.`); return; }
    sendPensee();
    setBeat((n) => n + 1);
    showNotice('Ta pensée est partie.', undefined, undefined, 2500);
  };

  const placeOf = useMemoryPlace();
  const [retroSeen, setRetroSeen] = useState(() => readLocal(RETRO_KEY) || '');
  const retro = useMemo(() => {
    const offer = retroToOffer(day);
    if (!offer || offer.key === retroSeen) return null;
    const r = buildRetro(offer.prefix, { memories, envies, prieres: prayers, album: Array.isArray(album) ? album : null }, placeOf);
    return r.chapters >= 2 ? { ...offer, label: r.label, photo: r.photos[0] } : null;
  }, [day, retroSeen, memories, envies, prayers, album, placeOf]);
  const plante = dues().sort((a) => (a.k === 'eau' ? -1 : 0));
  const countdown = nextKeyDate();
  const [newSeen, setNewSeen] = useState(() => readLocal(NEW_KEY) === NEW_VERSION);

  const togetherSince = getTogetherSince();
  const since = useMemo(() => (togetherSince ? getFunDurationSince(togetherSince) : ''), [togetherSince]);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [dateInput, setDateInput] = useState(togetherSince || '');
  let pressTimer: ReturnType<typeof setTimeout> | null = null;

  return (
    <div className="stack page home">
      <header className="home-head">
        <div>
          <h1 className="home-title">{greeting()}{me ? `, ${me}` : ''}</h1>
          <button className="link-btn quiet" style={{ padding: '4px 0', textAlign: 'left' }} onClick={() => { setDateInput(togetherSince || ''); setShowDatePicker(true); }}>
            {togetherSince ? `Ensemble depuis ${since}` : 'Depuis quand êtes-vous ensemble ?'}
          </button>
        </div>
        <div className="row" style={{ alignItems: 'center', gap: 4 }}>
        <button className="plante-btn" onClick={onPlante} aria-label={plante.length ? `${NOM} : quelque chose à faire` : NOM}>
          <PlanteDessin size={46} />
          {(plante.length > 0 || !debutPlante()) && <i>{plante[0]?.k === 'eau' ? <Droplet size={12} fill="currentColor" /> : <Sparkles size={12} />}</i>}
        </button>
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
        </div>
      </header>

      {unread[0] && (
        <button className="mot-card" onClick={() => onReadMot(unread[0])}>
          <Envelope size={76} />
          <span><strong>Un mot de {unread[0].from}</strong>{unread.length > 1 ? `Et ${unread.length - 1} autre${unread.length > 2 ? 's' : ''} à ouvrir` : "Touche pour l'ouvrir"}</span>
        </button>
      )}
      {showPensee && (
        <button className="pensee" onClick={seePensee}>
          <Heart size={18} fill="currentColor" /> {other} pense à toi <small>{new Date(pensee!).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</small>
        </button>
      )}

      <section className="bulle-hero" aria-label="La bulle du jour">
        <button key={beat} className={`pense-btn${beat ? ' beat' : ''}`} onClick={pense}><Heart size={16} fill="currentColor" /> Je pense à toi</button>
        <Bubble jour={jour} onClick={hero.run} label={hero.cta} />
        <h2>{hero.title}</h2>
        <Button full size="lg" variant={mySide ? 'secondary' : 'primary'} style={mySide ? { border: '1px solid var(--border)' } : { background: CONTEXT.adeux }} onClick={hero.run}>{hero.cta}</Button>
        <div className="gestes">
          <Geste icon={<CloudSun size={18} />} label="Météo" me={mineDone.meteo} them={theirsDone.meteo} other={other} onClick={() => onMoment('meteo')} />
          <Geste icon={<MessageCircleHeart size={18} />} label="Question" me={mineDone.question} them={theirsDone.question} other={other} onClick={() => onNavigate('adeux', 'question-du-jour')} />
          <Geste icon={<Mail size={18} />} label="Petit mot" me={motToday.some((m) => m.from === me)} them={motToday.some((m) => m.from === other)} other={other} onClick={onMots} />
        </div>
      </section>

      {(bulles.length > 0 || countdown) && <section className="stack-sm">
        {bulles.length > 0 && (
          <>
            <h2 className="section-title">Nos dernières bulles</h2>
            <div className="bulles">
              {bulles.map((d) => (
                <button key={d} onClick={() => onJours(d)} aria-label={dayLabel(d)}><MiniBubble jour={jours.get(d)} /></button>
              ))}
            </div>
          </>
        )}
        {countdown && <p className="muted small"><Heart size={13} style={{ verticalAlign: -2, marginRight: 6 }} />{countdown.text} dans {countdown.days} jours</p>}
      </section>}

      {retro && (
        <button className="retro-card" onClick={() => { writeLocal(RETRO_KEY, retro.key); setRetroSeen(retro.key); onRetro(retro.prefix); }}>
          {retro.photo && <img src={retro.photo} alt="" />}
          <span><strong>{retro.label}, en bulles</strong>Vos plus beaux moments, à regarder à deux</span>
          <PlayCircle size={34} />
        </button>
      )}

      {!newSeen && (
        <section className="news">
          <h2 className="section-title">Nouveau dans Bulle</h2>
          <p className="muted ink">Pétunia a sa page ! Touche son icône, en haut de l'accueil : Bulle vous dit quand l'arroser, la nourrir ou la rempoter. Et dans le moment du jour, les cartes et les questions, une tape à gauche revient, une tape à droite avance.</p>
          <button className="link-btn" style={{ alignSelf: 'flex-start', padding: '6px 0' }} onClick={() => { writeLocal(NEW_KEY, NEW_VERSION); setNewSeen(true); }}>Compris</button>
        </section>
      )}

      {news.length > 0 && (
        <section className="news">
          <h2 className="section-title">Du nouveau de {other}</h2>
          {news.map((n, i) => (
            <button key={i} className="news-line" onClick={() => (n.memory ? onOpenMemory(n.memory) : onNavigate(n.tab))}>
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
        <h2 className="section-title">Aussi aujourd'hui</h2>
        {plante[0] && <TodayCard icon={<PlanteDessin size={34} />} color={CONTEXT.instants} label={NOM} text={plante[0].k === 'eau' ? 'Elle a peut-être soif' : TACHES[plante[0].k].nom} status="Quand vous voulez" onClick={onPlante} />}
        {fillOf(jour) < 1 && <TodayCard icon={<MessageCircleHeart size={18} />} color={CONTEXT.adeux} label="La question du jour" status={qdjStatus}
          text={questionOfDay(day, customQuestions.filter((q) => !q.theme.startsWith('__')).map((q) => q.question))}
          onClick={() => onNavigate('adeux', 'question-du-jour')} />}
        {answers[me] && late > 0 && <TodayCard icon={<MessageCircleHeart size={18} />} color={CONTEXT.adeux} label={`${other} a répondu`}
          text={late > 1 ? `${late} questions des jours passés` : "Une question d'un jour passé"} status="Si tu veux y répondre" onClick={() => onNavigate('adeux', 'question-du-jour')} />}
        <TodayCard icon={<Target size={18} />} color={CONTEXT.adeux} label="Le défi de la semaine" status={defiStatus}
          text={defiOfWeek(undefined, customDefis.map((d) => d.text))} onClick={() => onNavigate('adeux', 'defi-semaine')} />
        {dessins.length > 0 && (
          <TodayCard icon={<GameIcon id="dessine" size={28} />} color={CONTEXT.adeux} label="Dessine, je devine" text={`${dessins[0].from} t'a fait un dessin. Tu devines ?`} onClick={() => onNavigate('adeux', 'dessine')} />
        )}
        {jeux.map((j) => <TodayCard key={j.game} icon={<GameIcon id={j.game} size={28} />} color={CONTEXT.adeux} label={j.label} text={j.text} onClick={() => onNavigate('adeux', j.game)} />)}
        {quiz.length > 0 && (
          <TodayCard icon={<GameIcon id="tu-preferes" size={28} />} color={CONTEXT.adeux} label="Cozy"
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
          <TodayCard icon={<ImageIcon size={18} />} color={CONTEXT.instants} label={souvenir.label} text={souvenir.m.title || souvenir.m.text} photo={memoryPhotos(souvenir.m)[0]} onClick={() => onOpenMemory(souvenir.m!.id)} />
        ) : souvenir.photos && souvenir.photoDay && (
          <TodayCard icon={<ImageIcon size={18} />} color={CONTEXT.instants} label={souvenir.label}
            text={`${souvenir.photos.length} photo${souvenir.photos.length > 1 ? 's' : ''} de ce jour-là. On le raconte ?`}
            photo={albumPhotoUrl(souvenir.photos[0].id)} onClick={() => onRaconter(souvenir.photoDay!)} />
        ))}
      </section>

      <Modal isOpen={showDatePicker} onClose={() => setShowDatePicker(false)} title="Ensemble depuis…">
        <div className="stack">
          <input className="field" type="date" value={dateInput} onChange={(e) => setDateInput(e.target.value)} />
          <Button full disabled={!dateInput} onClick={() => { setTogetherSince(dateInput); setShowDatePicker(false); }}>
            Enregistrer
          </Button>
        </div>
      </Modal>
    </div>
  );
};

/** Un geste du jour, avec un point pour chacun de vous deux. */
const Geste: React.FC<{ icon: React.ReactNode; label: string; me: boolean; them: boolean; other: string; onClick: () => void }> = ({ icon, label, me, them, other, onClick }) => (
  <button onClick={onClick} aria-label={`${label} : toi ${me ? 'fait' : 'à faire'}, ${other} ${them ? 'fait' : 'pas encore'}`}>
    {icon}<span>{label}</span>
    <span className="geste-dots"><i className={me ? 'me on' : 'me'}>{me && <Check size={9} strokeWidth={4} />}</i><i className={them ? 'them on' : 'them'}>{them && <Check size={9} strokeWidth={4} />}</i></span>
  </button>
);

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
