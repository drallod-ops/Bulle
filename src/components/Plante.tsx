import React, { useRef, useState } from 'react';
import { Brush, Camera, ChevronDown, Droplet, Leaf, Shovel, Sprout, Sun, Wind, AlertTriangle, PawPrint, type LucideIcon } from 'lucide-react';
import { Button } from './UI';
import { Ecran, useSuite } from './Ecran';
import { useBulleData } from '../services/bulle';
import { formatDate } from '../services/time';
import { showNotice, showUndo } from '../stores/undoStore';
import { CONTEXT } from '../theme';
import { NOM, TACHES, ajouterPhoto, commencer, dansCombien, debutPlante, dejaSeche, dues, encoreHumide, fait, journal, photosPlante, plusTard, rythmeDuJour, taches, type Tache } from '../services/plante';

const vert = { background: CONTEXT.instants, color: 'var(--on-tone)' };
const ICONES: Record<Tache, LucideIcon> = { eau: Droplet, soin: Brush, engrais: Sprout, rempotage: Shovel, photo: Camera };

// Les palmes : angle, longueur, couleur. Les dernières passent devant.
const PALMES: [number, number, 'x' | 'y'][] = [[-74, 40, 'y'], [74, 40, 'y'], [-22, 56, 'y'], [22, 56, 'y'], [-54, 48, 'x'], [54, 48, 'x'], [-36, 54, 'x'], [36, 54, 'x'], [-8, 60, 'x'], [9, 58, 'y']];
const Palme: React.FC<{ a: number; l: number; c: string }> = ({ a, l, c }) => {
  const s = a < 0 ? -1 : 1;
  const pli = (Math.abs(a) / 74) * 20 + 4;
  // Tige courbée, et des folioles de chaque côté qui rapetissent vers la pointe.
  const rad = (a * Math.PI) / 180;
  const fx = 60 + Math.sin(rad) * l, fy = 82 - Math.cos(rad) * l;
  const cx = 60 + Math.sin(rad * 0.45) * l * 0.62, cy = 82 - Math.cos(rad * 0.45) * l * 0.86;
  const ex = fx + s * 3, ey = fy + pli * 0.55;
  const pt = (t: number) => [(1 - t) ** 2 * 60 + 2 * t * (1 - t) * cx + t * t * ex, (1 - t) ** 2 * 82 + 2 * t * (1 - t) * cy + t * t * ey];
  const feuilles = Array.from({ length: 8 }, (_, i) => {
    const t = 0.4 + i * 0.083;
    const [x, y] = pt(t); const [x2, y2] = pt(t + 0.02);
    const d = Math.atan2(y2 - y, x2 - x);
    const n = 15 - i * 1.1;
    return [-0.75, 0.75].map((o) => `M${x.toFixed(1)} ${y.toFixed(1)}q${(Math.cos(d + o * 0.6) * n * 0.6).toFixed(1)} ${(Math.sin(d + o * 0.6) * n * 0.6).toFixed(1)} ${(Math.cos(d + o) * n).toFixed(1)} ${(Math.sin(d + o) * n + 2).toFixed(1)}`).join('');
  }).join('');
  return <g className={c}><path className="tige" d={`M60 84Q${cx.toFixed(1)} ${cy.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`} /><path d={feuilles} /></g>;
};

/** Pétunia, dessinée d'après la vraie : un palmier d'Arec dans son pot vert à facettes. */
export const PlanteDessin: React.FC<{ size?: number; visage?: boolean }> = ({ size = 40, visage }) => (
  <svg className={`plante-svg${visage ? ' vie' : ''}`} viewBox="0 0 120 120" width={size} height={size} aria-hidden="true">
    <g className="palmes">{PALMES.map(([a, l, c]) => <Palme key={a} a={a} l={l} c={c} />)}</g>
    <path className="terre" d="M40 82h40v6H40z" />
    <path className="pot" d="M37 83h46l-4 30a4 4 0 0 1-4 3H45a4 4 0 0 1-4-3z" />
    <path className="facette" d="M50 84l2 31M70 84l-2 31" />
    {visage && <g className="visage"><path d="M50 98q2.5-3 5 0M65 98q2.5-3 5 0M56.5 103q3.5 3.5 7 0" /></g>}
  </svg>
);

const FICHE: { icon: LucideIcon; t: string; d: string }[] = [
  { icon: Sun, t: 'Sa place', d: "Beaucoup de lumière, sans soleil direct sur les palmes. L'idéal est à un mètre environ d'une fenêtre à l'est ou à l'ouest, derrière un voilage l'été. Plus loin, elle vit bien mais pousse moins." },
  { icon: Wind, t: "L'air", d: "Elle aime l'humidité, surtout quand le chauffage tourne. Vaporise ses palmes quand tu y penses, et garde-la loin du radiateur et des courants d'air. Entre 16 et 24 °C, elle est bien." },
  { icon: Droplet, t: "L'eau", d: "Mieux vaut un peu trop sec que trop mouillé : ses racines n'aiment pas tremper. Jamais d'eau qui reste au fond du cache-pot." },
  { icon: AlertTriangle, t: "Si quelque chose cloche", d: "Pointes brunes : air trop sec ou manque d'eau. Palmes qui jaunissent avec une terre mouillée : trop d'eau. Petites toiles sous les feuilles : des araignées rouges, une bonne douche tiède aide. Une vieille palme du bas qui sèche, c'est normal : coupe-la." },
  { icon: PawPrint, t: 'Les animaux', d: "L'Areca n'est pas toxique pour les chats et les chiens." },
];

export const Plante: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  useBulleData();
  useSuite(false);
  const debut = debutPlante();
  const [ouvert, setOuvert] = useState<Tache | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [tout, setTout] = useState(false);
  const fichier = useRef<HTMLInputElement>(null);

  const hero = (
    <div className="plante-hero">
      <PlanteDessin size={210} visage />
      <h2>{NOM}</h2>
      <p>Palmier d'Arec</p>
    </div>
  );

  if (!debut) {
    return (
      <Ecran title={NOM} onBack={onClose}>
        <div className="stack">
          {hero}
          <p className="moment-text">Bulle vous dira quand l'arroser, la nourrir ou la rempoter, selon la saison. Pour commencer : quand a-t-elle eu de l'eau pour la dernière fois ?</p>
          {([["Aujourd'hui", 0], ['Il y a 2 ou 3 jours', 3], ['Il y a une semaine environ', 7], ['Je ne sais pas', null]] as const).map(([l, n]) => <Button key={l} full size="lg" variant="secondary" onClick={() => commencer(n)}>{l}</Button>)}
        </div>
      </Ecran>
    );
  }

  const liste = taches();
  const [premier, ...suite] = [...liste.filter((t) => t.k === 'eau' && dues().some((d) => d.k === 'eau')), ...liste.filter((t) => !(t.k === 'eau' && dues().some((d) => d.k === 'eau')))];
  const due = (k: Tache) => dues().some((d) => d.k === k);
  const valider = (k: Tache) => {
    if (k === 'photo') { fichier.current?.click(); return; }
    const annuler = fait(k);
    setOuvert(null);
    showUndo(`C'est noté, ${NOM} te remercie.`, annuler);
  };
  const actions = (k: Tache) => (
    <>
      <Button full size="lg" style={vert} disabled={k === 'photo' && envoi} onClick={() => valider(k)}>{k === 'photo' ? (envoi ? 'Envoi de la photo…' : 'Ajouter une photo') : due(k) ? "C'est fait" : "Fait aujourd'hui"}</Button>
      {k === 'eau' && (due(k)
        ? <button className="link-btn" onClick={() => { encoreHumide(); showNotice('Parfait, on attend encore un peu. Bulle ajuste son rythme.'); }}>La terre est encore humide</button>
        : <button className="link-btn quiet" onClick={() => { dejaSeche(); showNotice("C'est donc pour aujourd'hui. Bulle ajuste son rythme."); }}>La terre est déjà sèche</button>)}
      {k !== 'eau' && due(k) && <button className="link-btn quiet" onClick={() => { plusTard(k); setOuvert(null); }}>{k === 'rempotage' ? "Pas à l'étroit, l'an prochain" : 'Plus tard'}</button>}
    </>
  );
  const Icone = ICONES[premier.k];
  const photos = photosPlante();
  const log = journal();

  return (
    <Ecran title={NOM} onBack={onClose}>
      <div className="stack">
        <input ref={fichier} type="file" accept="image/*" hidden aria-label="Photo de la plante" onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          setEnvoi(true);
          try { await ajouterPhoto(f); showNotice('Photo ajoutée à sa vie.'); } catch { showNotice("La photo n'a pas pu être envoyée. Réessaie quand tu as du réseau."); }
          setEnvoi(false);
        }} />
        {hero}

        <section className="plante-carte">
          <span className="plante-quand"><Icone size={18} /> {dansCombien(premier.le)}</span>
          <h3>{TACHES[premier.k].nom}</h3>
          <p>{TACHES[premier.k].comment}</p>
          {actions(premier.k)}
        </section>

        <h2 className="section-title">Et ensuite</h2>
        <div className="stack-sm">
          {suite.map(({ k, le }) => {
            const I = ICONES[k];
            return (
              <div key={k} className="plante-ligne">
                <button aria-expanded={ouvert === k} onClick={() => setOuvert(ouvert === k ? null : k)}>
                  <span className="today-icon"><I size={19} /></span>
                  <span className="today-body"><strong>{TACHES[k].nom}</strong><small>{dansCombien(le)}</small></span>
                  <ChevronDown size={18} style={{ transform: ouvert === k ? 'rotate(180deg)' : undefined }} />
                </button>
                {ouvert === k && <div className="stack-sm"><p>{TACHES[k].comment}</p>{actions(k)}</div>}
              </div>
            );
          })}
        </div>
        <p className="muted small center" style={{ margin: 0 }}>En ce moment, à peu près un arrosage tous les {rythmeDuJour()} jours. Ça change avec la saison et avec vos réponses.</p>

        <h2 className="section-title">Sa vie</h2>
        {photos.length > 0 ? (
          <div className="plante-photos">{photos.map((p) => <figure key={p.id}><img src={p.url} alt={`${NOM}, ${formatDate(p.d)}`} loading="lazy" /><figcaption>{formatDate(p.d)}</figcaption></figure>)}</div>
        ) : <p className="muted" style={{ margin: 0 }}>Sa première photo ira ici. Ensuite, une tous les six mois pour la voir grandir.</p>}
        {log.length > 0 && (
          <ul className="plante-log">
            {log.slice(0, tout ? 200 : 5).map((l) => { const I = ICONES[l.k] || Leaf; return <li key={l.id}><I size={16} /><span>{TACHES[l.k]?.fait.replace(/^./, (c) => c.toUpperCase())}{l.by ? ` par ${l.by}` : ''}</span><small>{formatDate(l.d, false)}</small></li>; })}
          </ul>
        )}
        {log.length > 5 && !tout && <button className="link-btn quiet" onClick={() => setTout(true)}>Voir plus</button>}

        <h2 className="section-title">Bien s'en occuper</h2>
        <div className="stack-sm">{FICHE.map((x) => <div key={x.t} className="plante-fiche"><x.icon size={20} /><p><strong>{x.t}</strong>{x.d}</p></div>)}</div>
      </div>
    </Ecran>
  );
};
