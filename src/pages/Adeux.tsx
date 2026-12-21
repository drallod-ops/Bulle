import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Shuffle, Users, Split, Timer, Brain, Target, MessageCircleHeart, BookOpen, Images, RefreshCw, Check, Lock, ListChecks, X, Undo2 } from 'lucide-react';
import { Button, Modal } from '../components/UI';
import { useMemoryStore } from '../stores/memoryStore';
import { useGameStore } from '../stores/gameStore';
import { useCustomContentStore } from '../stores/customContentStore';
import {
  DEFAULT_GAMES,
  DUREE_LABELS,
  JE_PENSE_ITEMS,
  categoryOf,
  QUI_CONNAIT_THEMES,
  ET_SI_QUESTIONS,
  DEFIS,
  TU_PREFERES,
  CHRONO_CATEGORIES,
  VERSETS,
  type Duree,
  type SessionResult,
} from '../services/adeuxContent';
import { pickRandom, pickFresh, shuffle } from '../services/random';
import { playersOrDefault } from '../services/settings';
import { config, refresh, onRefresh } from '../services/api';
import { useAlbum, albumPhotoUrl } from '../services/album';
import {
  questionOfDay, dailyAnswers, answerDay, dailyHistory, canChangeQuestion, changeQuestion, waitingForMe,
  defiOfWeek, defiPool, defiDone, setDefiDone, defiStreak, changeDefi,
} from '../services/daily';
import { formatDate, todayKey } from '../services/time';
import { persoJePense, persoTuPreferes, isQuestionTheme } from '../services/perso';
import type { Memory, CustomQuestion, CustomDefi } from '../types';
import { exportForClaude } from '../services/questionBank';
import { showNotice } from '../stores/undoStore';
import { toSort, keptQuestions, keep, skip, undo, forget, importCandidates, tonOf, defisToSort, keptDefis, keepDefi, skipDefi, undoDefi, forgetDefi, importDefis } from '../services/questionBank';
import { CONTEXT } from '../theme';

type Prefill = { text: string; source_id: string };
type FinishFn = (summary?: string, result?: SessionResult) => void;
interface ExperienceProps {
  onFinish: FinishFn;
  onCreateMemoryFor?: (prefill: Prefill) => void;
}

const ICONS: Record<string, LucideIcon> = { Users, Split, Timer, Brain, Target, MessageCircleHeart, BookOpen, Images, ListChecks };
const gameName = (id: string) =>
  DEFAULT_GAMES.find((g) => g.id === id)?.name ||
  ({ 'photo-mystere': 'Photo mystère', chronologie: 'Chronologie', 'et-si': 'Et si…', defis: 'Défis', 'le-hasard': 'Le hasard' } as Record<string, string>)[id] ||
  id;

/** Re-rend le composant quand des données fraîches arrivent du Sheets. */
function useRefreshTick() {
  const [tick, setTick] = useState(0);
  useEffect(() => onRefresh(() => setTick((t) => t + 1)), []);
  return [tick, () => setTick((t) => t + 1)] as const;
}

// ─── Page ─────────────────────────────────────────────────────
export const AdeuxPage: React.FC<{ onCreateMemoryFor?: (prefill: Prefill) => void; initialGame?: string | null }> = ({ onCreateMemoryFor, initialGame }) => {
  const [activeId, setActiveId] = useState<string | null>(initialGame || null);
  const [duree, setDuree] = useState<Duree | 'tout'>('tout');
  const logSession = useGameStore((s) => s.logSession);
  const games = DEFAULT_GAMES.filter((g) => duree === 'tout' || g.duree.includes(duree));

  useEffect(() => {
    if (initialGame) setActiveId(initialGame);
  }, [initialGame]);

  return (
    <div className="stack page">
      <div>
        <p className="muted" style={{ marginBottom: 10 }}>Vous avez combien de temps ?</p>
        <div className="filters">
          {(['tout', 'rapide', 'moyen', 'soiree'] as const).map((d) => (
            <button key={d} className={duree === d ? 'on' : ''} onClick={() => setDuree(d)}>
              {d === 'tout' ? 'Tout' : DUREE_LABELS[d]}
            </button>
          ))}
        </div>
      </div>

      <div className="row">
        <Button full style={{ background: CONTEXT.adeux, color: '#FBF6EE', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
          onClick={() => setActiveId(pickRandom(games.map((g) => g.id)))}>
          <Shuffle size={16} /> Au hasard
        </Button>
      </div>

      <div className="game-grid">
        {games.map((game) => {
          const Icon = ICONS[game.icon] || Users;
          return (
            <button key={game.id} className="game-tile" onClick={() => setActiveId(game.id)}>
              <span className="game-icon"><Icon size={20} /></span>
              <span className="game-name">{game.name}</span>
              <span className="game-desc">{game.description}</span>
              {game.distance && <span className="chip">Aussi à distance</span>}
            </button>
          );
        })}
      </div>

      <ExperienceModal
        activeId={activeId}
        onClose={() => setActiveId(null)}
        onDone={(summary, result) => activeId && logSession(activeId, summary, result)}
        onCreateMemoryFor={onCreateMemoryFor}
      />

    </div>
  );
};

// ─── Briques communes ────────────────────────────────────────
const ExperienceModal: React.FC<{ activeId: string | null; onClose: () => void; onDone: FinishFn; onCreateMemoryFor?: (p: Prefill) => void }> = ({
  activeId, onClose, onDone, onCreateMemoryFor,
}) => {
  const game = DEFAULT_GAMES.find((g) => g.id === activeId) || null;
  const finish: FinishFn = (summary, result) => {
    if (summary || result) onDone(summary, result);
    onClose();
  };
  const props = { onFinish: finish, onCreateMemoryFor };
  return (
    <Modal isOpen={!!game} onClose={onClose} title={game?.name}>
      {activeId === 'question-du-jour' && <QuestionDuJour {...props} />}
      {activeId === 'defi-semaine' && <DefiSemaine {...props} />}
      {activeId === 'tri-questions' && <TriQuestions />}
      {activeId === 'qui-connait-mieux' && <QuiConnait {...props} />}
      {activeId === 'tu-preferes' && <TuPreferes {...props} />}
      {activeId === 'verset' && <VersetACompleter {...props} />}
      {activeId === 'souvenirs' && <NosSouvenirs {...props} />}
      {activeId === 'je-pense' && <JePense {...props} />}
      {activeId === 'chrono-mots' && <ChronoMots {...props} />}
    </Modal>
  );
};

function useScores() {
  const players = playersOrDefault();
  const [scores, setScores] = useState<Record<string, number>>({ [players[0]]: 0, [players[1]]: 0 });
  const add = (player: string, pts = 1) => setScores((s) => ({ ...s, [player]: (s[player] || 0) + pts }));
  return { players, scores, add, hasPoints: Object.values(scores).some((v) => v > 0) };
}

const ScoreStrip: React.FC<{ scores: Record<string, number>; turn?: string }> = ({ scores, turn }) => (
  <div className="score-strip">
    {Object.entries(scores).map(([name, pts]) => (
      <div key={name} className={`score-cell${turn === name ? ' turn' : ''}`}>
        <span className="name">{name}</span>
        <span className="pts">{pts}</span>
      </div>
    ))}
  </div>
);

const KeepMoment: React.FC<{ onCreateMemoryFor?: (p: Prefill) => void; prefill: Prefill }> = ({ onCreateMemoryFor, prefill }) =>
  onCreateMemoryFor ? <button className="link-btn" onClick={() => onCreateMemoryFor(prefill)}>Garder cet instant</button> : null;

const Empty: React.FC<{ text: string; onClose: () => void }> = ({ text, onClose }) => (
  <div className="stack">
    <p className="muted">{text}</p>
    <Button full variant="secondary" onClick={onClose}>Fermer</Button>
  </div>
);

const PrimaryBtn: React.FC<React.ComponentProps<typeof Button>> = ({ style, ...rest }) => (
  <Button full {...rest} style={{ background: CONTEXT.adeux, color: '#FBF6EE', ...style }} />
);

/**
 * Bas de jeu commun : l'action pour continuer est le gros bouton,
 * « Terminer la partie » n'est qu'un lien discret en dessous.
 */
const GameFooter: React.FC<{ nextLabel: string; onNext: () => void; nextDisabled?: boolean; onEnd: () => void; endLabel?: string }> = ({
  nextLabel, onNext, nextDisabled, onEnd, endLabel = 'Terminer la partie',
}) => (
  <div className="stack-sm">
    <PrimaryBtn onClick={onNext} disabled={nextDisabled}>{nextLabel}</PrimaryBtn>
    <button className="link-btn quiet" onClick={onEnd}>{endLabel}</button>
  </div>
);

// ─── La question du jour (à distance) ────────────────────────
const QuestionDuJour: React.FC<ExperienceProps> = () => {
  const [, bump] = useRefreshTick();
  const custom = useCustomContentStore((s) => s.questions).filter((q) => isQuestionTheme(q.theme)).map((q) => q.question);
  const me = config.me();
  const [other] = playersOrDefault().filter((p) => p !== me);
  const question = questionOfDay(undefined, custom);
  const answers = dailyAnswers();
  const [syncing, setSyncing] = useState(false);
  const [showPast, setShowPast] = useState(false);
  const mine = answers[me];
  const theirs = other ? answers[other] : undefined;
  const late = waitingForMe();

  const sync = async () => {
    setSyncing(true);
    await refresh().catch(() => undefined);
    setSyncing(false);
  };

  return (
    <div className="stack">
      <div className="stack-sm">
        <p className="prompt-box">{question}</p>
        {canChangeQuestion() ? (
          <button className="link-btn quiet" style={{ alignSelf: 'flex-start' }} onClick={() => { changeQuestion(custom); bump(); }}>
            <Shuffle size={14} style={{ verticalAlign: -2, marginRight: 4 }} />Autre question
          </button>
        ) : (
          <p className="muted small" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <Lock size={13} /> {mine ? 'Tu as répondu' : `${other} a répondu`} : la question ne change plus.
          </p>
        )}
      </div>
      <DayAnswer day={todayKey()} custom={custom} mine={mine} theirs={theirs} other={other} onAnswered={bump} />
      {mine && !theirs && (
        <Button variant="secondary" full onClick={sync} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
          <RefreshCw size={15} /> {syncing ? 'Vérification…' : 'Vérifier'}
        </Button>
      )}
      {late.length > 0 && (
        <div className="stack-sm divider">
          <p className="ink" style={{ margin: 0, fontWeight: 700 }}>{other} t'attend aussi ici</p>
          {late.map((day) => {
            const a = dailyAnswers(day);
            return (
              <div key={day} className="past stack-sm">
                <p className="item-meta">{formatDate(day)}</p>
                <p className="item-title">{questionOfDay(day, custom)}</p>
                <DayAnswer day={day} custom={custom} mine={a[me]} theirs={other ? a[other] : undefined} other={other} onAnswered={bump} />
              </div>
            );
          })}
        </div>
      )}
      <button className="link-btn quiet" onClick={() => setShowPast((v) => !v)}>{showPast ? 'Masquer nos réponses passées' : 'Nos réponses passées'}</button>
      {showPast && <PastQuestions custom={custom} />}
    </div>
  );
};

/** Répondre à la question d'un jour ; la réponse de l'autre reste floutée tant qu'on n'a pas répondu. */
const DayAnswer: React.FC<{ day: string; custom: string[]; mine?: string; theirs?: string; other?: string; onAnswered: () => void }> = ({
  day, custom, mine, theirs, other, onAnswered,
}) => {
  const [draft, setDraft] = useState('');
  const send = () => {
    if (!draft.trim()) return;
    answerDay(draft, day, custom);
    setDraft('');
    onAnswered();
  };
  if (mine) {
    return (
      <div className="stack-sm">
        <div className="answer"><span className="answer-who">Toi</span>{mine}</div>
        {theirs ? <div className="answer"><span className="answer-who">{other}</span>{theirs}</div> : <p className="muted">En attente de la réponse de {other}.</p>}
      </div>
    );
  }
  return (
    <div className="stack-sm">
      {theirs && (
        <div className="answer" style={{ position: 'relative', overflow: 'hidden' }}>
          <span className="answer-who">{other}</span>
          <span aria-hidden="true" style={{ filter: 'blur(6px)', userSelect: 'none' }}>{'Sa réponse se dévoile quand tu as répondu.'}</span>
          <span style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 14 }}>
            Réponds pour découvrir sa réponse
          </span>
        </div>
      )}
      <textarea className="field" rows={3} placeholder="Ta réponse…" value={draft} onChange={(e) => setDraft(e.target.value)} />
      {!theirs && <p className="muted small">{other} ne verra ta réponse qu'après avoir répondu à son tour.</p>}
      <PrimaryBtn onClick={send} disabled={!draft.trim()}>Répondre</PrimaryBtn>
    </div>
  );
};

const PastQuestions: React.FC<{ custom: string[] }> = ({ custom }) => {
  const history = dailyHistory();
  if (!history.length) return <p className="muted small">Les questions auxquelles vous aurez répondu tous les deux apparaîtront ici.</p>;
  return (
    <div className="stack-sm">
      {history.slice(0, 30).map(({ day, answers }) => (
        <div key={day} className="past">
          <p className="item-meta">{formatDate(day)}</p>
          <p className="item-title">{questionOfDay(day, custom)}</p>
          {Object.entries(answers).map(([who, a]) => <p key={who} className="muted"><strong className="ink">{who} :</strong> {a}</p>)}
        </div>
      ))}
    </div>
  );
};

// ─── Sélectionne tes questions (chacun de son côté) ──────────
const SWIPE = 90;

type TriKind = 'questions' | 'defis';
interface TriItem { id: string; text: string; tag?: string | null; author?: string; raw: CustomQuestion | CustomDefi }

/** Les deux tris (questions, défis) partagent le même écran. */
const TRI: Record<TriKind, {
  label: string; one: string; many: string; where: string; help: string; placeholder: string;
  toSort: (me: string) => TriItem[]; kept: () => TriItem[];
  keep: (i: TriItem) => void; skip: (i: TriItem, me: string) => void; undo: (i: TriItem, me: string, kept: boolean) => void;
  forget: (i: TriItem) => void; add: (raw: string) => number;
}> = {
  questions: {
    label: 'Questions', one: 'question', many: 'questions', where: 'la question du jour et « À propos de toi »',
    help: 'Colle une liste : une question par ligne. Un titre « ## Légère » ou « ## Profonde » range les questions qui suivent.',
    placeholder: '## Légère\nQuel plat…\n## Profonde\nQu’est-ce qui…',
    toSort: (me) => toSort(me).map(qItem), kept: () => keptQuestions().map(qItem),
    keep: (i) => keep(i.raw as CustomQuestion), skip: (i, me) => skip(i.raw as CustomQuestion, me),
    undo: (i, me, k) => undo(i.raw as CustomQuestion, me, k), forget: (i) => forget(i.raw as CustomQuestion), add: importCandidates,
  },
  defis: {
    label: 'Défis', one: 'défi', many: 'défis', where: 'le défi de la semaine',
    help: 'Colle une liste : un défi par ligne.',
    placeholder: 'Préparer le petit-déjeuner de l’autre…\nÉcrire un mot doux…',
    toSort: (me) => defisToSort(me).map(dItem), kept: () => keptDefis().map(dItem),
    keep: (i) => keepDefi(i.raw as CustomDefi), skip: (i, me) => skipDefi(i.raw as CustomDefi, me),
    undo: (i, me, k) => undoDefi(i.raw as CustomDefi, me, k), forget: (i) => forgetDefi(i.raw as CustomDefi), add: importDefis,
  },
};
function qItem(q: CustomQuestion): TriItem { return { id: q.id, text: q.question, tag: tonOf(q), author: q.author, raw: q }; }
function dItem(d: CustomDefi): TriItem { return { id: d.id, text: d.text, tag: 'Défi de la semaine', author: d.author, raw: d }; }

const TriQuestions: React.FC = () => {
  const [, bump] = useRefreshTick();
  const reloadCustom = useCustomContentStore((s) => s.loadCustomContent);
  const me = config.me();
  const [kind, setKind] = useState<TriKind>('questions');
  // Liste commune : on récupère tout de suite les choix de l'autre.
  useEffect(() => {
    const sync = () => refresh().catch(() => undefined);
    sync();
    const id = setInterval(() => document.visibilityState === 'visible' && sync(), 30000);
    return () => clearInterval(id);
  }, []);
  const t = TRI[kind];
  const queue = t.toSort(me);
  const kept = t.kept();
  const current = queue[0];
  const [last, setLast] = useState<{ item: TriItem; kind: TriKind; kept: boolean } | null>(null);
  const [dx, setDx] = useState(0);
  const startX = useRef<number | null>(null);
  const [view, setView] = useState<'tri' | 'ajout' | 'gardees'>('tri');
  const [pasted, setPasted] = useState('');
  const [added, setAdded] = useState<number | null>(null);
  const plural = (n: number, w: string) => `${n} ${w}${n > 1 ? 's' : ''}`;
  const keptWord = (n: number) => (kind === 'questions' ? plural(n, 'gardée') : plural(n, 'gardé'));

  const decide = (yes: boolean) => {
    if (!current) return;
    if (yes) t.keep(current);
    else t.skip(current, me);
    setLast({ item: current, kind, kept: yes });
    setDx(0);
    bump();
    reloadCustom();
  };
  const onDown = (e: React.PointerEvent) => { startX.current = e.clientX; };
  const onMove = (e: React.PointerEvent) => { if (startX.current !== null) setDx(e.clientX - startX.current); };
  const onUp = () => {
    if (startX.current === null) return;
    startX.current = null;
    if (dx > SWIPE) decide(true);
    else if (dx < -SWIPE) decide(false);
    else setDx(0);
  };

  const switcher = (
    <div className="row" role="tablist" aria-label="Que trier ?">
      {(Object.keys(TRI) as TriKind[]).map((k) => (
        <button key={k} role="tab" aria-selected={kind === k} className={kind === k ? 'chip-accent grow' : 'link-btn quiet grow'}
          style={{ padding: '8px 12px', borderRadius: 999, fontWeight: 700 }}
          onClick={() => { setKind(k); setView('tri'); setDx(0); setAdded(null); }}>
          {TRI[k].label} ({TRI[k].toSort(me).length})
        </button>
      ))}
    </div>
  );

  if (view === 'ajout') {
    return (
      <div className="stack">
        {switcher}
        <p className="muted">{t.help}</p>
        <textarea className="field" rows={10} value={pasted} onChange={(e) => { setPasted(e.target.value); setAdded(null); }} placeholder={t.placeholder} />
        {added !== null && <p className="ink" style={{ margin: 0 }}>{plural(added, t.one)} ajouté{kind === 'questions' ? 'e' : ''}{added > 1 ? 's' : ''} au tri.</p>}
        <PrimaryBtn disabled={!pasted.trim()} onClick={() => { setAdded(t.add(pasted)); setPasted(''); bump(); }}>Ajouter au tri</PrimaryBtn>
        <button className="link-btn quiet" onClick={() => setView('tri')}>Retour au tri</button>
      </div>
    );
  }

  if (view === 'gardees') {
    return (
      <div className="stack">
        {switcher}
        <p className="muted">{plural(kept.length, t.one)} {keptWord(kept.length).split(' ')[1]}. {kind === 'questions' ? 'Elles sortent' : 'Ils sortent'} dans {t.where}.</p>
        <div className="stack-sm">
          {kept.map((i) => (
            <div key={i.id} className="past" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <span style={{ flex: 1 }}>
                <span className="item-meta" style={{ display: 'block' }}>{i.author ? `Gardé${kind === 'questions' ? 'e' : ''} par ${i.author}` : ''}</span>
                <span className="item-title">{i.text}</span>
              </span>
              <button className="link-btn quiet" onClick={() => { t.forget(i); bump(); reloadCustom(); }} aria-label={`Retirer ce ${t.one}`}>Retirer</button>
            </div>
          ))}
        </div>
        <button className="link-btn quiet" onClick={() => setView('tri')}>Retour au tri</button>
      </div>
    );
  }

  return (
    <div className="stack">
      {switcher}
      <p className="muted small">{queue.length} à trier pour toi · {keptWord(kept.length)}. Liste commune : ce que l’un de vous garde ou écarte vaut pour les deux.</p>
      {current ? (
        <>
          <div
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={() => { startX.current = null; setDx(0); }}
            style={{
              touchAction: 'pan-y', userSelect: 'none', cursor: 'grab',
              transform: `translateX(${dx}px) rotate(${dx / 25}deg)`,
              transition: startX.current === null ? 'transform 0.2s ease-out' : 'none',
              borderColor: dx > SWIPE / 2 ? 'var(--accent)' : dx < -SWIPE / 2 ? 'var(--context-adeux)' : undefined,
            }}
            className="prompt-box big"
          >
            {kind === 'defis' && current.tag && <span className="chip-accent" style={{ display: 'inline-block', marginBottom: 12, fontSize: 13 }}>{current.tag}</span>}
            <span style={{ display: 'block' }}>{current.text}</span>
          </div>
          <p className="muted small center">Glisse à droite pour garder, à gauche pour écarter.</p>
          <div className="row">
            <Button full variant="secondary" onClick={() => decide(false)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              <X size={18} /> Écarter
            </Button>
            <PrimaryBtn onClick={() => decide(true)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, background: 'var(--accent)' }}>
              <Check size={18} /> Garder
            </PrimaryBtn>
          </div>
        </>
      ) : (
        <p className="prompt-box">Plus rien à trier pour toi. {kept.length ? `Vos ${t.many} gardés sont prêts.`.replace('gardés', kind === 'questions' ? 'gardées' : 'gardés') : 'Ajoute une liste pour commencer.'}</p>
      )}
      {last && last.kind === kind && (
        <button className="link-btn quiet" onClick={() => { TRI[last.kind].undo(last.item, me, last.kept); setLast(null); bump(); reloadCustom(); }}>
          <Undo2 size={14} style={{ verticalAlign: -2, marginRight: 4 }} />Annuler « {last.kept ? 'gardé' : 'écarté'}{kind === 'questions' ? 'e' : ''} »
        </button>
      )}
      <div className="row">
        <button className="link-btn quiet grow" onClick={() => setView('gardees')}>{t.label} {kind === 'questions' ? 'gardées' : 'gardés'}</button>
        <button className="link-btn quiet grow" onClick={() => setView('ajout')}>+ Ajouter des {t.many}</button>
      </div>
      <button className="link-btn quiet" onClick={() => copyForClaude()}>Copier pour Claude</button>
    </div>
  );
};

/** Copie le bilan du tri (gardé / écarté), à coller dans la conversation avec Claude. */
async function copyForClaude() {
  const text = exportForClaude();
  try {
    await navigator.clipboard.writeText(text);
    showNotice('Copié. Colle-le dans la conversation avec Claude.');
  } catch {
    // Copie refusée : on propose le partage du téléphone.
    try {
      await navigator.share({ text });
    } catch {
      showNotice('Impossible de copier sur ce téléphone.');
    }
  }
}

// ─── Le défi de la semaine ───────────────────────────────────
const DefiSemaine: React.FC<ExperienceProps> = ({ onCreateMemoryFor }) => {
  const [, bump] = useRefreshTick();
  const customDefis = useCustomContentStore((s) => s.defis).map((d) => d.text);
  const addDefi = useCustomContentStore((s) => s.addDefi);
  const me = config.me();
  const defi = defiOfWeek(undefined, customDefis);
  const done = defiDone();
  const streak = defiStreak();
  const [showAdd, setShowAdd] = useState(false);
  const [newDefi, setNewDefi] = useState('');
  const both = Object.values(done).every(Boolean);

  return (
    <div className="stack">
      <p className="prompt-box">{defi}</p>
      <div className="row">
        {Object.entries(done).map(([name, ok]) => (
          <button key={name} className={`choice${ok ? ' good' : ''}`} disabled={name !== me} onClick={() => { setDefiDone(!ok); bump(); }}
            style={{ opacity: name !== me && !ok ? 0.7 : 1 }}>
            {ok ? <Check size={15} style={{ verticalAlign: -2 }} /> : null} {name}
            <span className="muted small" style={{ display: 'block' }}>{ok ? 'relevé' : name === me ? 'Toucher quand c’est fait' : 'pas encore'}</span>
          </button>
        ))}
      </div>
      {both && <p className="ink center" style={{ margin: 0 }}>Défi relevé tous les deux cette semaine.</p>}
      {streak >= 2 && <p className="muted center">{streak} semaines d'affilée.</p>}
      <KeepMoment onCreateMemoryFor={onCreateMemoryFor} prefill={{ text: defi, source_id: 'defi-semaine' }} />
      <div className="row">
        <button className="link-btn quiet grow" onClick={() => { changeDefi(pickFresh('defis', defiPool(customDefis).filter((d) => d !== defi))!); bump(); }}>
          Changer de défi
        </button>
        <button className="link-btn quiet grow" onClick={() => setShowAdd((v) => !v)}>+ Proposer un défi</button>
      </div>
      {showAdd && (
        <div className="row divider">
          <input className="field grow" type="text" placeholder="Votre défi…" value={newDefi} onChange={(e) => setNewDefi(e.target.value)} />
          <Button size="sm" onClick={async () => { if (newDefi.trim()) { await addDefi(newDefi.trim()); setNewDefi(''); setShowAdd(false); } }}>Ajouter</Button>
        </div>
      )}
    </div>
  );
};

// ─── À propos de toi (avec les « Et si… ») ───────────────────
const ET_SI_THEME = 'Et si…';

const QuiConnait: React.FC<ExperienceProps> = ({ onFinish, onCreateMemoryFor }) => {
  const customQuestions = useCustomContentStore((s) => s.questions);
  const addQuestion = useCustomContentStore((s) => s.addQuestion);
  // Thèmes intégrés + thèmes perso ajoutés dans le Sheets (ex. « Notre histoire »), en premier.
  const customThemes = [...new Set(customQuestions.map((q) => q.theme).filter((t) => isQuestionTheme(t) && !(t in QUI_CONNAIT_THEMES) && t !== ET_SI_THEME))];
  const themes = [...customThemes, ...Object.keys(QUI_CONNAIT_THEMES), ET_SI_THEME];
  const [themeFilter, setThemeFilter] = useState<string>('tous');
  const [count, setCount] = useState(1);

  const pool = (theme: string) => [
    ...(theme === ET_SI_THEME ? ET_SI_QUESTIONS : QUI_CONNAIT_THEMES[theme] || []),
    ...customQuestions.filter((q) => q.theme === theme).map((q) => q.question),
  ];
  const draw = (filter = themeFilter) => {
    const theme = filter === 'tous' ? pickRandom(themes)! : filter;
    return { theme, question: pickFresh(`qui-${theme}`, pool(theme))! };
  };
  const [current, setCurrent] = useState(() => draw());
  const [showAdd, setShowAdd] = useState(false);
  const [newTheme, setNewTheme] = useState(themes[0]);
  const [newQuestion, setNewQuestion] = useState('');

  return (
    <div className="stack">
      <div className="filters scroll">
        {['tous', ...themes].map((t) => (
          <button key={t} className={themeFilter === t ? 'on' : ''} onClick={() => { setThemeFilter(t); setCurrent(draw(t)); }}>
            {t === 'tous' ? 'Tous' : t}
          </button>
        ))}
      </div>
      <span className="chip-accent">{current.theme}</span>
      <p className="prompt-box">{current.question}</p>
      <p className="muted small">{current.theme === ET_SI_THEME ? 'Pas de bonne réponse : imaginez ensemble.' : "Chacun répond en secret, puis vous comparez. Ou l'un devine la réponse de l'autre."}</p>
      <GameFooter
        nextLabel="Question suivante"
        onNext={() => { setCurrent(draw()); setCount((c) => c + 1); }}
        onEnd={() => onFinish(`À propos de toi, ${count} question${count > 1 ? 's' : ''}`)}
      />
      <KeepMoment onCreateMemoryFor={onCreateMemoryFor} prefill={{ text: `« ${current.question} »`, source_id: 'qui-connait-mieux' }} />
      {showAdd ? (
        <div className="stack-sm divider">
          <select className="field" value={newTheme} onChange={(e) => setNewTheme(e.target.value)}>
            {themes.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
          <input className="field" type="text" placeholder="Votre question…" value={newQuestion} onChange={(e) => setNewQuestion(e.target.value)} />
          <Button size="sm" onClick={async () => { if (newQuestion.trim()) { await addQuestion(newTheme, newQuestion.trim()); setNewQuestion(''); setShowAdd(false); } }}>
            Ajouter à la banque
          </Button>
        </div>
      ) : (
        <button className="link-btn quiet" onClick={() => setShowAdd(true)}>+ Ajouter votre propre question</button>
      )}
    </div>
  );
};

// ─── Tu préfères… (ensemble) ─────────────────────────────────
const TuPreferes: React.FC<ExperienceProps> = ({ onFinish }) => {
  const players = playersOrDefault();
  const allPairs = [...persoTuPreferes(), ...TU_PREFERES];
  const drawPair = () => pickFresh('tu-preferes', allPairs.map((p) => p.join(' | ')))!.split(' | ') as [string, string];
  const [pair, setPair] = useState(drawPair);
  const [step, setStep] = useState<'p1' | 'pass' | 'p2' | 'reveal'>('p1');
  const [choices, setChoices] = useState<[number | null, number | null]>([null, null]);
  const [rounds, setRounds] = useState(0);
  const [matches, setMatches] = useState(0);

  const pick = (i: number) => {
    if (step === 'p1') { setChoices([i, null]); setStep('pass'); }
    else if (step === 'p2') {
      setChoices(([a]) => [a, i]);
      setRounds((r) => r + 1);
      if (choices[0] === i) setMatches((m) => m + 1);
      setStep('reveal');
    }
  };
  const finish = () =>
    onFinish(rounds ? `Tu préfères…, ${matches} sur ${rounds} en phase` : undefined, rounds ? { mode: 'coop', scores: { ensemble: matches } } : undefined);

  return (
    <div className="stack">
      <div className="score-strip"><div className="score-cell"><span className="name">En phase</span><span className="pts">{matches} / {rounds}</span></div></div>
      {step === 'pass' ? (
        <div className="stack">
          <p className="prompt-box center">C'est noté. Passe le téléphone à {players[1]}, sans regarder.</p>
          <PrimaryBtn onClick={() => setStep('p2')}>Je suis {players[1]}</PrimaryBtn>
        </div>
      ) : (
        <>
          <p className="muted">
            {step === 'p1' && `${players[0]} choisit en secret.`}
            {step === 'p2' && `${players[1]} choisit en secret.`}
            {step === 'reveal' && (choices[0] === choices[1] ? 'Même choix !' : 'Pas le même choix. De quoi en parler.')}
          </p>
          <div className="stack-sm">
            {pair.map((option, i) => {
              const who = step === 'reveal' ? players.filter((_, j) => choices[j] === i) : [];
              return (
                <button key={option} className={`choice${who.length === 2 ? ' good' : who.length === 1 ? ' selected' : ''}`} onClick={() => pick(i)} disabled={step === 'reveal'}>
                  {option}
                  {who.length > 0 && <span className="muted small" style={{ display: 'block', marginTop: 4 }}>{who.join(' et ')}</span>}
                </button>
              );
            })}
          </div>
        </>
      )}
      {step === 'reveal' ? (
        <GameFooter nextLabel="Question suivante" onNext={() => { setPair(drawPair()); setChoices([null, null]); setStep('p1'); }} onEnd={finish} />
      ) : (
        <button className="link-btn quiet" onClick={finish}>Terminer la partie</button>
      )}
    </div>
  );
};

// ─── Verset à compléter (ensemble) ───────────────────────────
// Les mauvaises réponses viennent de content/versets.txt, choisies à la main
// pour être crédibles (même sens général, même forme), et non tirées au hasard.
const escapeRe = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const hideWord = (text: string, word: string) =>
  text.replace(new RegExp(`(^|[^\\p{L}])${escapeRe(word)}(?![\\p{L}])`, 'u'), (_m, before) => `${before}_____`);

const VersetACompleter: React.FC<ExperienceProps> = ({ onFinish }) => {
  const draw = () => {
    const ref = pickFresh('versets', VERSETS.map((v) => v.ref))!;
    const verset = VERSETS.find((v) => v.ref === ref)!;
    const mode: 'mot' | 'ref' = Math.random() < 0.65 ? 'mot' : 'ref';
    const options = shuffle(mode === 'mot' ? [verset.word, ...verset.wordDecoys] : [verset.ref, ...verset.refDecoys]);
    return { verset, mode, options };
  };
  const [round, setRound] = useState(draw);
  const [answer, setAnswer] = useState<string | null>(null);
  const [found, setFound] = useState(0);
  const [played, setPlayed] = useState(0);
  const [, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const correct = round.mode === 'mot' ? round.verset.word : round.verset.ref;

  const choose = (opt: string) => {
    if (answer) return;
    setAnswer(opt);
    setPlayed((p) => p + 1);
    if (opt === correct) {
      setFound((f) => f + 1);
      setStreak((s) => { setBestStreak((b) => Math.max(b, s + 1)); return s + 1; });
    } else setStreak(0);
  };
  const shown = round.mode === 'mot' && !answer ? hideWord(round.verset.text, round.verset.word) : round.verset.text;
  const end = () => onFinish(played ? `Verset à compléter, ${found} sur ${played}` : undefined, played ? { mode: 'coop', scores: { ensemble: bestStreak } } : undefined);

  return (
    <div className="stack">
      <div className="score-strip"><div className="score-cell"><span className="name">Trouvés ensemble</span><span className="pts">{found} / {played}</span></div></div>
      <p className="muted">{round.mode === 'mot' ? 'Quel mot manque ?' : 'Quelle est la référence ?'}</p>
      <blockquote className="verse">
        {shown}
        {(answer || round.mode === 'mot') && <cite>{round.verset.ref}</cite>}
      </blockquote>
      <div className="option-grid">
        {round.options.map((o) => (
          <button key={o} className={`choice${answer ? (o === correct ? ' good' : o === answer ? ' bad' : '') : ''}`} onClick={() => choose(o)}>{o}</button>
        ))}
      </div>
      {answer && <p className="ink center" style={{ margin: 0, fontWeight: 600 }}>{answer === correct ? 'Bien joué !' : `C'était « ${correct} ».`}</p>}
      <GameFooter nextLabel="Verset suivant" nextDisabled={!answer} onNext={() => { setRound(draw()); setAnswer(null); }} onEnd={end} />
      <p className="muted small center">Louis Segond 1910</p>
    </div>
  );
};

// ─── Nos souvenirs : 3 façons de jouer avec vos Instants ─────
type SouvenirMode = 'photo' | 'chrono' | 'lieu';
const SOUVENIR_LABELS: Record<SouvenirMode, string> = { photo: 'Photo mystère', chrono: 'Chronologie', lieu: 'Où était-ce ?' };

// Photos du jeu : l'album Immich « TS » (serveur maison). Si l'album n'est pas
// joignable (ex. version de test sur GitHub Pages), on se rabat sur les instants.
type Pool = { status: 'loading' | 'album' | 'instants'; items: Memory[] };
function useSouvenirPool(): Pool {
  const memories = useMemoryStore((s) => s.memories);
  const album = useAlbum();
  const items = useMemo(
    () =>
      Array.isArray(album)
        ? album.map((p) => ({
            id: p.id, text: '', date: p.date, location: p.city, photo_url: albumPhotoUrl(p.id),
            ambiance: 'calme', source: 'manual', created_at: p.date, updated_at: p.date,
          }) as Memory)
        : [],
    [album]
  );
  if (album === null) return { status: 'loading', items: [] };
  if (album === 'indisponible') return { status: 'instants', items: memories };
  return { status: 'album', items };
}

const PoolContext = React.createContext<Memory[]>([]);
const usePool = () => React.useContext(PoolContext);

const NosSouvenirs: React.FC<ExperienceProps> = (props) => {
  const [mode, setMode] = useState<SouvenirMode>('photo');
  const pool = useSouvenirPool();
  if (pool.status === 'loading') return <p className="muted">Chargement de l'album TS…</p>;
  return (
    <PoolContext.Provider value={pool.items}>
      <div className="stack">
        <div className="segmented">
          {(Object.keys(SOUVENIR_LABELS) as SouvenirMode[]).map((m) => (
            <button key={m} className={mode === m ? 'on' : ''} onClick={() => setMode(m)}>{SOUVENIR_LABELS[m]}</button>
          ))}
        </div>
        {pool.status === 'instants' && <p className="muted small">Album TS indisponible ici : le jeu utilise vos instants.</p>}
        {mode === 'photo' && <PhotoMystere key="photo" {...props} />}
        {mode === 'chrono' && <Chronologie key="chrono" {...props} />}
        {mode === 'lieu' && <OuEtaitCe key="lieu" {...props} />}
      </div>
    </PoolContext.Provider>
  );
};

const BLUR_LEVELS = [28, 16, 8, 0];

/** Charge une image en avance (le navigateur la garde ensuite en cache). */
function preload(url?: string): Promise<void> {
  return new Promise((resolve) => {
    if (!url) return resolve();
    const img = new Image();
    img.onload = img.onerror = () => resolve();
    img.src = url;
  });
}

const PhotoMystere: React.FC<ExperienceProps> = ({ onFinish, onCreateMemoryFor }) => {
  const all = usePool();
  const withPhoto = useMemo(() => all.filter((m) => !!m.photo_url), [all]);
  const { players, scores, add, hasPoints } = useScores();
  const [pick, setPick] = useState<Memory | null>(() => pickRandom(withPhoto));
  const [upcoming, setUpcoming] = useState<Memory | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [level, setLevel] = useState(0);
  const [found, setFound] = useState<string | null>(null);
  const [seen, setSeen] = useState<string[]>([]);

  // Pendant qu'on joue sur une photo, la suivante se charge déjà.
  useEffect(() => {
    if (!pick) return;
    const pool = withPhoto.filter((m) => m.id !== pick.id && !seen.includes(m.id));
    const n = pickRandom(pool.length ? pool : withPhoto.filter((m) => m.id !== pick.id));
    setUpcoming(n);
    preload(n?.photo_url);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pick?.id]);

  if (withPhoto.length < 3 || !pick) return <Empty text="Il faut au moins 3 photos pour ce mode." onClose={() => onFinish()} />;
  const revealed = found !== null || level === BLUR_LEVELS.length - 1;
  const points = BLUR_LEVELS.length - 1 - level;
  const next = () => {
    const nextSeen = [...seen, pick.id];
    const pool = withPhoto.filter((m) => !nextSeen.includes(m.id));
    setSeen(pool.length ? nextSeen : []);
    const n = upcoming && pool.some((m) => m.id === upcoming.id) ? upcoming : pickRandom(pool.length ? pool : withPhoto);
    setLoaded(false);
    setPick(n);
    setLevel(0);
    setFound(null);
  };

  return (
    <div className="stack">
      <ScoreStrip scores={scores} />
      <div style={{ borderRadius: 'var(--radius-md)', overflow: 'hidden', height: 260, background: 'var(--paper2)', position: 'relative' }}>
        {/* key : une nouvelle image à chaque photo, déjà floutée, sans transition depuis la précédente. */}
        <img key={pick.id} src={pick.photo_url} alt="" onLoad={() => setLoaded(true)} style={{
          width: '100%', height: '100%', objectFit: 'cover', display: 'block',
          opacity: loaded ? 1 : 0,
          filter: revealed ? 'none' : `blur(${BLUR_LEVELS[level]}px)`, transform: revealed ? 'none' : 'scale(1.1)',
          transition: loaded ? 'filter 0.5s ease-out, transform 0.5s ease-out' : 'none',
        }} />
        {!loaded && <span className="muted small" style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>Chargement…</span>}
      </div>
      {revealed ? (
        <div className="stack-sm">
          {pick.text && <p className="ink" style={{ margin: 0 }}>{pick.text}</p>}
          <p className="muted small">{formatDate(pick.date)}{pick.location ? `, ${pick.location}` : ''}{found ? `. Reconnue par ${found}.` : ''}</p>
          <GameFooter nextLabel="Photo suivante" onNext={next} onEnd={() => onFinish('Nos souvenirs, photo mystère', hasPoints ? { scores } : undefined)} />
          <KeepMoment onCreateMemoryFor={onCreateMemoryFor} prefill={{ text: `Redécouvert : ${pick.text || `souvenir du ${formatDate(pick.date)}${pick.location ? `, ${pick.location}` : ''}`}`, source_id: 'souvenirs' }} />
        </div>
      ) : (
        <div className="stack-sm">
          <p className="muted">Qui reconnaît ce moment ? Il vaut {points} point{points > 1 ? 's' : ''}.</p>
          <div className="row">
            {players.map((p) => <button key={p} className="choice" onClick={() => { add(p, points); setFound(p); }}>{p} l'a trouvé</button>)}
          </div>
          <Button variant="secondary" full onClick={() => setLevel((l) => l + 1)}>Rendre plus net</Button>
        </div>
      )}
    </div>
  );
};

const dayOf = (m: Memory) => (m.date || m.created_at || '').slice(0, 10);

const Chronologie: React.FC<ExperienceProps> = ({ onFinish }) => {
  const memories = usePool();
  const dated = useMemo(() => memories.filter((m) => dayOf(m)), [memories]);
  const { players, scores, add, hasPoints } = useScores();
  const [round, setRound] = useState(0);
  const drawPair = (): [Memory, Memory] | null => {
    for (let i = 0; i < 30; i++) {
      const [a, b] = shuffle(dated);
      if (a && b && dayOf(a) !== dayOf(b)) return [a, b];
    }
    return null;
  };
  const [pair, setPair] = useState(drawPair);
  const [answer, setAnswer] = useState<string | null>(null);

  if (new Set(dated.map(dayOf)).size < 4 || !pair) return <Empty text="Il faut au moins 4 photos à des dates différentes pour ce mode." onClose={() => onFinish()} />;
  const player = players[round % 2];
  const first = dayOf(pair[0]) < dayOf(pair[1]) ? pair[0].id : pair[1].id;

  return (
    <div className="stack">
      <ScoreStrip scores={scores} turn={player} />
      <p className="muted">À {player} : lequel est arrivé en premier ?</p>
      {pair.map((m) => (
        <button key={m.id} className={`choice${answer ? (m.id === first ? ' good' : m.id === answer ? ' bad' : '') : ''}`}
          onClick={() => { if (!answer) { setAnswer(m.id); if (m.id === first) add(player); } }}
          style={{ textAlign: 'left', display: 'flex', gap: 12, alignItems: 'center', fontWeight: 500 }}>
          {m.photo_url && <img src={m.photo_url} alt="" style={{ width: m.text ? 52 : 110, height: m.text ? 52 : 110, borderRadius: 10, objectFit: 'cover', flexShrink: 0 }} />}
          <span style={{ flex: 1 }}>
            {m.text.length > 90 ? `${m.text.slice(0, 90)}…` : m.text}
            {!m.text && !answer && <span className="muted small">Photo {m.id === pair[0].id ? 'A' : 'B'}</span>}
            {answer && <span className="muted small" style={{ display: 'block', marginTop: 4 }}>{formatDate(dayOf(m))}</span>}
          </span>
        </button>
      ))}
      <GameFooter nextLabel="Manche suivante" nextDisabled={!answer} onNext={() => { setRound((r) => r + 1); setPair(drawPair()); setAnswer(null); }}
        onEnd={() => onFinish('Nos souvenirs, chronologie', hasPoints ? { scores } : undefined)} />
    </div>
  );
};

const OuEtaitCe: React.FC<ExperienceProps> = ({ onFinish }) => {
  const memories = usePool();
  const located = useMemo(() => memories.filter((m) => m.location?.trim()), [memories]);
  const places = useMemo(() => [...new Set(located.map((m) => m.location!.trim()))], [located]);
  const { players, scores, add, hasPoints } = useScores();
  const [round, setRound] = useState(0);
  const draw = () => {
    const m = pickRandom(located);
    if (!m) return null;
    const right = m.location!.trim();
    return { m, options: shuffle([right, ...shuffle(places.filter((p) => p !== right)).slice(0, 3)]) };
  };
  const [q, setQ] = useState(draw);
  const [answer, setAnswer] = useState<string | null>(null);

  if (places.length < 4 || !q) return <Empty text="Il faut des photos prises dans au moins 4 lieux différents pour ce mode." onClose={() => onFinish()} />;
  const player = players[round % 2];
  const right = q.m.location!.trim();

  return (
    <div className="stack">
      <ScoreStrip scores={scores} turn={player} />
      <p className="muted">À {player} : où était-ce ?</p>
      {q.m.photo_url && <img src={q.m.photo_url} alt="" style={{ width: '100%', maxHeight: 200, objectFit: 'cover', borderRadius: 'var(--radius-md)' }} />}
      {q.m.text && <p className="prompt-box">{q.m.text}</p>}
      <div className="option-grid">
        {q.options.map((o) => (
          <button key={o} className={`choice${answer ? (o === right ? ' good' : o === answer ? ' bad' : '') : ''}`}
            onClick={() => { if (!answer) { setAnswer(o); if (o === right) add(player); } }}>{o}</button>
        ))}
      </div>
      <GameFooter nextLabel="Manche suivante" nextDisabled={!answer} onNext={() => { setRound((r) => r + 1); setQ(draw()); setAnswer(null); }}
        onEnd={() => onFinish('Nos souvenirs, où était-ce ?', hasPoints ? { scores } : undefined)} />
    </div>
  );
};

// ─── Je pense à… ─────────────────────────────────────────────
// On choisit qui fait deviner, puis quoi : sa propre idée (rien à taper),
// une idée au hasard, ou une parmi trois propositions.
const JE_PENSE_HINTS = [
  'Est-ce que ça se mange ?',
  'Est-ce que ça tient dans la main ?',
  "Est-ce qu'on l'a chez nous ?",
  'Est-ce une personne ?',
  "Est-ce qu'on l'a vécu ensemble ?",
  'Est-ce dans la Bible ?',
  'Est-ce un endroit ?',
  'Est-ce vivant ?',
];

const JePense: React.FC<ExperienceProps> = ({ onFinish, onCreateMemoryFor }) => {
  const perso = useMemo(() => persoJePense(), []);
  const ideas = useMemo(() => [...perso.map(([, i]) => i), ...JE_PENSE_ITEMS], [perso]);
  const catOf = (i: string) => perso.find(([, x]) => x === i)?.[0] || categoryOf(i);
  const { players, scores, add, hasPoints } = useScores();
  const [rounds, setRounds] = useState(0);
  const [thinker, setThinker] = useState<string | null>(null);
  const [phase, setPhase] = useState<'who' | 'pass' | 'what' | 'pick' | 'guess'>('who');
  const [item, setItem] = useState<string | null>(null); // null = idée libre, gardée en tête
  const [three, setThree] = useState<string[]>([]);
  const [questions, setQuestions] = useState(0);
  const [lastThinker, setLastThinker] = useState<string | null>(null);
  const guesser = thinker ? players.find((p) => p !== thinker)! : '';
  const hints = useMemo(() => shuffle(JE_PENSE_HINTS).slice(0, 3), [phase === 'guess']);
  const points = Math.max(1, 10 - questions);
  const end = () => onFinish(rounds ? `Je pense à…, ${rounds} manche${rounds > 1 ? 's' : ''}` : undefined, hasPoints ? { scores } : undefined);

  const startGuess = (chosen: string | null) => { setItem(chosen); setQuestions(0); setPhase('guess'); };
  const finishRound = (foundIt: boolean) => {
    if (foundIt) add(guesser, points);
    setRounds((r) => r + 1);
    setLastThinker(thinker);
    setThinker(null);
    setItem(null);
    setPhase('who');
  };

  return (
    <div className="stack">
      <ScoreStrip scores={scores} turn={phase === 'guess' ? guesser : thinker || undefined} />

      {phase === 'who' && (
        <>
          <p className="muted">Qui fait deviner ?</p>
          <div className="row">
            {players.map((p) => (
              <button key={p} className={`choice${lastThinker && p !== lastThinker ? ' selected' : ''}`} onClick={() => { setThinker(p); setPhase('pass'); }}>
                {p}
              </button>
            ))}
          </div>
          {rounds > 0 && <button className="link-btn quiet" onClick={end}>Terminer la partie</button>}
        </>
      )}

      {phase === 'pass' && thinker && (
        <>
          <p className="prompt-box center">Passe le téléphone à {thinker}. {guesser}, ne regarde pas !</p>
          <PrimaryBtn onClick={() => setPhase('what')}>Je suis {thinker}</PrimaryBtn>
          <button className="link-btn quiet" onClick={() => setPhase('who')}>Changer de joueur</button>
        </>
      )}

      {phase === 'what' && (
        <>
          <p className="muted">{thinker}, à quoi vas-tu faire penser {guesser} ?</p>
          <PrimaryBtn onClick={() => startGuess(null)}>J'ai mon idée en tête</PrimaryBtn>
          <Button variant="secondary" full onClick={() => { setThree(shuffle(ideas).slice(0, 3)); setPhase('pick'); }}>
            Choisir parmi 3 idées
          </Button>
          <Button variant="secondary" full onClick={() => startGuess(pickFresh('je-pense', ideas))}>Une idée au hasard</Button>
        </>
      )}

      {phase === 'pick' && (
        <>
          <p className="muted">Touche celle que tu fais deviner.</p>
          <div className="stack-sm">
            {three.map((t) => (
              <button key={t} className="choice" onClick={() => startGuess(t)}>
                {t}
                <span className="muted small" style={{ display: 'block', marginTop: 2 }}>{catOf(t)}</span>
              </button>
            ))}
          </div>
          <button className="link-btn quiet" onClick={() => setThree(shuffle(ideas).slice(0, 3))}>Trois autres idées</button>
        </>
      )}

      {phase === 'guess' && (
        <>
          {item && <SecretWord word={item} category={catOf(item)} owner={thinker!} />}
          <p className="muted">{guesser} pose des questions fermées (oui ou non). Moins il en faut, plus ça rapporte.</p>
          <div className="row wrap">{hints.map((h) => <span key={h} className="chip">{h}</span>)}</div>
          <Button variant="secondary" full onClick={() => setQuestions((q) => q + 1)}>Question posée ({questions})</Button>
          <GameFooter nextLabel={`${guesser} a trouvé ! (+${points})`} onNext={() => finishRound(true)} onEnd={() => finishRound(false)} endLabel="Abandonner ce sujet" />
          <KeepMoment onCreateMemoryFor={onCreateMemoryFor} prefill={{ text: `« Je pense à… »${item ? ` ${item}` : ''}`, source_id: 'je-pense' }} />
        </>
      )}
    </div>
  );
};

/** Le sujet reste caché ; on le touche pour le revoir un instant. */
const SecretWord: React.FC<{ word: string; category: string; owner: string }> = ({ word, category, owner }) => {
  const [visible, setVisible] = useState(false);
  return (
    <button className="prompt-box center" style={{ border: 'none', cursor: 'pointer', width: '100%' }} onClick={() => setVisible((v) => !v)}>
      {visible ? (
        <>
          <span style={{ display: 'block', fontSize: 22, fontWeight: 700 }}>{word}</span>
          {category && <span className="muted small">{category}</span>}
        </>
      ) : (
        <span className="muted">Sujet caché. {owner}, touche ici pour le revoir.</span>
      )}
    </button>
  );
};

// ─── Chrono-mots ─────────────────────────────────────────────
// Catégories, vos propres mots, durée réglable, et à chaque tour on choisit
// qui fait deviner.
const MY_WORDS = 'Notre univers';

const ChronoMots: React.FC<ExperienceProps> = ({ onFinish }) => {
  const custom = useCustomContentStore((s) => s.questions).filter((q) => q.theme === '__mot').map((q) => q.question);
  const addQuestion = useCustomContentStore((s) => s.addQuestion);
  const categories = [...Object.keys(CHRONO_CATEGORIES), ...(custom.length ? [MY_WORDS] : [])];
  const { players, scores, add, hasPoints } = useScores();
  const [selected, setSelected] = useState<string[]>(Object.keys(CHRONO_CATEGORIES));
  const [seconds, setSeconds] = useState(60);
  const [newWord, setNewWord] = useState('');
  const [phase, setPhase] = useState<'setup' | 'who' | 'running' | 'between'>('setup');
  const [player, setPlayer] = useState<string>(players[0]);
  const [lastPlayer, setLastPlayer] = useState<string | null>(null);
  const [turns, setTurns] = useState(0);
  const [left, setLeft] = useState(60);
  const [turnScore, setTurnScore] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const pool = selected.flatMap((c) => (c === MY_WORDS ? custom : CHRONO_CATEGORIES[c] || []));
  const [word, setWord] = useState('');
  const nextWord = () => setWord(pickFresh('chrono-mots', pool) || '');
  const end = () => onFinish(turns ? 'Chrono-mots' : undefined, hasPoints ? { scores } : undefined);

  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);
  useEffect(() => {
    if (phase === 'running' && left <= 0) {
      if (timer.current) clearInterval(timer.current);
      setTurns((t) => t + 1);
      setLastPlayer(player);
      setPhase('between');
      if (navigator.vibrate) navigator.vibrate(300);
    }
  }, [left, phase, player]);

  const start = (who: string) => {
    setPlayer(who);
    setLeft(seconds);
    setTurnScore(0);
    nextWord();
    setPhase('running');
    timer.current = setInterval(() => setLeft((l) => l - 1), 1000);
  };
  const stopEarly = () => { setLeft(0); };

  const WhoPicker = (
    <>
      <p className="muted">Qui fait deviner{phase === 'between' ? ' maintenant' : ''} ?</p>
      <div className="row">
        {players.map((p) => (
          <button key={p} className={`choice${lastPlayer && p !== lastPlayer ? ' selected' : ''}`} onClick={() => start(p)}>{p}</button>
        ))}
      </div>
      <p className="muted small center">{seconds} secondes pour faire deviner un maximum de mots, sans les dire.</p>
    </>
  );

  return (
    <div className="stack">
      {phase === 'setup' ? (
        <>
          <p className="muted">Quels mots faire deviner ?</p>
          <div className="filters wrap">
            {categories.map((c) => (
              <button key={c} className={selected.includes(c) ? 'on' : ''} onClick={() => setSelected((s) => (s.includes(c) ? s.filter((x) => x !== c) : [...s, c]))}>{c}</button>
            ))}
          </div>
          <div className="row">
            <input className="field grow" type="text" placeholder="Ajouter un mot à vous" value={newWord} onChange={(e) => setNewWord(e.target.value)} />
            <Button size="sm" variant="secondary" onClick={async () => { if (newWord.trim()) { await addQuestion('__mot', newWord.trim()); setNewWord(''); if (!selected.includes(MY_WORDS)) setSelected((s) => [...s, MY_WORDS]); } }}>Ajouter</Button>
          </div>
          <p className="muted">Durée d'un tour</p>
          <div className="segmented">
            {[30, 60, 90].map((s) => <button key={s} className={seconds === s ? 'on' : ''} onClick={() => setSeconds(s)}>{s} s</button>)}
          </div>
          <PrimaryBtn disabled={pool.length < 5} onClick={() => setPhase('who')}>{pool.length < 5 ? 'Choisissez au moins une catégorie' : 'Continuer'}</PrimaryBtn>
        </>
      ) : (
        <>
          <ScoreStrip scores={scores} turn={phase === 'running' ? player : undefined} />
          {phase === 'who' && WhoPicker}
          {phase === 'running' && (
            <>
              <p className="muted center" style={{ margin: 0 }}>{player} fait deviner</p>
              <p className={`timer${left <= 10 ? ' low' : ''}`}>{left}</p>
              <p className="prompt-box big">{word}</p>
              <PrimaryBtn onClick={() => { add(player); setTurnScore((s) => s + 1); nextWord(); }}>Trouvé</PrimaryBtn>
              <Button variant="secondary" full onClick={nextWord}>Passer ce mot</Button>
              <button className="link-btn quiet" onClick={stopEarly}>Arrêter le tour</button>
            </>
          )}
          {phase === 'between' && (
            <>
              <p className="prompt-box center">Temps écoulé : {turnScore} mot{turnScore > 1 ? 's' : ''} pour {player}.</p>
              {WhoPicker}
              <div className="row">
                <button className="link-btn quiet grow" onClick={() => setPhase('setup')}>Changer les mots</button>
                <button className="link-btn quiet grow" onClick={end}>Terminer la partie</button>
              </div>
            </>
          )}
          {phase === 'who' && <button className="link-btn quiet" onClick={() => setPhase('setup')}>Changer les mots</button>}
        </>
      )}
    </div>
  );
};
