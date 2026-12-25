import React, { useEffect, useState } from 'react';
import { CornerDownLeft, Delete, Mail } from 'lucide-react';
import { Button } from './UI';
import { Confetti } from './Fete';
import { Ecran, primary, useSuite } from './Ecran';
import { caches, compare, ESSAIS, essaisDuJour, fini, hideMot, lettres, motDuJour, motValide, saveCache, saveEssaisDuJour, type Etat } from '../services/parties';
import { duo, useBulleData } from '../services/bulle';
import { todayKey } from '../services/time';
import { showNotice } from '../stores/undoStore';

type View = { v: 'accueil' } | { v: 'jour'; day: string } | { v: 'cache'; id: string } | { v: 'cacher' };
const RANGS = ['AZERTYUIOP', 'QSDFGHJKLM', 'WXCVBN'];
const DIT: Record<Etat, string> = { bien: 'bien placée', present: 'mal placée', absent: 'absente' };

/** « Le mot caché » : le même mot pour vous deux chaque jour, et des mots à cacher l'un pour l'autre. */
export const MotCache: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  useBulleData();
  const { me, other } = duo();
  const [view, setView] = useState<View>(() => { const c = caches().find((x) => x.from !== me && !fini(x.g, x.w)); return c ? { v: 'cache', id: c.id } : { v: 'accueil' }; });
  const [w, setW] = useState('');
  const [t, setT] = useState('');
  useSuite(false);
  const back = () => (view.v === 'accueil' ? onClose() : setView({ v: 'accueil' }));
  const all = caches();
  const day = view.v === 'jour' ? view.day : todayKey();
  const mot = motDuJour(day);
  const mine = essaisDuJour(me, day);
  const theirs = essaisDuJour(other, day);
  const both = fini(mine, mot) && fini(theirs, mot);

  if (view.v === 'jour') {
    return (
      <Ecran title="Le mot du jour" onBack={back} k="jour">
        <Grille word={mot} tries={mine} onTry={(g) => saveEssaisDuJour(g, day)}>
          {both ? (
            <div className="deux-lignes">
              {[[me, mine], [other, theirs]].map(([n, g]) => <div key={n as string} className="mini-grille"><strong>{n === me ? 'Toi' : n as string}</strong><Mini word={mot} tries={g as string[]} /></div>)}
            </div>
          ) : <p className="muted center">Même mot pour {other}. Vos deux grilles s'afficheront ici côte à côte.</p>}
          <Button full variant="secondary" onClick={() => setView({ v: 'cacher' })}>Cacher un mot pour {other}</Button>
        </Grille>
      </Ecran>
    );
  }
  const c = view.v === 'cache' ? all.find((x) => x.id === view.id) : undefined;
  if (c) {
    const mineToFind = c.from !== me;
    return (
      <Ecran title={mineToFind ? `Le mot de ${c.from}` : `Ton mot pour ${other}`} onBack={back} k={c.id}>
        {mineToFind ? (
          <Grille word={c.w} tries={c.g} onTry={(g) => saveCache(c.id, g)}>
            {c.t && <div className="gage" style={{ cursor: 'default' }}><small>Le message de {c.from}</small><span>{c.t}</span></div>}
            <Button full style={primary} onClick={() => setView({ v: 'cacher' })}>Lui cacher un mot à mon tour</Button>
          </Grille>
        ) : (
          <div className="stack">
            <p className="fin-title">{c.w}</p>
            {c.t && <p className="muted center">« {c.t} »</p>}
            {c.g.length > 0 && fini(c.g, c.w) ? <div className="mini-grille"><Mini word={c.w} tries={c.g} /><p className="muted">{c.g.includes(c.w) ? `${other} a trouvé.` : 'Bien caché : le mot a résisté !'}</p></div> : <p className="muted center">Tu verras ses essais une fois le mot trouvé.</p>}
          </div>
        )}
      </Ecran>
    );
  }
  if (view.v === 'cacher') {
    const ok = motValide(w);
    return (
      <Ecran title="Cacher un mot" onBack={back} k="cacher">
        <div className="stack">
          <p className="moment-text">Un petit nom, un lieu, une envie… {other} aura {ESSAIS} essais.</p>
          <input className="field" value={w} maxLength={12} autoCapitalize="characters" autoCorrect="off" spellCheck={false} onChange={(e) => setW(e.target.value)} placeholder="Ton mot, de 4 à 8 lettres" aria-label="Le mot à cacher" />
          {ok && <div className="grille" style={{ ['--n' as string]: lettres(w).length }}><div>{[...lettres(w)].map((x, i) => <span key={i} className="bien">{x}</span>)}</div></div>}
          {w.trim() && !ok && <p className="muted small center" style={{ margin: 0 }}>Un seul mot, de 4 à 8 lettres.</p>}
          <textarea className="field" rows={3} maxLength={300} value={t} onChange={(e) => setT(e.target.value)} placeholder="Un message à découvrir avec le mot, si tu veux" aria-label="Message" />
          <Button full size="lg" disabled={!ok} style={ok ? primary : undefined} onClick={() => { hideMot(w, t); setW(''); setT(''); setView({ v: 'accueil' }); showNotice(`Ton mot est caché. À ${other} de le trouver.`); }}>Cacher ce mot</Button>
        </div>
      </Ecran>
    );
  }
  const attente = all.filter((x) => x.from !== me && !fini(x.g, x.w));
  const past = all.filter((x) => !attente.includes(x)).slice(0, 12);
  return (
    <Ecran title="Le mot caché" onBack={back} k="accueil">
      <div className="stack">
        {attente.map((x) => (
          <button key={x.id} className="quiz-join" style={{ width: '100%', cursor: 'pointer', font: 'inherit', color: 'inherit', textAlign: 'left' }} onClick={() => setView({ v: 'cache', id: x.id })}>
            <span><strong>{x.from}</strong> t'a caché un mot de {x.w.length} lettres</span><span className="choice">Chercher</span>
          </button>
        ))}
        <button className="big-action" style={{ background: 'var(--context-adeux)' }} onClick={() => setView({ v: 'jour', day: todayKey() })}>
          <span className="big-action-title">Le mot du jour</span>
          <span className="big-action-sub">{both ? 'Comparez vos deux grilles' : fini(mine, mot) ? 'Trouvé ou presque : revoir ta grille' : mine.length ? 'Reprendre ta grille' : `Le même pour ${other} et toi, en ${ESSAIS} essais`}</span>
        </button>
        <button className="add-line" onClick={() => setView({ v: 'cacher' })}><Mail size={18} /> Cacher un mot pour {other}</button>
        {past.length > 0 && (
          <section className="stack-sm">
            <h2 className="section-title">Mots échangés</h2>
            {past.map((x) => (
              <button key={x.id} className="today-card" style={{ ['--tone' as string]: 'var(--context-adeux)' }} onClick={() => setView({ v: 'cache', id: x.id })}>
                <span className="today-body"><span className="today-label">{x.from === me ? `Pour ${other}` : `De ${x.from}`}</span><span className="today-text">{x.w}</span></span>
              </button>
            ))}
          </section>
        )}
      </div>
    </Ecran>
  );
};

const Mini: React.FC<{ word: string; tries: string[] }> = ({ word, tries }) => (
  <div className="grille petite" style={{ ['--n' as string]: word.length }} aria-label={`${tries.length} essais`}>
    {tries.map((g, i) => <div key={i}>{compare(g, word).map((e, k) => <span key={k} className={e} />)}</div>)}
  </div>
);

/** La grille et son petit clavier. La première lettre est offerte. Les enfants s'affichent à la fin. */
const Grille: React.FC<{ word: string; tries: string[]; onTry: (g: string[]) => void; children: React.ReactNode }> = ({ word, tries, onTry, children }) => {
  const [cur, setCur] = useState('');
  const [fresh, setFresh] = useState(false); // vient de jouer : la dernière ligne se retourne
  const over = fini(tries, word);
  const known: Record<string, Etat> = {};
  tries.forEach((g) => compare(g, word).forEach((e, i) => { if (known[g[i]] !== 'bien' && !(known[g[i]] === 'present' && e === 'absent')) known[g[i]] = e; }));
  const key = (k: string) => {
    if (over) return;
    if (k === 'EFFACER') setCur((c) => c.slice(0, -1));
    else if (k === 'OK') {
      if (cur.length !== word.length) { showNotice(`Il faut ${word.length} lettres.`, undefined, undefined, 1800); return; }
      setFresh(true);
      onTry([...tries, cur]);
      setCur('');
    } else setCur((c) => (c.length < word.length ? c + k : c));
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key === 'Enter') { e.preventDefault(); key('OK'); } else if (e.key === 'Backspace') key('EFFACER'); else if (/^\p{L}$/u.test(e.key)) key(lettres(e.key)[0]);
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  });
  return (
    <div className="stack">
      {over && fresh && tries.includes(word) && <Confetti />}
      <div className="grille" style={{ ['--n' as string]: word.length }}>
        {Array.from({ length: over ? tries.length : ESSAIS }, (_, r) => {
          const g = tries[r];
          const e = g ? compare(g, word) : null;
          const active = !g && r === tries.length;
          return (
            <div key={r} className={fresh && r === tries.length - 1 ? 'tourne' : ''}>
              {Array.from({ length: word.length }, (_, i) => {
                const ch = g ? g[i] : active ? cur[i] || (i === 0 && !cur ? word[0] : '') : '';
                return <span key={i} className={e ? e[i] : active ? (cur[i] ? 'tape' : i === 0 ? 'offerte' : 'vide') : ''} style={{ animationDelay: `${i * 0.12}s` }} aria-label={e ? `${ch}, ${DIT[e[i]]}` : undefined}>{ch}</span>;
              })}
            </div>
          );
        })}
      </div>
      {over ? (
        <>
          <p className="fin-title">{tries.includes(word) ? (tries.length === 1 ? 'Du premier coup !' : `Trouvé en ${tries.length} essais`) : `C'était ${word}`}</p>
          {children}
        </>
      ) : (
        <>
          {!tries.length && <p className="muted small center" style={{ margin: 0 }}>Il commence par {word[0]}. Carré vert : bien placée. Rond doré : ailleurs dans le mot.</p>}
          <div className="clavier">
            {RANGS.map((r, i) => (
              <div key={r}>
                {i === 2 && <button className="large" onClick={() => key('EFFACER')} aria-label="Effacer"><Delete size={20} /></button>}
                {[...r].map((k) => <button key={k} className={known[k] || ''} onClick={() => key(k)}>{k}</button>)}
                {i === 2 && <button className="large ok" onClick={() => key('OK')} aria-label="Valider"><CornerDownLeft size={20} /></button>}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
