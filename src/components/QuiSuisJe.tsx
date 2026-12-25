import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Check, Smartphone, X } from 'lucide-react';
import { Button } from './UI';
import { Confetti, FinDePartie } from './Fete';
import { Ecran, primary, type KeepFn } from './Ecran';
import { PERSONNAGES } from '../services/adeuxContent';
import { addPerso, listPerso, removePerso } from '../services/parties';
import { useBulleData } from '../services/bulle';
import { playersOrDefault } from '../services/settings';
import { pickFresh } from '../services/random';
import { CONTEXT } from '../theme';

// Position du téléphone, d'après la verticale vue par l'appareil.
//   haut : écran vers le plafond (1) ou vers le sol (-1), 0 quand il est droit sur le front.
//   x, y : quel bord est en haut, pour tourner le texte dans le bon sens.
const lire = (beta: number, gamma: number) => {
  const b = (beta * Math.PI) / 180;
  const g = (gamma * Math.PI) / 180;
  return { haut: Math.cos(b) * Math.cos(g), x: -Math.cos(b) * Math.sin(g), y: Math.sin(b) };
};
const SEUIL = 0.6; // environ 37° d'inclinaison
const DROIT = 0.35; // revenu à peu près droit : la carte suivante peut sortir
const DUREES = [60, 90, 120];
const A_NOUS = 'Nos gens à nous';

type Phase = 'reglages' | 'pose' | 'compte' | 'jeu' | 'bilan' | 'fin';
interface Carte { t: string; ok: boolean }

/** iPhone : l'accès à l'inclinaison se demande une fois, pendant un appui. */
async function autoriser(): Promise<boolean> {
  const D = (window as unknown as { DeviceOrientationEvent?: { requestPermission?: () => Promise<string> } }).DeviceOrientationEvent;
  if (!D) return false;
  if (!D.requestPermission) return true;
  try { return (await D.requestPermission()) === 'granted'; } catch { return false; }
}

/** « Qui suis-je ? » : le téléphone sur le front, l'autre fait deviner. Vers le haut : trouvé. Vers le bas : on passe. */
export const QuiSuisJe: React.FC<{ onClose: () => void; onKeep?: KeepFn }> = ({ onClose, onKeep }) => {
  useBulleData();
  const players = playersOrDefault();
  const perso = listPerso();
  const [phase, setPhase] = useState<Phase>('reglages');
  const [cats, setCats] = useState<string[]>([Object.keys(PERSONNAGES)[0]]);
  const [duree, setDuree] = useState(60);
  const [who, setWho] = useState(0);
  const [scores, setScores] = useState<Record<string, number>>({ [players[0]]: 0, [players[1]]: 0 });
  const [played, setPlayed] = useState(0);
  const [cartes, setCartes] = useState<Carte[]>([]);
  const [mot, setMot] = useState('');
  const [flash, setFlash] = useState<null | 'ok' | 'non'>(null);
  const [left, setLeft] = useState(0);
  const [compte, setCompte] = useState(3);
  const [manuel, setManuel] = useState(false);
  const [angle, setAngle] = useState(0);
  const [box, setBox] = useState({ w: window.innerWidth, h: window.innerHeight });
  const [ajout, setAjout] = useState(false);
  const [nom, setNom] = useState('');

  const pool = cats.flatMap((c) => (c === A_NOUS ? perso.map((p) => p.t) : PERSONNAGES[c] || []));
  const guesser = players[who];
  const helper = players[1 - who];
  const enJeu = phase === 'pose' || phase === 'compte' || phase === 'jeu';

  // Ce que lit le capteur, sans redessiner l'écran à chaque mesure.
  const live = useRef({ phase, flash, mot, manuel, cartes, pool });
  live.current = { phase, flash, mot, manuel, cartes, pool };
  const depuis = useRef(0); // début du geste en cours
  const droitDepuis = useRef(0);

  const audio = useRef<AudioContext | null>(null);
  const son = (f: number, d: number, vol = 0.25) => {
    const c = audio.current;
    if (!c) return;
    const o = c.createOscillator();
    const g = c.createGain();
    o.frequency.value = f;
    g.gain.setValueAtTime(vol, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + d);
    o.connect(g).connect(c.destination);
    o.start();
    o.stop(c.currentTime + d);
  };
  useEffect(() => () => { audio.current?.close().catch(() => undefined); }, []);

  const tirer = (deja: string[]) => {
    const reste = live.current.pool.filter((t) => !deja.includes(t));
    return pickFresh('qui-suis-je', reste) || '';
  };
  const juger = (ok: boolean) => {
    const s = live.current;
    if (s.phase !== 'jeu' || s.flash || !s.mot) return;
    live.current.flash = ok ? 'ok' : 'non';
    depuis.current = Date.now();
    setFlash(ok ? 'ok' : 'non');
    setCartes([...s.cartes, { t: s.mot, ok }]);
    son(ok ? 880 : 240, 0.25);
    navigator.vibrate?.(ok ? 80 : [40, 40, 40]);
  };
  const suivante = () => {
    const s = live.current;
    if (!s.flash) return;
    const t = tirer(s.cartes.map((c) => c.t));
    live.current.flash = null;
    setFlash(null);
    setMot(t);
    if (!t) setPhase('bilan'); // plus personne à deviner
  };

  // Le capteur d'inclinaison, seulement pendant une manche.
  useEffect(() => {
    if (!enJeu) return;
    const taille = () => setBox({ w: window.innerWidth, h: window.innerHeight });
    taille();
    window.addEventListener('resize', taille);
    if (manuel) return () => window.removeEventListener('resize', taille);
    let pos: ReturnType<typeof lire> | null = null;
    const sur = (e: DeviceOrientationEvent) => { if (e.beta !== null && e.gamma !== null) pos = lire(e.beta, e.gamma); };
    // Lu à rythme fixe : certains téléphones n'envoient rien tant qu'on ne bouge pas.
    const regarder = () => {
      const p = pos;
      if (!p) return;
      const droit = Math.abs(p.haut) < DROIT;
      if (Math.abs(p.haut) < 0.5) setAngle(Math.abs(p.x) > Math.abs(p.y) ? (p.x > 0 ? 90 : -90) : 0);
      if (live.current.phase === 'pose') {
        if (!droit) droitDepuis.current = 0;
        else if (!droitDepuis.current) droitDepuis.current = Date.now();
        else if (Date.now() - droitDepuis.current > 700) { droitDepuis.current = 0; live.current.phase = 'compte'; setCompte(3); setPhase('compte'); }
      } else if (live.current.phase === 'jeu') {
        if (live.current.flash) { if (droit && Date.now() - depuis.current > 450) suivante(); }
        else if (p.haut > SEUIL) juger(true);
        else if (p.haut < -SEUIL) juger(false);
      }
    };
    window.addEventListener('deviceorientation', sur);
    const tic = setInterval(regarder, 50);
    const id = setTimeout(() => { if (!pos) setManuel(true); }, 1800);
    return () => { window.removeEventListener('deviceorientation', sur); window.removeEventListener('resize', taille); clearTimeout(id); clearInterval(tic); };
  }, [enJeu, manuel]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sans capteur : la carte suivante arrive toute seule.
  useEffect(() => {
    if (!manuel || !flash) return;
    const id = setTimeout(suivante, 550);
    return () => clearTimeout(id);
  }, [manuel, flash]); // eslint-disable-line react-hooks/exhaustive-deps

  // L'écran ne s'éteint pas pendant qu'il est sur le front.
  useEffect(() => {
    if (!enJeu) return;
    let lock: { release: () => Promise<void> } | null = null;
    let fini = false;
    (navigator as unknown as { wakeLock?: { request: (t: string) => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request('screen')
      .then((l) => { if (fini) l.release().catch(() => undefined); else lock = l; }).catch(() => undefined);
    return () => { fini = true; lock?.release().catch(() => undefined); };
  }, [enJeu]);

  useEffect(() => {
    if (phase !== 'compte') return;
    if (compte === 0) { setMot(tirer([])); setLeft(duree); setPhase('jeu'); son(1040, 0.35); return; }
    son(520, 0.15);
    const id = setTimeout(() => setCompte(compte - 1), 900);
    return () => clearTimeout(id);
  }, [phase, compte]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (phase !== 'jeu') return;
    const end = Date.now() + duree * 1000;
    let last = duree;
    const id = setInterval(() => {
      const l = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      if (l === last) return;
      last = l;
      setLeft(l);
      if (l > 0 && l <= 5) son(620, 0.08);
      if (l === 0) { son(200, 0.8); navigator.vibrate?.(500); setPhase('bilan'); }
    }, 200);
    return () => clearInterval(id);
  }, [phase, duree]); // eslint-disable-line react-hooks/exhaustive-deps

  const lancer = async () => {
    try { audio.current ||= new AudioContext(); audio.current.resume().catch(() => undefined); } catch { /* sans son */ }
    const ok = await autoriser();
    setManuel(!ok);
    setAngle(0);
    setCartes([]);
    setFlash(null);
    setMot('');
    droitDepuis.current = 0;
    setPhase('pose');
  };
  const bons = cartes.filter((c) => c.ok).length;
  /** Range les points de la manche, puis enchaîne. */
  const valider = (fin: boolean) => {
    setScores((s) => ({ ...s, [guesser]: s[guesser] + bons }));
    setPlayed(played + 1);
    setWho(1 - who);
    setPhase(fin ? 'fin' : 'reglages');
  };

  if (enJeu) {
    const tourne = box.w > box.h ? 0 : angle; // l'écran a déjà pivoté tout seul
    const couche = tourne !== 0;
    const w = couche ? box.h : box.w;
    const h = couche ? box.w : box.h;
    const long = Math.max(...(mot || 'mot').split(/\s+/).map((x) => x.length));
    const size = Math.min((w * 0.86) / (long * 0.6), h * 0.3, w * 0.17);
    return (
      <div className={`qsj ${flash || ''}`} role="dialog" aria-modal="true" aria-label="Qui suis-je ?">
        <div className="qsj-page" style={{ width: w, height: h, transform: `translate(-50%, -50%) rotate(${tourne}deg)` }}>
          <button className="icon-btn qsj-x" aria-label="Arrêter la manche" onClick={() => setPhase(cartes.length ? 'bilan' : 'reglages')}><X size={26} /></button>
          {phase === 'pose' && (
            <>
              <Smartphone size={54} style={{ transform: 'rotate(90deg)' }} />
              <p className="qsj-titre">{guesser}, pose le téléphone sur ton front</p>
              <p>Couché, l'écran tourné vers {helper}. {manuel ? '' : 'Ça démarre dès qu\'il est en place.'}</p>
              {manuel && <><p className="qsj-note">L'inclinaison n'est pas disponible : {helper} touchera l'écran pour valider ou passer.</p><Button size="lg" style={{ background: 'var(--on-tone)', color: CONTEXT.adeux }} onClick={() => { setAngle(90); setCompte(3); setPhase('compte'); }}>C'est en place</Button></>}
            </>
          )}
          {phase === 'compte' && <strong className="qsj-compte" key={compte}>{compte || ''}</strong>}
          {phase === 'jeu' && (
            <>
              <span className="qsj-temps">{left}</span>
              {flash ? (
                <strong className="qsj-mot" style={{ fontSize: Math.min(h * 0.26, w * 0.13) }}>{flash === 'ok' ? 'Trouvé !' : 'On passe'}</strong>
              ) : <strong className="qsj-mot" key={mot} style={{ fontSize: size }}>{mot}</strong>}
              {manuel ? (
                <div className="qsj-boutons"><button onClick={() => juger(false)}><ArrowDown size={22} /> Passer</button><button onClick={() => juger(true)}><Check size={22} /> Trouvé</button></div>
              ) : <span className="qsj-aide"><span><ArrowUp size={16} /> trouvé</span><span><ArrowDown size={16} /> passer</span></span>}
            </>
          )}
        </div>
      </div>
    );
  }

  if (phase === 'fin') {
    return (
      <Ecran title="Qui suis-je ?" onBack={onClose} k="fin">
        <FinDePartie scores={scores} onClose={onClose} onReplay={() => { setScores({ [players[0]]: 0, [players[1]]: 0 }); setPlayed(0); setPhase('reglages'); }}
          onKeep={onKeep && (() => onKeep({ text: 'Une partie de « Qui suis-je ? »', source_id: 'qui-suis-je' }))} />
      </Ecran>
    );
  }

  if (phase === 'bilan') {
    return (
      <Ecran title="Qui suis-je ?" onBack={() => setPhase('reglages')} k="bilan">
        <div className="stack">
          {bons > 0 && <Confetti />}
          <p className="fin-title">{bons ? `${bons} trouvé${bons > 1 ? 's' : ''} pour ${guesser}` : 'Rien trouvé, mais quel spectacle'}</p>
          {cartes.length > 0 && (
            <>
              <p className="muted small center" style={{ margin: 0 }}>Un geste mal compris ? Touche une ligne pour corriger.</p>
              <div className="qsj-liste">
                {cartes.map((c, i) => (
                  <button key={i} className={c.ok ? 'ok' : ''} aria-pressed={c.ok} onClick={() => setCartes(cartes.map((x, k) => (k === i ? { ...x, ok: !x.ok } : x)))}>
                    {c.ok ? <Check size={18} /> : <ArrowDown size={18} />}<span>{c.t}</span><small>{c.ok ? 'trouvé' : 'passé'}</small>
                  </button>
                ))}
              </div>
            </>
          )}
          <Button full size="lg" style={primary} onClick={() => valider(false)}>Au tour de {helper}</Button>
          {played % 2 === 1 && <button className="link-btn quiet" onClick={() => valider(true)}>Terminer la partie</button>}
        </div>
      </Ecran>
    );
  }

  const noms = [...Object.keys(PERSONNAGES), A_NOUS];
  const basculer = (c: string) => { if (c === A_NOUS && !perso.length) { setAjout(true); return; } setCats(cats.includes(c) ? cats.filter((x) => x !== c) : [...cats, c]); };
  const ajouter = () => { if (!nom.trim()) return; addPerso(nom); setNom(''); if (!cats.includes(A_NOUS)) setCats([...cats, A_NOUS]); };
  return (
    <Ecran title="Qui suis-je ?" onBack={onClose} k="reglages">
      <div className="stack">
        {played > 0 && <div className="score-strip">{players.map((n) => <div key={n} className="score-cell"><span className="name">{n}</span><span className="pts">{scores[n]}</span></div>)}</div>}
        <p className="soiree-label" style={{ margin: 0 }}>Qui devine ?</p>
        <div className="segmented">{players.map((n, i) => <button key={n} className={who === i ? 'on' : ''} onClick={() => setWho(i)}>{n}</button>)}</div>
        <p className="soiree-label" style={{ margin: 0 }}>On pioche dans quoi ?</p>
        <div className="qsj-cats">{noms.map((c) => <button key={c} className={cats.includes(c) ? 'on' : ''} aria-pressed={cats.includes(c)} onClick={() => basculer(c)}>{c}{c === A_NOUS && perso.length > 0 ? ` (${perso.length})` : ''}</button>)}</div>
        <button className="link-btn quiet" onClick={() => setAjout(!ajout)}>{ajout ? 'Fermer la liste' : 'Ajouter vos proches, vos collègues, le voisin…'}</button>
        {ajout && (
          <div className="stack-sm">
            <form className="row" onSubmit={(e) => { e.preventDefault(); ajouter(); }}>
              <input className="field" style={{ flex: 1, minWidth: 0 }} value={nom} maxLength={40} onChange={(e) => setNom(e.target.value)} placeholder="Tonton, la boulangère…" aria-label="Quelqu'un que vous connaissez" />
              <Button type="submit" variant="secondary" disabled={!nom.trim()}>Ajouter</Button>
            </form>
            <div className="qsj-cats">{perso.map((p) => <button key={p.id} onClick={() => { removePerso(p.id); if (perso.length === 1) setCats(cats.filter((x) => x !== A_NOUS)); }} aria-label={`Retirer ${p.t}`}>{p.t} <X size={14} style={{ verticalAlign: -2 }} /></button>)}</div>
          </div>
        )}
        <div className="segmented">{DUREES.map((d) => <button key={d} className={duree === d ? 'on' : ''} onClick={() => setDuree(d)}>{d} s</button>)}</div>
        <div className="qsj-regles">
          <span><ArrowUp size={20} /><b>Vers le haut</b>trouvé</span>
          <span><ArrowDown size={20} /><b>Vers le bas</b>on passe</span>
        </div>
        <Button full size="lg" disabled={!pool.length} style={pool.length ? primary : undefined} onClick={lancer}>C'est parti, {guesser}</Button>
      </div>
    </Ecran>
  );
};
