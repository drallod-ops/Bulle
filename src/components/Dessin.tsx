import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Eraser, PencilLine, RotateCcw, Trash2, Undo2 } from 'lucide-react';
import { Button } from './UI';
import { Confetti } from './Fete';
import { CHRONO_CATEGORIES } from '../services/adeuxContent';
import { allDessins, closeDessin, dessinsToGuess, MAX_POINTS, removeDessin, sameWord, sendDessin, type Dessin, type Trait } from '../services/ensemble';
import { duo, useBulleData } from '../services/bulle';
import { persoJePense } from '../services/perso';
import { useCustomContentStore } from '../stores/customContentStore';
import { showNotice } from '../stores/undoStore';
import { refresh } from '../services/api';
import { shuffle } from '../services/random';
import { formatDate, todayKey } from '../services/time';
import { CONTEXT } from '../theme';

// La feuille reste claire dans tous les thèmes : le dessin garde ses couleurs.
const PAPER = '#FFFDF8';
const COLORS = ['#33241B', '#C4532F', '#E3A53C', '#4E6E55', '#4F8CA8', '#A4677F', PAPER];
const NAMES = ['Brun', 'Rouge', 'Jaune', 'Vert', 'Bleu', 'Rose', 'Gomme'];
const GOMME = 6;
const SIZES = [8, 18, 40];
const primary = { background: CONTEXT.adeux, color: 'var(--on-tone)' };

const path = (t: Trait, end = t.length) => {
  let d = `M${t[2]} ${t[3]}`;
  if (t.length < 6) return `${d}l0.1 0`;
  for (let i = 4; i + 1 < end; i += 2) d += `L${t[i]} ${t[i + 1]}`;
  return d;
};
const Line: React.FC<{ t: Trait; end?: number }> = React.memo(({ t, end }) => (
  <path d={path(t, end)} stroke={COLORS[t[0]] || COLORS[0]} strokeWidth={t[1]} fill="none" strokeLinecap="round" strokeLinejoin="round" />
));

const still = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Le dessin ; avec `replay`, il se refait sous les yeux, trait par trait. */
const Feuille: React.FC<{ s: Trait[]; replay?: number }> = ({ s, replay }) => {
  const total = useMemo(() => s.reduce((n, t) => n + t.length, 0), [s]);
  const [shown, setShown] = useState(replay === undefined || still() ? total : 0);
  useEffect(() => {
    if (replay === undefined || still()) return;
    const t0 = performance.now();
    const ms = Math.min(9000, 1500 + total * 3);
    let raf = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / ms);
      setShown(Math.round(total * k));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [replay, total]);
  let left = shown;
  return (
    <svg className="feuille" viewBox="0 0 1000 1000" role="img" aria-label="Dessin">
      {s.map((t, i) => {
        if (left <= 0) return null;
        const end = left >= t.length ? undefined : Math.max(4, left - (left % 2));
        left -= t.length;
        return <Line key={i} t={t} end={end} />;
      })}
    </svg>
  );
};

/** Le dessin en image, pour le garder dans Instants. */
async function toFile(d: Dessin): Promise<File | undefined> {
  const c = document.createElement('canvas');
  c.width = c.height = 1000;
  const g = c.getContext('2d');
  if (!g) return undefined;
  g.fillStyle = PAPER;
  g.fillRect(0, 0, 1000, 1000);
  g.lineCap = g.lineJoin = 'round';
  d.s.forEach((t) => { g.strokeStyle = COLORS[t[0]] || COLORS[0]; g.lineWidth = t[1]; g.stroke(new Path2D(path(t))); });
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.9));
  return blob ? new File([blob], 'dessin.jpg', { type: 'image/jpeg' }) : undefined;
}

type View = { v: 'liste' } | { v: 'mot' } | { v: 'dessiner'; word: string; cat: string } | { v: 'deviner'; id: string } | { v: 'voir'; id: string };
type KeepFn = (p: { text: string; source_id: string; photo?: File }) => void;

/** « Dessine, je devine » : l'un dessine, l'autre voit le dessin se faire et devine quand il veut. */
export const DessineJeDevine: React.FC<{ onClose: () => void; onKeep?: KeepFn }> = ({ onClose, onKeep }) => {
  useBulleData();
  const { me, other } = duo();
  const [view, setView] = useState<View>(() => { const [d] = dessinsToGuess(); return d ? { v: 'deviner', id: d.id } : { v: 'liste' }; });
  useEffect(() => { refresh().catch(() => undefined); }, []);
  const all = allDessins();
  const waiting = dessinsToGuess();
  const past = all.filter((d) => d.from === me || d.vu);
  const current = 'id' in view ? all.find((d) => d.id === view.id) : undefined;
  const back = () => (view.v === 'liste' ? onClose() : setView({ v: 'liste' }));
  const [quit, setQuit] = useState(false);

  return (
    <div className="quiz-screen" role="dialog" aria-modal="true" aria-label="Dessine, je devine">
      <div className="quiz-top">
        <button className="icon-btn" aria-label="Retour" onClick={() => (view.v === 'dessiner' ? setQuit(true) : back())}><ArrowLeft size={24} /></button>
        <span className="quiz-top-title">Dessine, je devine</span>
        <span style={{ width: 44 }} />
      </div>
      {quit && (
        <div className="live-end" style={{ margin: '0 18px 8px' }}>
          <span>Jeter ce dessin ?</span>
          <button className="link-btn quiet" onClick={() => setQuit(false)}>Continuer</button>
          <button className="link-btn" onClick={() => { setQuit(false); back(); }}>Jeter</button>
        </div>
      )}
      <div className="quiz-body" key={view.v + ('id' in view ? view.id : '')}>
        {view.v === 'liste' && (
          <div className="stack">
            {waiting.map((d) => (
              <button key={d.id} className="quiz-join" style={{ width: '100%', cursor: 'pointer', font: 'inherit', color: 'inherit', textAlign: 'left' }} onClick={() => setView({ v: 'deviner', id: d.id })}>
                <span><strong>{d.from}</strong> t'a dessiné quelque chose</span><span className="choice">Deviner</span>
              </button>
            ))}
            <button className="big-action" style={{ background: CONTEXT.adeux }} onClick={() => setView({ v: 'mot' })}>
              <span className="big-action-title">Dessiner pour {other}</span>
              <span className="big-action-sub">Un mot, un dessin, et {other} devine quand il est temps</span>
            </button>
            {past.length > 0 ? (
              <section className="stack-sm">
                <h2 className="section-title">Notre galerie</h2>
                <div className="galerie">
                  {past.slice(0, 40).map((d) => (
                    <button key={d.id} onClick={() => setView({ v: 'voir', id: d.id })}>
                      <Feuille s={d.s} />
                      <strong>{d.word}</strong>
                      <small>{d.vu ? (d.vu.ok ? `${d.from === me ? other : 'Toi'} : trouvé${d.vu.n > 1 ? ` en ${d.vu.n} essais` : ' du premier coup'}` : 'Resté un mystère') : `${other} n'a pas encore deviné`}</small>
                    </button>
                  ))}
                </div>
              </section>
            ) : !waiting.length && <p className="empty">Pas besoin de savoir dessiner. C'est même plus drôle sans.</p>}
          </div>
        )}
        {view.v === 'mot' && <ChoixMot onPick={(word, cat) => setView({ v: 'dessiner', word, cat })} />}
        {view.v === 'dessiner' && <Planche word={view.word} cat={view.cat} other={other} onSend={(s) => {
          sendDessin(view.word, view.cat, s);
          showNotice(`C'est parti ! ${other} va pouvoir deviner.`);
          setView({ v: 'liste' });
        }} />}
        {view.v === 'deviner' && current && <Deviner d={current} onKeep={onKeep} onDraw={() => setView({ v: 'mot' })} onNext={waiting.find((x) => x.id !== current.id) ? () => setView({ v: 'deviner', id: waiting.find((x) => x.id !== current.id)!.id }) : undefined} />}
        {view.v === 'voir' && current && <Voir d={current} onKeep={onKeep} onRemove={current.from === me ? () => { removeDessin(current); setView({ v: 'liste' }); } : undefined} />}
      </div>
    </div>
  );
};

const ChoixMot: React.FC<{ onPick: (word: string, cat: string) => void }> = ({ onPick }) => {
  const mine = useCustomContentStore((s) => s.questions).filter((q) => q.theme === '__mot').map((q): [string, string] => [q.question, 'Notre univers']);
  const pool = useMemo(() => [
    ...Object.entries(CHRONO_CATEGORIES).flatMap(([cat, words]) => words.map((w): [string, string] => [w, cat])),
    ...mine, ...persoJePense().map(([cat, w]): [string, string] => [w, cat]),
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ], []);
  const [three, setThree] = useState(() => shuffle(pool).slice(0, 3));
  const [own, setOwn] = useState('');
  return (
    <div className="stack">
      <h2 className="quiz-title center" style={{ margin: 0 }}>Que vas-tu dessiner ?</h2>
      {three.map(([w, cat]) => (
        <button key={w} className="choice" style={{ padding: '16px', fontSize: 18, fontWeight: 700 }} onClick={() => onPick(w, cat)}>
          {w}<span className="muted small" style={{ display: 'block', marginTop: 2, fontWeight: 500 }}>{cat}</span>
        </button>
      ))}
      <button className="link-btn quiet" onClick={() => setThree(shuffle(pool).slice(0, 3))}>Trois autres mots</button>
      <form className="row divider" onSubmit={(e) => { e.preventDefault(); if (own.trim()) onPick(own.trim(), 'Mot surprise'); }}>
        <input className="field grow" placeholder="Ou ton propre mot" maxLength={40} value={own} onChange={(e) => setOwn(e.target.value)} />
        <Button size="sm" disabled={!own.trim()} onClick={() => own.trim() && onPick(own.trim(), 'Mot surprise')}>Dessiner</Button>
      </form>
    </div>
  );
};

const Planche: React.FC<{ word: string; cat: string; other: string; onSend: (s: Trait[]) => void }> = ({ word, other, onSend }) => {
  const [s, setS] = useState<Trait[]>([]);
  const [efface, setEfface] = useState<Trait[]>([]); // « Tout effacer » se rattrape avec « Annuler »
  const [now, setNow] = useState<Trait | null>(null);
  const live = useRef<Trait | null>(null); // les gestes rapides arrivent plus vite que l'affichage
  const [color, setColor] = useState(0);
  const [size, setSize] = useState(1);
  const box = useRef<HTMLDivElement>(null);
  const points = s.reduce((n, t) => n + t.length, 0) + (now?.length || 0);
  const full = points >= MAX_POINTS * 2;
  const at = (e: { clientX: number; clientY: number }) => {
    const r = box.current!.getBoundingClientRect();
    const k = (v: number) => Math.max(0, Math.min(1000, Math.round(v)));
    return [k(((e.clientX - r.left) / r.width) * 1000), k(((e.clientY - r.top) / r.height) * 1000)];
  };
  const down = (e: React.PointerEvent) => {
    if (full || live.current || !e.isPrimary) return;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    live.current = [color, SIZES[size] * (color === GOMME ? 2 : 1), ...at(e)];
    setNow([...live.current]);
  };
  const move = (e: React.PointerEvent) => {
    const t = live.current;
    if (!t || !e.isPrimary || full) return;
    const [x, y] = at(e);
    if (Math.hypot(x - t[t.length - 2], y - t[t.length - 1]) < 9) return; // assez fin pour l'œil, assez léger pour l'envoi
    t.push(x, y);
    setNow([...t]);
  };
  const up = () => {
    const t = live.current;
    live.current = null;
    if (t) { setS((all) => [...all, t]); setEfface([]); }
    setNow(null);
  };
  return (
    <div className="stack planche">
      <p className="center ink" style={{ margin: 0, fontSize: 18 }}>Dessine <strong>{word}</strong></p>
      <div ref={box} className="feuille-zone" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <svg className="feuille" viewBox="0 0 1000 1000">{s.map((t, i) => <Line key={i} t={t} />)}{now && <Line t={now} />}</svg>
      </div>
      <div className="palette" role="group" aria-label="Couleurs">
        {COLORS.map((c, i) => (
          <button key={c} className={color === i ? 'on' : ''} aria-label={NAMES[i]} aria-pressed={color === i} style={{ background: i === GOMME ? 'var(--paper2)' : c }} onClick={() => setColor(i)}>
            {i === GOMME && <Eraser size={17} />}
          </button>
        ))}
      </div>
      <div className="outils">
        <div className="row" role="group" aria-label="Épaisseur">
          {SIZES.map((w, i) => <button key={w} className={size === i ? 'on' : ''} aria-label={['Fin', 'Moyen', 'Gros'][i]} aria-pressed={size === i} onClick={() => setSize(i)}><i style={{ width: 5 + i * 6, height: 5 + i * 6 }} /></button>)}
        </div>
        <div className="row">
          <button disabled={!s.length && !efface.length} aria-label={efface.length ? 'Retrouver le dessin effacé' : 'Annuler le dernier trait'} onClick={() => { if (efface.length) { setS(efface); setEfface([]); } else setS((all) => all.slice(0, -1)); }}><Undo2 size={19} /></button>
          <button disabled={!s.length} aria-label="Tout effacer" onClick={() => { setEfface(s); setS([]); }}><Trash2 size={18} /></button>
        </div>
      </div>
      {full && <p className="muted small center">La feuille est pleine. Envoie, ou retire un trait.</p>}
      <Button full size="lg" disabled={!s.length} style={s.length ? primary : undefined} onClick={() => onSend(s)}>Envoyer à {other}</Button>
    </div>
  );
};

/** « P _ _ _ _ » : la première lettre, puis la longueur. */
const clue = (w: string) => [...w.replace(/^(les?|la|une?|des|du) |^l['’]/i, '')].map((c, i) => (i === 0 ? c.toUpperCase() : /\p{L}/u.test(c) ? '_' : c === ' ' ? '\u2003' : c)).join(' ');

const Deviner: React.FC<{ d: Dessin; onKeep?: KeepFn; onDraw: () => void; onNext?: () => void }> = ({ d, onKeep, onDraw, onNext }) => {
  const [text, setText] = useState('');
  const [tries, setTries] = useState(0);
  const [wrong, setWrong] = useState('');
  const [replay, setReplay] = useState(0);
  const guess = () => {
    if (!text.trim()) return;
    const n = tries + 1;
    if (sameWord(text, d.word)) { closeDessin(d, true, n); return; }
    setTries(n);
    setWrong(text.trim());
    setText('');
  };
  if (d.vu) {
    return (
      <div className="stack" style={{ position: 'relative' }}>
        {d.vu.ok && <Confetti />}
        <p className="quiz-title center" style={{ margin: 0 }}>{d.vu.ok ? (d.vu.n === 1 ? 'Du premier coup !' : 'Trouvé !') : `C'était « ${d.word} »`}</p>
        <Feuille s={d.s} />
        <p className="center muted">{d.vu.ok ? <><strong className="ink">{d.word}</strong>, par {d.from}</> : `${d.from} a pourtant fait de son mieux.`}</p>
        <Button full size="lg" style={primary} onClick={onNext || onDraw}>{onNext ? 'Dessin suivant' : 'À moi de dessiner'}</Button>
        {onKeep && <KeepDrawing d={d} onKeep={onKeep} />}
      </div>
    );
  }
  return (
    <div className="stack">
      <p className="center ink" style={{ margin: 0, fontSize: 18 }}>Qu'a dessiné <strong>{d.from}</strong> ?</p>
      <Feuille s={d.s} replay={replay} />
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span className="chip">{d.cat}</span>
        <button className="link-btn quiet" onClick={() => setReplay((n) => n + 1)}><RotateCcw size={14} style={{ verticalAlign: -2, marginRight: 5 }} />Revoir</button>
      </div>
      {tries >= 2 && <p className="indice">{clue(d.word)}</p>}
      <p key={tries} className={`muted center${wrong ? ' secoue' : ''}`} role="status">{wrong ? `Ce n'est pas « ${wrong} ».${tries === 1 ? ' Encore un essai et tu auras un indice.' : ''}` : 'Accents et articles ne comptent pas.'}</p>
      <form className="row" onSubmit={(e) => { e.preventDefault(); guess(); }}>
        <input className="field grow" placeholder="C'est…" value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" enterKeyHint="go" />
        <Button disabled={!text.trim()} style={text.trim() ? primary : undefined} onClick={guess}>Essayer</Button>
      </form>
      {tries > 0 && <button className="link-btn quiet" onClick={() => closeDessin(d, false, tries)}>Je donne ma langue au chat</button>}
    </div>
  );
};

const KeepDrawing: React.FC<{ d: Dessin; onKeep: KeepFn }> = ({ d, onKeep }) => (
  <button className="link-btn" onClick={async () => onKeep({ text: `« ${d.word} », dessiné par ${d.from}.`, source_id: 'dessine', photo: await toFile(d).catch(() => undefined) })}>Garder ce dessin dans nos instants</button>
);

const Voir: React.FC<{ d: Dessin; onKeep?: KeepFn; onRemove?: () => void }> = ({ d, onKeep, onRemove }) => {
  const [replay, setReplay] = useState(0);
  const [sure, setSure] = useState(false);
  return (
    <div className="stack">
      <p className="quiz-title center" style={{ margin: 0 }}>{d.word}</p>
      <Feuille s={d.s} replay={replay} />
      <p className="center muted">Par {d.from}, le {formatDate(todayKey(new Date(d.at)), false)}{d.vu?.ok && <><Check size={14} style={{ verticalAlign: -2, margin: '0 4px 0 10px' }} />trouvé</>}</p>
      <Button full variant="secondary" onClick={() => setReplay((n) => n + 1)}><PencilLine size={16} style={{ verticalAlign: -3, marginRight: 6 }} />Le revoir se dessiner</Button>
      {onKeep && <KeepDrawing d={d} onKeep={onKeep} />}
      {onRemove && <button className="link-btn quiet" onClick={() => (sure ? onRemove() : setSure(true))}>{sure ? 'Oui, jeter ce dessin' : 'Jeter ce dessin'}</button>}
    </div>
  );
};
