import React, { useEffect, useState } from 'react';
import { PencilLine, RefreshCw } from 'lucide-react';
import { Button } from './UI';
import { Confetti } from './Fete';
import { Ecran, primary, useSuite, type KeepFn } from './Ecran';
import { histoireAMoi, histoireFinie, histoires, LIGNES_HISTOIRE, markVue, newHistoire, removeHistoire, writeHistoire, type Histoire } from '../services/parties';
import { DEBUTS } from '../services/adeuxContent';
import { duo, useBulleData } from '../services/bulle';
import { pickFresh } from '../services/random';
import { formatDate, todayKey } from '../services/time';
import { showNotice } from '../stores/undoStore';

const MAX = 240;
type View = { v: 'accueil' } | { v: 'debut' } | { v: 'lire'; id: string };

/** « Histoire à quatre mains » : chacun écrit la suite en ne voyant que la dernière phrase. */
export const HistoireAQuatreMains: React.FC<{ onClose: () => void; onKeep?: KeepFn }> = ({ onClose, onKeep }) => {
  useBulleData();
  const { me, other } = duo();
  const all = histoires();
  const live = all.find((h) => !histoireFinie(h));
  const done = all.filter(histoireFinie);
  const [view, setView] = useState<View>({ v: 'accueil' });
  const [debut, setDebut] = useState(() => pickFresh('debuts', DEBUTS) || '');
  const [draft, setDraft] = useState('');
  const mine = !!live && histoireAMoi(live);
  useSuite(!!live && !mine);
  const read = view.v === 'lire' ? done.find((h) => h.id === view.id) : undefined;
  const back = () => (view.v === 'accueil' ? onClose() : setView({ v: 'accueil' }));

  const champ = (
    <>
      <textarea className="field" rows={4} maxLength={MAX} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Et là…" aria-label="La suite de l'histoire" />
      <p className="muted small center" style={{ margin: 0 }}>{other} ne verra que ta phrase, pas ce qui précède.</p>
    </>
  );

  if (read) return <Ecran title="Notre histoire" onBack={back} k={read.id}><Lecture h={read} onKeep={onKeep} onRemove={() => { removeHistoire(read); setView({ v: 'accueil' }); }} /></Ecran>;
  if (view.v === 'debut') {
    return (
      <Ecran title="Histoire à quatre mains" onBack={back} k="debut">
        <div className="stack">
          <p className="soiree-label" style={{ margin: 0 }}>Ça commence comme ça :</p>
          <p className="phrase" key={debut}>{debut}</p>
          <button className="link-btn quiet" onClick={() => setDebut(pickFresh('debuts', DEBUTS.filter((d) => d !== debut)) || debut)}><RefreshCw size={15} style={{ verticalAlign: -2, marginRight: 6 }} />Un autre début</button>
          {champ}
          <Button full size="lg" style={draft.trim() ? primary : undefined} disabled={!draft.trim()} onClick={() => { newHistoire(debut, draft); setDraft(''); setView({ v: 'accueil' }); showNotice(`C'est lancé. ${other} écrira la suite.`); }}>Lancer l'histoire</Button>
        </div>
      </Ecran>
    );
  }
  return (
    <Ecran title="Histoire à quatre mains" onBack={back} k={live?.id || 'accueil'}>
      <div className="stack">
        {live && (
          <>
            <div className="plumes" aria-label={`Phrase ${live.l.length - 1} sur ${LIGNES_HISTOIRE}`}>
              {Array.from({ length: LIGNES_HISTOIRE }, (_, i) => <i key={i} className={live.l[i + 1] ? (live.l[i + 1].b === me ? 'me' : 'them') : ''} />)}
            </div>
            {mine ? (
              <>
                <p className="soiree-label" style={{ margin: 0 }}>{other} vient d'écrire :</p>
                <p className="phrase">{live.l[live.l.length - 1].t}</p>
                {live.l.length === LIGNES_HISTOIRE && <p className="muted center" style={{ margin: 0 }}>C'est la dernière phrase : à toi la chute !</p>}
                {champ}
                <Button full size="lg" style={draft.trim() ? primary : undefined} disabled={!draft.trim()}
                  onClick={() => { const last = live.l.length === LIGNES_HISTOIRE; writeHistoire(live, draft); setDraft(''); if (last) setView({ v: 'lire', id: live.id }); else showNotice(`C'est noté. La suite est à ${other}.`); }}>
                  {live.l.length === LIGNES_HISTOIRE ? "Finir l'histoire" : 'Écrire la suite'}
                </Button>
              </>
            ) : (
              <div className="attente"><PencilLine size={30} /><p className="fin-title">La plume est à {other}</p><p className="muted center">Vous lirez tout à la fin, d'un coup. Tu peux fermer.</p></div>
            )}
          </>
        )}
        {!live && (
          <button className="big-action" style={{ background: 'var(--context-adeux)' }} onClick={() => setView({ v: 'debut' })}>
            <span className="big-action-title">Commencer une histoire</span>
            <span className="big-action-sub">Huit phrases à deux, sans voir le début. Le résultat vaut le détour.</span>
          </button>
        )}
        {done.length > 0 && (
          <section className="stack-sm">
            <h2 className="section-title">Nos histoires</h2>
            {done.map((h) => (
              <button key={h.id} className="today-card" style={{ ['--tone' as string]: 'var(--context-adeux)' }} onClick={() => setView({ v: 'lire', id: h.id })}>
                <span className="today-body"><span className="today-label">{formatDate(todayKey(new Date(h.at)))}</span><span className="today-text">{h.l[0].t}</span></span>
              </button>
            ))}
          </section>
        )}
      </div>
    </Ecran>
  );
};

/** L'histoire se dévoile phrase après phrase. */
const Lecture: React.FC<{ h: Histoire; onKeep?: KeepFn; onRemove: () => void }> = ({ h, onKeep, onRemove }) => {
  const { me } = duo();
  const [n, setN] = useState(1);
  const [ask, setAsk] = useState(false);
  useEffect(() => markVue(h.id), [h.id]);
  const all = n >= h.l.length;
  const text = h.l.map((x) => x.t).join('\n');
  return (
    <div className="stack">
      {all && <Confetti />}
      <div className="recit" onClick={() => !all && setN(n + 1)}>
        {h.l.slice(0, n).map((x, i) => <p key={i} className={!x.b ? 'debut' : x.b === me ? 'me' : 'them'}>{x.b && <small>{x.b === me ? 'Toi' : x.b}</small>}{x.t}</p>)}
      </div>
      {!all ? <Button full size="lg" style={primary} onClick={() => setN(n + 1)}>La suite</Button> : (
        <>
          {onKeep && <Button full size="lg" style={primary} onClick={() => onKeep({ text: `Notre histoire à quatre mains\n\n${text}`, source_id: 'histoire' })}>Garder dans nos instants</Button>}
          {ask ? <div className="live-end"><span>Supprimer cette histoire ?</span><button className="link-btn quiet" onClick={() => setAsk(false)}>Non</button><button className="link-btn" onClick={onRemove}>Supprimer</button></div>
            : <button className="link-btn quiet" onClick={() => setAsk(true)}>Supprimer</button>}
        </>
      )}
    </div>
  );
};
