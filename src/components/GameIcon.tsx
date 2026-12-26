import React from 'react';

// Petites illustrations des jeux, aux couleurs du thème.
// Classes (modules.css) : a orange, b miel, c vert, d rose, p papier ; tr trait foncé, tp trait papier.
const DESSINS: Record<string, React.ReactNode> = {
  'question-du-jour': (
    <>
      <path className="a" d="M10 7h28a6 6 0 0 1 6 6v16a6 6 0 0 1-6 6H23l-9 8v-8h-4a6 6 0 0 1-6-6V13a6 6 0 0 1 6-6z" />
      <path className="p" d="M24 30c-6-4-9-7-9-11a4.6 4.6 0 0 1 9-1.6A4.6 4.6 0 0 1 33 19c0 4-3 7-9 11z" />
    </>
  ),
  'defi-semaine': (
    <>
      <circle className="a" cx="22" cy="26" r="18" /><circle className="p" cx="22" cy="26" r="12" /><circle className="a" cx="22" cy="26" r="6" />
      <path className="tr" d="M22 26 38 10" /><path className="c" d="m36 12 1-7 5 1 1 5-7 1z" />
    </>
  ),
  'tri-questions': (
    <>
      <rect className="b" x="5" y="10" width="21" height="29" rx="4" transform="rotate(-10 15 25)" />
      <path className="tp" d="m11.5 21.5 7 6m-6 .8 5.2-7.8" />
      <rect className="c" x="22" y="9" width="21" height="29" rx="4" transform="rotate(9 32 24)" />
      <path className="tp" d="m27 24 4 4.5 7-8.5" />
    </>
  ),
  'qui-connait-mieux': (
    <>
      <path className="a" d="M3 43c0-8 5-12 12-12s12 4 12 12z" /><circle className="a" cx="15" cy="21" r="8.5" />
      <path className="c" d="M22 43c0-8 5-12 12-12s12 4 12 12z" /><circle className="c" cx="34" cy="21" r="8.5" />
      <path className="tp" d="M12 22.5c1.5 2.5 4.5 2.5 6 0M31 22.5c1.5 2.5 4.5 2.5 6 0" />
      <path className="d" d="M24.5 12c-4-2.7-6-4.5-6-7a3 3 0 0 1 6-1 3 3 0 0 1 6 1c0 2.5-2 4.3-6 7z" />
    </>
  ),
  'tu-preferes': (
    <>
      <path className="tb" d="M16 14c-3-3 3-5 0-9M25 14c-3-3 3-5 0-9" />
      <path className="ta" d="M34 23h3a5.5 5.5 0 0 1 0 11h-4" />
      <path className="a" d="M7 18h28v14a10 10 0 0 1-10 10h-8A10 10 0 0 1 7 32z" />
      <path className="p" d="M21 36c-5-3.3-7.3-5.8-7.3-9a3.7 3.7 0 0 1 7.3-1.2A3.7 3.7 0 0 1 28.3 27c0 3.2-2.3 5.7-7.3 9z" />
    </>
  ),
  dessine: (
    <>
      <path className="ta" d="M5 38c5-9 9-9 9-4s4 6 7 1 6-3 6 1 5 5 9 2" />
      <path className="b" d="M18 23 34 6l8 7-16 17z" /><path className="d" d="m34 6 2-2.2a3 3 0 0 1 4.2-.3l3.6 3.2a3 3 0 0 1 .3 4.2L42 13z" />
      <path className="p" d="m18 23 8 7-10 3z" /><path className="n" d="m17 28.3 3.2 3-4.2 1.7z" />
    </>
  ),
  'noms-de-code': (
    <>
      <path className="b" d="M12 20h24v8a12 13 0 0 1-24 0z" />
      <path className="n" d="M14 24h9v2.5a4.5 4.5 0 0 1-9 0zM25 24h9v2.5a4.5 4.5 0 0 1-9 0zM22 24h4v2h-4z" />
      <path className="c" d="M14 17 17 6c.5-2 2.5-2 4-1.2 2 1 4 1 6 0C28.5 4 30.5 4 31 6l3 11z" />
      <path className="a" d="m13.8 13.5-1 4h22.4l-1-4z" /><rect className="c" x="4" y="17" width="40" height="5" rx="2.5" />
      <path className="a" d="M8 45c1-6 6-8 10-8l6 5 6-5c4 0 9 2 10 8z" />
    </>
  ),
  histoire: (
    <>
      <path className="p" d="M8 5h26a4 4 0 0 1 4 4v30a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4z" />
      <path className="ta" d="M14 13h17M14 20h9" /><path className="tc" d="M14 27h13M14 34h7" />
      <path className="a" d="M27 24C29 13 36 7 46 5c0 10-5 17-16 20z" /><path className="tn" d="m24 30 13-15" />
    </>
  ),
  'qui-suis-je': (
    <>
      <path className="p" d="M12 8h24c0 9-9 11-9 16s9 7 9 16H12c0-9 9-11 9-16s-9-7-9-16z" />
      <path className="b" d="M16.5 15h15c-2 3.5-6 5-6.6 8.5h-1.8C22.5 20 18.5 18.5 16.5 15zM14 40c.6-5 5-7 10-7s9.4 2 10 7z" />
      <path className="tb" d="M24 24v9" />
      <rect className="a" x="8" y="4" width="32" height="6" rx="3" /><rect className="a" x="8" y="38" width="32" height="6" rx="3" />
    </>
  ),
  onde: (
    <>
      <path className="c" d="M3 35a21 21 0 0 1 42 0z" />
      <path className="b" d="M24 35 26 14.1a21 21 0 0 1 13 6.1z" /><path className="a" d="m24 35 5.5-20.2a21 21 0 0 1 6 2.8z" />
      <path className="tp" d="M24 35 14 20" /><circle className="n" cx="24" cy="35" r="4.5" />
    </>
  ),
  patate: (
    <>
      <path className="a" d="M25 2c1 5 8 7 8 14H15c0-4 2-5 3-8 2 1 3 2 3.5 4C24 9 25 6 25 2z" />
      <path className="b" d="M10 24c2-8 9-11 16-10s14 6 14 15-6 16-15 16S7 35 10 24z" />
      <circle className="n" cx="20" cy="27" r="1.9" /><circle className="n" cx="30" cy="27" r="1.9" />
      <path className="tn" d="M22 34c2-2 4-2 6 0" /><path className="d" d="M14.5 30.5a2 1.5 0 1 0 .1 0zM35 30.5a2 1.5 0 1 0 .1 0z" />
    </>
  ),
  verset: (
    <>
      <path className="d" d="M3 11h42v31H3z" />
      <path className="p" d="M24 13C19 8 12 7 6 8v29c6-1 13 0 18 4 5-4 12-5 18-4V8c-6-1-13 0-18 5z" />
      <path className="td" d="M11 16c3-.2 5.5.4 8 1.8M11 30c3-.2 5.5.4 8 1.8M29 17.8c2.5-1.4 5-2 8-1.8M29 24.8c2.5-1.4 5-2 8-1.8" />
      <rect className="a" x="10" y="20.5" width="10" height="5.5" rx="2" /><path className="td" d="M24 13v28" />
    </>
  ),
  souvenirs: (
    <>
      <rect className="b" x="14" y="5" width="27" height="33" rx="3" transform="rotate(10 27 21)" />
      <rect className="p" x="6" y="9" width="28" height="34" rx="3" transform="rotate(-6 20 26)" />
      <g transform="rotate(-6 20 26)"><rect className="d" x="9.5" y="12.5" width="21" height="20" rx="1.5" /><circle className="b" cx="25" cy="18.5" r="3" /><path className="c" d="M9.5 32.5v-5l6-7 6 6.5 3.5-3 5.5 5v2a1.5 1.5 0 0 1-1.5 1.5z" /></g>
    </>
  ),
  'je-pense': (
    <>
      <path className="d" d="M14 33a9 9 0 0 1-3-17.5A10 10 0 0 1 28.5 9 8.5 8.5 0 0 1 40 17a8.2 8.2 0 0 1-2 16z" />
      <circle className="d" cx="13" cy="38.5" r="3.5" /><circle className="d" cx="7" cy="44" r="2" />
      <circle className="p" cx="17" cy="23" r="2.6" /><circle className="p" cx="25.5" cy="23" r="2.6" /><circle className="p" cx="34" cy="23" r="2.6" />
    </>
  ),
};

/** L'illustration d'un jeu, d'après son identifiant. */
export const GameIcon: React.FC<{ id: string; size?: number }> = ({ id, size = 40 }) => (
  <svg className="gi" viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">{DESSINS[id] || DESSINS['je-pense']}</svg>
);
