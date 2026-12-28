// « Cozy » (identifiant : tu-preferes) : thèmes, questions en deux temps (moi, puis l'autre) et résultats.
import React, { useEffect, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  ArrowLeft, Check, X, Hourglass, Trophy, MessageCircleQuestion, Users, Crown, Plus, Sparkles,
  Umbrella, Heart, Waves, Shapes, Fingerprint, Palmtree, Car, Rocket, Zap, Coffee, CookingPot, BookOpen, Gem, Plane, Tv, Globe,
} from 'lucide-react';
import { Button } from '../components/UI';
import { useTape } from '../services/tape';
import { config, onRefresh, refresh } from '../services/api';
import {
  quizThemes, quizEntry, saveEntry, goodGuesses, otherPlayer, getDraft, setDraft, isSeen, markSeen, importQuiz, useQuizPresence,
  type QuizTheme, type QuizEntry,
} from '../services/quiz';

const ICONS: Record<string, LucideIcon> = {
  umbrella: Umbrella, heart: Heart, waves: Waves, shapes: Shapes, fingerprint: Fingerprint, palmtree: Palmtree, car: Car, rocket: Rocket,
  zap: Zap, coffee: Coffee, pot: CookingPot, book: BookOpen, gem: Gem, plane: Plane, tv: Tv, globe: Globe,
};
const iconOf = (t: QuizTheme) => ICONS[t.icon] || Sparkles;

type Filter = 'new' | 'progress' | 'done';
type Step = 'intro' | 'mine' | 'between' | 'guess' | 'wait' | 'ready' | 'result';

export const TuPreferes: React.FC<{ initialTheme?: string | null; onClose: () => void }> = ({ initialTheme, onClose }) => {
  const [themeId, setThemeId] = useState<string | null>(initialTheme || null);
  const [, setTick] = useState(0);
  useEffect(() => onRefresh(() => setTick((t) => t + 1)), []);
  useEffect(() => { refresh().catch(() => undefined); }, []);
  const theme = quizThemes().find((t) => t.id === themeId) || null;
  const where = useQuizPresence(theme?.id ?? null);

  return (
    <div className="quiz-screen" role="dialog" aria-modal="true" aria-label="Cozy">
      <div className="quiz-top">
        <button className="icon-btn" aria-label="Retour" onClick={() => (theme ? setThemeId(null) : onClose())}><ArrowLeft size={24} /></button>
        <span className="quiz-top-title">{theme ? theme.title : 'Cozy'}</span>
        <span style={{ width: 32 }} />
      </div>
      <div className="quiz-body" key={themeId || 'liste'}>
        {theme
          ? <Play theme={theme} otherHere={where === theme.id} onDone={() => setThemeId(null)} />
          : <ThemeList where={where} onOpen={setThemeId} />}
      </div>
    </div>
  );
};

// ─── Liste des thèmes ─────────────────────────────────────────
const ThemeList: React.FC<{ where: string | null; onOpen: (id: string) => void }> = ({ where, onOpen }) => {
  const me = config.me();
  const other = otherPlayer();
  const themes = quizThemes();
  const stateOf = (t: QuizTheme): Filter => {
    const a = quizEntry(t.id, me);
    const b = quizEntry(t.id, other);
    if (a && b) return isSeen(t.id) ? 'done' : 'progress';
    return a || b || getDraft(t.id) ? 'progress' : 'new';
  };
  const count = (f: Filter) => themes.filter((t) => stateOf(t) === f).length;
  const [filter, setFilter] = useState<Filter>(() => (count('progress') ? 'progress' : count('new') ? 'new' : 'done'));
  const [, setAdded] = useState(0);
  const shown = themes.filter((t) => stateOf(t) === filter);
  const families = [...new Set(shown.map((t) => t.family))];
  const joinable = themes.find((t) => t.id === where && !quizEntry(t.id, me));

  return (
    <div className="stack">
      {joinable && (
        <div className="quiz-join">
          <span><strong>{other}</strong> joue à « {joinable.title} »</span>
          <button className="choice" onClick={() => onOpen(joinable.id)}>Rejoindre</button>
        </div>
      )}
      <div className="segmented">
        {([['new', 'Nouveaux'], ['progress', 'En cours'], ['done', 'Terminés']] as const).map(([f, label]) => (
          <button key={f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>{label} ({count(f)})</button>
        ))}
      </div>
      {!shown.length && (
        <p className="empty">{filter === 'new' ? 'Vous avez fait le tour des thèmes.' : filter === 'progress' ? 'Rien en cours. Choisis un nouveau thème.' : 'Vos résultats apparaîtront ici.'}</p>
      )}
      {families.map((f) => (
        <section key={f} className="stack-sm">
          <h2 className="section-title">{f}</h2>
          <div className="quiz-grid">
            {shown.filter((t) => t.family === f).map((t) => {
              const Icon = iconOf(t);
              const a = !!quizEntry(t.id, me);
              const b = !!quizEntry(t.id, other);
              const hint = a && b ? (isSeen(t.id) ? '' : 'Résultats !') : b ? 'À toi' : a ? `Au tour de ${other}` : getDraft(t.id) ? 'À finir' : '';
              return (
                <button key={t.id} className="quiz-tile" onClick={() => onOpen(t.id)}>
                  <span className="quiz-icon"><Icon size={26} /></span>
                  <span className="game-name">{t.title}</span>
                  <span className="quiz-checks" aria-label={`Toi : ${a ? 'fait' : 'à faire'}, ${other} : ${b ? 'fait' : 'à faire'}`}>
                    <i className={a ? 'me' : ''}><Check size={11} strokeWidth={3} /></i>
                    <i className={b ? 'them' : ''}><Check size={11} strokeWidth={3} /></i>
                  </span>
                  {hint && <span className="quiz-hint">{hint}</span>}
                </button>
              );
            })}
          </div>
        </section>
      ))}
      <AddThemes onAdded={() => { setFilter('new'); setAdded((n) => n + 1); }} />
    </div>
  );
};

/** Ajout de thèmes perso : un fichier texte, ou du texte collé. */
const AddThemes: React.FC<{ onAdded: () => void }> = ({ onAdded }) => {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [msg, setMsg] = useState('');
  const add = (t: string) => {
    const n = importQuiz(t);
    setMsg(n ? `${n} thème${n > 1 ? 's' : ''} ajouté${n > 1 ? 's' : ''}, pour vous deux.` : "Aucun thème reconnu dans ce texte.");
    if (n) { setText(''); setOpen(false); onAdded(); }
  };
  return (
    <div className="stack-sm">
      {!open && <button className="add-line quiet" onClick={() => { setOpen(true); setMsg(''); }}><Plus size={18} /> Ajouter des thèmes perso</button>}
      {open && (
        <>
          <label className="add-line" style={{ cursor: 'pointer' }}>
            Choisir le fichier
            <input type="file" accept=".txt,text/plain" style={{ display: 'none' }}
              onChange={(e) => { const f = e.target.files?.[0]; if (f) f.text().then(add).catch(() => setMsg('Fichier illisible.')); }} />
          </label>
          <textarea className="field" rows={4} placeholder="…ou colle le texte ici" value={text} onChange={(e) => setText(e.target.value)} />
          <div className="row">
            <Button full variant="secondary" onClick={() => setOpen(false)}>Annuler</Button>
            <Button full disabled={!text.trim()} onClick={() => add(text)}>Ajouter</Button>
          </div>
        </>
      )}
      {msg && <p className="muted center" role="status">{msg}</p>}
    </div>
  );
};

// ─── Un thème ─────────────────────────────────────────────────
const Play: React.FC<{ theme: QuizTheme; otherHere: boolean; onDone: () => void }> = ({ theme, otherHere, onDone }) => {
  const me = config.me();
  const other = otherPlayer();
  const total = theme.questions.length;
  const mineEntry = quizEntry(theme.id, me);
  const otherEntry = quizEntry(theme.id, other);
  const [draft, setLocal] = useState(() => getDraft(theme.id) || { mine: [], guess: [] });
  const [step, setStep] = useState<Step>(() => {
    if (mineEntry) return otherEntry ? (isSeen(theme.id) ? 'result' : 'ready') : 'wait';
    if (!draft.mine.length) return 'intro';
    return draft.mine.length < total ? 'mine' : draft.guess.length ? 'guess' : 'between';
  });
  const now: Step = step === 'wait' && otherEntry ? 'ready' : step;

  // En attente : on regarde plus souvent si l'autre est en train de jouer.
  useEffect(() => {
    if (now !== 'wait') return;
    const id = setInterval(() => document.visibilityState === 'visible' && refresh().catch(() => undefined), otherHere ? 4000 : 30000);
    return () => clearInterval(id);
  }, [now, otherHere]);
  useEffect(() => { if (now === 'result') markSeen(theme.id); }, [now, theme.id]);

  const keep = (d: typeof draft) => { setLocal(d); setDraft(theme.id, d); };
  const phase = now === 'guess' ? 'guess' : 'mine';
  // Question affichée : la première sans réponse, ou une question déjà faite où l'on est revenu.
  const [pos, setPos] = useState<number | null>(null);
  const n = Math.min(pos ?? draft[phase].length, total - 1);
  const suite = (d: typeof draft) => {
    if (n + 1 < total) setPos(n + 1);
    else if (phase === 'mine') { setPos(d.guess.length ? 0 : null); setStep(d.guess.length ? 'guess' : 'between'); }
  };
  const pick = (option: string) => {
    const list = [...draft[phase]];
    list[n] = option;
    const next = { ...draft, [phase]: list };
    if (phase === 'mine') { keep(next); suite(next); return; }
    if (next.guess.length < total) { keep(next); suite(next); return; }
    saveEntry(theme.id, next.mine, next.guess);
    setDraft(theme.id, null);
    setStep('wait');
  };
  const back = () => {
    if (n > 0) setPos(n - 1);
    else if (phase === 'guess') { setPos(total - 1); setStep('mine'); }
  };
  const enJeu = now === 'mine' || now === 'guess';
  const tape = useTape(enJeu ? back : undefined, enJeu && draft[phase][n] ? () => suite(draft) : undefined);

  const Icon = iconOf(theme);
  const presence = otherHere && <p className="quiz-presence"><span /> {other} est là aussi</p>;

  if (now === 'intro') {
    return (
      <QuizCard icon={<Icon size={34} />} kicker={theme.family} title={theme.title}>
        <Rule icon={<MessageCircleQuestion size={20} />}>D'abord, {total} questions sur toi.</Rule>
        <Rule icon={<Users size={20} />}>Ensuite les mêmes, mais tu devines les réponses de {other}.</Rule>
        <Rule icon={<Crown size={20} />}>Quand vous avez fini tous les deux, on voit qui connaît le mieux l'autre.</Rule>
        {presence}
        <Button full onClick={() => setStep('mine')}>C'est parti</Button>
      </QuizCard>
    );
  }

  if (now === 'mine' || now === 'guess') {
    const q = theme.questions[n];
    if (!q) return null;
    return (
      <div className={`stack tape-haut quiz-${phase}`} {...tape}>
        <div className="quiz-bars" role="progressbar" aria-valuemin={0} aria-valuemax={total * 2} aria-valuenow={draft.mine.length + draft.guess.length}>
          <span><i className="me" style={{ width: `${(draft.mine.length / total) * 100}%` }} /></span>
          <span><i className="them" style={{ width: `${(draft.guess.length / total) * 100}%` }} /></span>
        </div>
        <div key={`${phase}${n}`} className="stack quiz-slide">
          <h2 className="quiz-question"><Phrase text={phase === 'mine' ? q.self : q.other} other={other} /></h2>
          {q.options.map((o) => <button key={o} className={`quiz-option${draft[phase][n] === o ? ' on' : ''}`} onClick={() => pick(o)}>{o}</button>)}
        </div>
        {(n > 0 || phase === 'guess') && <button className="link-btn quiet" onClick={back}>Question précédente</button>}
        {presence}
      </div>
    );
  }

  if (now === 'between') {
    return (
      <QuizCard them icon={<MessageCircleQuestion size={34} />} kicker={theme.title} title={`Et ${other} ?`}>
        <p className="muted center">Maintenant, devine ce que {other} va répondre.</p>
        {presence}
        <Button full className="them" onClick={() => { setPos(null); setStep('guess'); }}>Continuer</Button>
      </QuizCard>
    );
  }

  if (now === 'wait') {
    return (
      <QuizCard icon={<Hourglass size={34} />} kicker={theme.title} title={`Au tour de ${other}`}>
        <p className="muted center">{otherHere ? `${other} est en train de jouer. Le résultat s'affiche dès que c'est fini.` : `Le résultat t'attendra ici dès que ${other} aura joué.`}</p>
        <Button full onClick={onDone}>Choisir un autre thème</Button>
      </QuizCard>
    );
  }

  if (now === 'ready') {
    return (
      <QuizCard icon={<Icon size={34} />} kicker={theme.title} title="Les résultats sont là !">
        <p className="muted center">Qui connaît le mieux l'autre ? Roulement de tambour…</p>
        <Button full onClick={() => setStep('result')}>Voir le résultat</Button>
      </QuizCard>
    );
  }
  return mineEntry && otherEntry ? <Result theme={theme} mine={mineEntry} theirs={otherEntry} other={other} onDone={onDone} /> : null;
};

const QuizCard: React.FC<{ icon: React.ReactNode; kicker: string; title: string; them?: boolean; children: React.ReactNode }> = ({ icon, kicker, title, them, children }) => (
  <div className={`quiz-card${them ? ' them' : ''}`}>
    <span className="quiz-medal">{icon}</span>
    <p className="quiz-kicker">{kicker}</p>
    <h2 className="quiz-title">{title}</h2>
    <div className="stack">{children}</div>
  </div>
);
const Rule: React.FC<{ icon: React.ReactNode; children: React.ReactNode }> = ({ icon, children }) => (
  <p className="quiz-rule">{icon}<span>{children}</span></p>
);

/** Met en couleur le prénom de l'autre, ou le premier « tu / ton / te… ». */
const Phrase: React.FC<{ text: string; other: string }> = ({ text, other }) => {
  if (text.includes('{X}')) {
    const [a, ...rest] = text.split('{X}');
    return <>{a}<b className="them">{other}</b>{rest.join(other)}</>;
  }
  const m = /(^|[\s\-«])(tu|toi|ton|ta|tes|te)(?=[\s,.?…\u00a0]|$)/i.exec(text);
  if (!m) return <>{text}</>;
  const i = m.index + m[1].length;
  return <>{text.slice(0, i)}<b className="me">{m[2]}</b>{text.slice(i + m[2].length)}</>;
};

// ─── Résultats ────────────────────────────────────────────────
const Ring: React.FC<{ value: number; total: number; label: string; them?: boolean }> = ({ value, total, label, them }) => {
  const c = 2 * Math.PI * 42;
  return (
    <div className={`quiz-ring${them ? ' them' : ''}`}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="42" className="track" />
        {value > 0 && <circle cx="50" cy="50" r="42" className="arc" strokeDasharray={`${(value / total) * c} ${c}`} transform="rotate(-90 50 50)" />}
      </svg>
      <strong>{value}/{total}</strong>
      <span>{label}</span>
    </div>
  );
};

const Result: React.FC<{ theme: QuizTheme; mine: QuizEntry; theirs: QuizEntry; other: string; onDone: () => void }> = ({ theme, mine, theirs, other, onDone }) => {
  const total = theme.questions.length;
  const a = goodGuesses(mine, theirs);
  const b = goodGuesses(theirs, mine);
  const list = (them: boolean) => theme.questions.map((q, i) => {
    const truth = (them ? theirs : mine).mine[i];
    const guess = (them ? mine : theirs).guess[i];
    const ok = truth === guess;
    return (
      <div key={i} className={`quiz-line${them ? ' them' : ''}`}>
        <p><i>{i + 1}</i><span><Phrase text={them ? q.other : q.self} other={other} /></span></p>
        <div>
          <span><small>{them ? `${other} a dit` : 'Tu as dit'}</small>{truth}</span>
          <span className={ok ? 'ok' : 'ko'}><small>{them ? 'Tu pensais' : `${other} pensait`}</small>
            <em>{ok ? <Check size={16} strokeWidth={3} aria-label="Juste" /> : <X size={16} strokeWidth={3} aria-label="Raté" />} {guess}</em></span>
        </div>
      </div>
    );
  });
  return (
    <div className="stack">
      <div className={`quiz-card${b > a ? ' them' : ''}`}>
        <span className="quiz-medal"><Trophy size={34} /></span>
        <div className="quiz-confetti" aria-hidden="true">{Array.from({ length: 22 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 7) * 0.09}s` }} />)}</div>
        <p className="quiz-kicker">{theme.title}</p>
        <h2 className="quiz-title">{a === b ? 'Égalité !' : a > b ? 'Tu as gagné !' : `${other} a gagné !`}</h2>
        <p className="muted center">Réponses de l'autre bien devinées</p>
        <div className="quiz-rings"><Ring value={a} total={total} label="Toi" /><Ring them value={b} total={total} label={other} /></div>
      </div>
      <h2 className="section-title">Ce que tu sais de {other}</h2>
      {list(true)}
      <h2 className="section-title">Ce que {other} sait de toi</h2>
      {list(false)}
      <Button full onClick={onDone}>Terminé</Button>
    </div>
  );
};
