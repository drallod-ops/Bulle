import React, { useState } from 'react';
import { Sun, CloudSun, Cloud, CloudRain, CloudLightning, type LucideIcon } from 'lucide-react';
import { cielOf, duo, fillOf, thumb, type Ciel, type Jour, type Meteo } from '../services/bulle';

const CIEL_ICONS: Record<Ciel, LucideIcon> = { soleil: Sun, eclaircie: CloudSun, nuages: Cloud, pluie: CloudRain, orage: CloudLightning };
export const CielIcon: React.FC<{ ciel: Ciel; size?: number }> = ({ ciel, size = 20 }) => {
  const Icon = CIEL_ICONS[ciel];
  return <Icon size={size} />;
};

const colors = (jour: Jour | undefined, me: string, other: string, a = 'var(--context-adeux)', b = 'var(--accent)') => ({
  ['--a' as string]: cielOf(jour?.meteo[me]?.c)?.color || a,
  ['--b' as string]: cielOf(jour?.meteo[other]?.c)?.color || b,
});

/** La bulle du jour : elle se remplit à deux, et prend la couleur de vos deux ciels. */
export const Bubble: React.FC<{ jour?: Jour; onClick?: () => void; label: string; size?: number }> = ({ jour, onClick, label, size = 208 }) => {
  const { me, other } = duo();
  const fill = fillOf(jour);
  const inner = (
    <>
      <span className="bub-water" style={{ height: `${fill === 1 ? 112 : fill * 82}%` }}><i /><i /></span>
      <span className="bub-skies">
        <Sky name="Toi" meteo={jour?.meteo[me]} />
        <Sky name={other} meteo={jour?.meteo[other]} />
      </span>
      <span className="bub-shine" />
    </>
  );
  const style = { ...colors(jour, me, other), ['--s' as string]: `${size}px` };
  return (
    <div className="bub-wrap" style={style}>
      {onClick ? <button className={`bub${fill === 1 ? ' full' : ''}`} onClick={onClick} aria-label={label}>{inner}</button> : <div className={`bub${fill === 1 ? ' full' : ''}`} role="img" aria-label={label}>{inner}</div>}
      {[0, 1, 2, 3].map((i) => <Floaty key={i} i={i} />)}
    </div>
  );
};

const Sky: React.FC<{ name: string; meteo?: Meteo }> = ({ name, meteo }) => (
  <span className={`bub-sky${meteo ? '' : ' none'}`}>
    <span className="bub-ico">{meteo ? <CielIcon ciel={meteo.c} size={30} /> : <span aria-hidden="true">?</span>}</span>
    <small>{name}</small>
  </span>
);

/** Les petites bulles autour éclatent quand on les touche, juste pour le plaisir. */
const Floaty: React.FC<{ i: number }> = ({ i }) => {
  const [popped, setPopped] = useState(false);
  const pop = () => {
    setPopped(true);
    setTimeout(() => setPopped(false), 2600);
  };
  return <button className={`floaty f${i}${popped ? ' pop' : ''}`} onClick={pop} tabIndex={-1} aria-hidden="true" />;
};

/** Une journée en miniature : sa photo, sinon les couleurs de vos deux ciels. */
export const MiniBubble: React.FC<{ jour?: Jour; children?: React.ReactNode }> = ({ jour, children }) => {
  const { me, other } = duo();
  const fill = fillOf(jour);
  const some = !!jour && !jour.photo && !Object.keys(jour.meteo).length;
  return (
    <span className={`mini${jour?.photo ? ' photo' : jour && !some ? ' sky' : some ? ' some' : ''}${fill === 1 ? ' full' : ''}`} style={colors(jour, me, other, '#E9DFCF', '#E9DFCF')}>
      {jour?.photo && <img src={thumb(jour.photo)} alt="" loading="lazy" />}
      <span className="mini-n">{children}</span>
    </span>
  );
};

/** Bulles qui montent, pour fêter une bulle complète. */
export const Rising: React.FC<{ n?: number }> = ({ n = 16 }) => (
  <div className="rising" aria-hidden="true">
    {Array.from({ length: n }, (_, i) => (
      <i key={i} style={{ left: `${(i * 37 + 9) % 97}%`, width: 10 + ((i * 7) % 26), height: 10 + ((i * 7) % 26), animationDelay: `${(i * 0.31) % 3.2}s`, animationDuration: `${3.6 + ((i * 5) % 7) * 0.4}s` }} />
    ))}
  </div>
);
