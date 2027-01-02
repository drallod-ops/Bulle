import React, { useEffect, useState } from 'react';
import { Bomb, Check, Eye, EyeOff, Hourglass, RefreshCw } from 'lucide-react';
import { Button } from './UI';
import { Confetti } from './Fete';
import { Ecran, primary, useSuite, type KeepFn } from './Ecran';
import { abandonner, arreter, donnerIndice, grilleDe, lancer, lire, nouvelleGrille, partieEnCours, retourner, TOURS, verifier, type Partie } from '../services/codes';
import { markVue } from '../services/parties';
import { duo, useBulleData } from '../services/bulle';

const TITRE = 'Codename';
interface Case { cls: string; icon?: 'ok' | 'piege'; onClick?: () => void; on?: boolean; aide?: string }

/** Le mot tient toujours sur une ligne, même les plus longs. */
const Plateau: React.FC<{ mots: string[]; of: (i: number) => Case }> = ({ mots, of }) => (
  <div className="codes">
    {mots.map((m, i) => {
      const c = of(i);
      return (
        <button key={`${i}${m}`} className={`${c.cls}${c.on ? ' on' : ''}`} disabled={!c.onClick} aria-pressed={c.onClick ? !!c.on : undefined}
          aria-label={c.aide ? `${m}, ${c.aide}` : m} onClick={c.onClick} style={{ fontSize: m.length > 7 ? 13 : m.length > 6 ? 14 : 15 }}>
          {c.icon === 'ok' && <Check size={13} strokeWidth={3} />}{c.icon === 'piege' && <Bomb size={13} />}{m}
        </button>
      );
    })}
  </div>
);
const Legende: React.FC = () => (
  <p className="codes-legende"><span><i className="v" />à faire deviner</span><span><i className="x" />piège</span><span><i className="n" />neutre</span></p>
);

/** « Codename » : un indice d'un mot pour en faire deviner plusieurs, sans tomber sur les pièges. */
export const NomsDeCode: React.FC<{ onClose: () => void; onKeep?: KeepFn }> = ({ onClose, onKeep }) => {
  useBulleData();
  const { me, other } = duo();
  const partie = partieEnCours();
  const [neuve, setNeuve] = useState<Omit<Partie, 'id'> | null>(null);
  const [sel, setSel] = useState<number[]>([]);
  const [indice, setIndice] = useState('');
  const [secret, setSecret] = useState(false);
  const [ask, setAsk] = useState(false);
  const vivante = partie && lire(partie).w ? partie : undefined;
  // Si l'autre a lancé une partie pendant que je préparais la mienne, on joue la sienne.
  const g: Omit<Partie, 'id'> | undefined = vivante || neuve || partie;
  const e = g && lire(g);
  const etape = g ? `${vivante?.id || 'neuve'}${g.t.length}${e!.phase}` : '';
  useEffect(() => { setSel([]); setIndice(''); setSecret(false); setAsk(false); }, [etape]);
  useSuite(!!vivante && e!.w !== me);
  const finie = !!g && !e!.w;
  useEffect(() => { if (finie && partie) markVue(partie.id); }, [finie, partie?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const regles = (
    <div className="codes-regles">
      <p><b>1.</b> 25 mots sur la table. Chacun a sa grille secrète, avec 9 mots à faire deviner à l'autre.</p>
      <p><b>2.</b> Tu donnes un seul mot comme indice, pour en faire deviner un ou plusieurs. {other} les retourne, puis te donne un indice à son tour.</p>
      <p><b>3.</b> Un mot neutre arrête le tour. Un piège fait perdre la partie.</p>
      <p><b>4.</b> Trouvez les 15 mots en {TOURS} tours.</p>
    </div>
  );

  if (!g || !e) {
    return (
      <Ecran title={TITRE} onBack={onClose} k="accueil">
        <div className="stack">
          <p className="fin-title">Vous êtes dans la même équipe</p>
          {regles}
          <div className="bas"><Button full size="lg" style={primary} onClick={() => setNeuve(nouvelleGrille())}>Commencer une partie</Button></div>
        </div>
      </Ecran>
    );
  }

  const cle = grilleDe(g, me);
  const mot = (i: number) => g.m[i];
  const trouve: Case = { cls: 'trouve', icon: 'ok', aide: 'trouvé' };
  const maGrille = (i: number): Case => (e.found[i] ? trouve : { cls: cle[i], icon: cle[i] === 'x' ? 'piege' : undefined, aide: { v: 'à faire deviner', x: 'piège', n: 'neutre' }[cle[i]] });
  const carnet = g.t.length > 0 && (
    <section className="stack-sm">
      <h2 className="section-title">Les indices</h2>
      {g.t.map((t, i) => ({ t, i })).reverse().map(({ t, i }) => (
        <div key={i} className="codes-tour">
          <span><small>{t.b === me ? 'Toi' : t.b}</small><b>{t.c ? `${t.c}, ${t.n}` : 'Sans indice'}</b></span>
          <span className="codes-puces">
            {t.g.map((x) => <i key={x} className={grilleDe(g, t.b)[x]}>{mot(x)}</i>)}
            {!t.g.length && <small>{i === g.t.length - 1 && !finie ? 'à deviner…' : 'rien'}</small>}
          </span>
        </div>
      ))}
    </section>
  );

  if (finie) {
    const gagne = e.phase === 'gagne';
    const n = g.t.length;
    return (
      <Ecran title={TITRE} onBack={onClose} regles={regles} k="fin">
        <div className="stack">
          {gagne && <Confetti />}
          <p className="fin-title">{gagne ? 'Mission accomplie !' : e.tour > TOURS ? 'Raté, de peu' : 'Aïe, un piège !'}</p>
          <p className="muted center" style={{ margin: 0 }}>{gagne ? `Les 15 mots trouvés en ${n} tours.` : `« ${mot(e.fatal)} » ${e.tour > TOURS ? "n'était pas un des mots à trouver" : `était un piège dans la grille ${e.giver === me ? 'de ton côté' : `de ${e.giver}`}`}. Il en restait ${e.left}.`}</p>
          <Plateau mots={g.m} of={(i) => {
            const v = g.k[0][i] === 'v' || g.k[1][i] === 'v';
            const x = g.k[0][i] === 'x' || g.k[1][i] === 'x';
            return e.found[i] ? trouve : { cls: `${v ? 'v' : x ? 'x' : 'n'}${i === e.fatal ? ' fatal' : ''}`, icon: !v && x ? 'piege' : undefined };
          }} />
          <Button full size="lg" style={primary} onClick={() => setNeuve(nouvelleGrille())}>Nouvelle partie</Button>
          {onKeep && gagne && <button className="link-btn quiet" onClick={() => onKeep({ text: `Une partie de « ${TITRE} » gagnée en ${n} tours`, source_id: 'noms-de-code' })}>Garder cet instant</button>}
          {carnet}
        </div>
      </Ecran>
    );
  }

  const aMoi = e.w === me;
  const t = g.t[e.tour - 1];
  const indiceFaux = verifier(indice, g.m.filter((_, i) => !e.found[i]));
  const pret = sel.length > 0 && !!indice.trim() && !indiceFaux;
  // Je viens de retourner un mot neutre : on le dit, sinon l'écran change sans explication.
  const avant = g.t[g.t.length - 1];
  const rate = avant && avant.b !== me ? avant.g.find((x) => grilleDe(g, avant.b)[x] === 'n') : undefined;
  const envoyer = () => {
    if (!pret) return;
    if (vivante) donnerIndice(vivante, indice.trim(), sel.length);
    else { lancer(g, indice.trim(), sel.length); setNeuve(null); }
  };
  const compte = <p className="codes-compte"><span><b>{e.left}</b> mot{e.left > 1 ? 's' : ''} à trouver</span><span>{e.phase === 'souffle' ? 'Dernière chance' : <>Tour <b>{e.tour}</b> sur {TOURS}</>}</span></p>;
  const quitter = vivante && (ask
    ? <div className="live-end"><span>Abandonner la partie pour vous deux ?</span><button className="link-btn quiet" onClick={() => setAsk(false)}>Non</button><button className="link-btn" onClick={() => abandonner(vivante)}>Abandonner</button></div>
    : <button className="link-btn quiet" onClick={() => setAsk(true)}>Abandonner la partie</button>);

  // ─── À moi de donner un indice ───
  if (aMoi && e.phase === 'indice') {
    return (
      <Ecran title={TITRE} onBack={onClose} regles={regles} k={etape}>
        <div className="stack">
          {compte}
          {rate !== undefined && <p className="codes-consigne"><b>« {mot(rate)} » était neutre.</b> Le tour s'arrête, à toi de donner un indice.</p>}
          <p className="codes-consigne">Touche les mots verts que tu veux faire deviner, puis trouve un indice qui les relie.</p>
          <Plateau mots={g.m} of={(i) => (cle[i] === 'v' && !e.found[i]
            ? { ...maGrille(i), on: sel.includes(i), onClick: () => setSel(sel.includes(i) ? sel.filter((x) => x !== i) : [...sel, i]) } : maGrille(i))} />
          <Legende />
          <form className="codes-indice" onSubmit={(ev) => { ev.preventDefault(); envoyer(); }}>
            <input className="field" value={indice} maxLength={24} autoComplete="off" onChange={(ev) => setIndice(ev.target.value)} placeholder="Ton indice, en un mot" aria-label="Ton indice, en un mot" />
            <strong aria-label={`Pour ${sel.length} mots`}>{sel.length}</strong>
          </form>
          {indiceFaux && <p className="small center" role="alert" style={{ margin: 0, color: 'var(--rust)', fontWeight: 600 }}>{indiceFaux}</p>}
          <Button full size="lg" disabled={!pret} style={pret ? primary : undefined} onClick={envoyer}>{pret ? `Envoyer « ${indice.trim()}, ${sel.length} » à ${other}` : `Envoyer à ${other}`}</Button>
          {!vivante && <button className="link-btn quiet" onClick={() => { setNeuve(nouvelleGrille()); setSel([]); }}><RefreshCw size={15} style={{ verticalAlign: -2, marginRight: 6 }} />D'autres mots</button>}
          {carnet}
          {quitter}
        </div>
      </Ecran>
    );
  }

  const bulle = t?.c ? (
    <div className="codes-bulle"><small>{t.b === me ? 'Ton indice' : `L'indice de ${t.b}`}</small><strong>{t.c}<i>{t.n}</i></strong></div>
  ) : <p className="codes-consigne">Plus d'indice : retrouvez les derniers mots de mémoire. La moindre erreur fait perdre.</p>;
  const voile = <button className="link-btn quiet" aria-pressed={secret} onClick={() => setSecret(!secret)}>{secret ? <EyeOff size={16} style={{ verticalAlign: -3, marginRight: 6 }} /> : <Eye size={16} style={{ verticalAlign: -3, marginRight: 6 }} />}{secret ? 'Revenir au jeu' : 'Voir ma grille secrète'}</button>;
  const nus = (i: number): Case => (e.found[i] ? trouve : e.neutres[e.giver].includes(i) ? { cls: 'n', aide: 'neutre' } : { cls: '' });

  // ─── À moi de deviner ───
  if (aMoi) {
    const choix = sel[0];
    const deja = t?.g.length || 0;
    return (
      <Ecran title={TITRE} onBack={onClose} regles={regles} k={etape}>
        <div className="stack">
          {compte}
          {bulle}
          <Plateau mots={g.m} of={(i) => {
            if (secret) return maGrille(i);
            const c = nus(i);
            return c.cls ? c : { cls: '', on: choix === i, onClick: () => setSel(choix === i ? [] : [i]) };
          }} />
          {secret ? <Legende /> : <Button full size="lg" disabled={choix === undefined} style={choix !== undefined ? primary : undefined} onClick={() => { retourner(vivante!, choix); setSel([]); }}>{choix === undefined ? 'Touche un mot' : `Retourner « ${mot(choix)} »`}</Button>}
          {deja > 0 && !secret && <Button full variant="secondary" onClick={() => arreter(vivante!)}>{e.phase === 'souffle' ? `Laisser ${other} continuer` : "Je m'arrête là"}</Button>}
          {voile}
          {carnet}
          {quitter}
        </div>
      </Ecran>
    );
  }

  // ─── J'attends l'autre ───
  return (
    <Ecran title={TITRE} onBack={onClose} regles={regles} k={etape}>
      <div className="stack">
        {compte}
        {e.phase === 'indice' ? <p className="codes-consigne"><Hourglass size={16} style={{ verticalAlign: -3, marginRight: 6 }} />{other} cherche un indice pour toi. Tu peux fermer.</p> : <>{bulle}<p className="codes-consigne"><Hourglass size={16} style={{ verticalAlign: -3, marginRight: 6 }} />À {other} de deviner. Tu peux fermer.</p></>}
        <Plateau mots={g.m} of={maGrille} />
        <Legende />
        {carnet}
        {quitter}
      </div>
    </Ecran>
  );
};
