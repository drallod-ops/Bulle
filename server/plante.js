// Pétunia, palmier d'Arec (Dypsis lutescens) : quand faire quoi.
// Un seul calcul, partagé par l'appli (affichage) et le serveur (notifications).
//
// Rangement dans `settings` :
//   plante:debut          = { d }          premier jour dans Bulle
//   plante:<tâche>        = { d, by, s? }  dernière fois ; s : date imposée (« encore humide », « déjà sèche », « plus tard »)
//   plante:f              = { f }          rythme appris : au-dessus de 1, elle sèche moins vite que prévu
//   plantelog:<id>        = { k, d, by }   journal
//   plantephoto:<id>      = { d, url, file_id, by }

const ms = (day) => Date.parse(`${day}T12:00:00Z`);
export const plusJours = (day, n) => new Date(ms(day) + n * 86400000).toISOString().slice(0, 10);
export const joursEntre = (a, b) => Math.round((ms(b) - ms(a)) / 86400000);

// Jours entre deux arrosages au milieu de chaque mois (pot de 22 à 24 cm, lumière moyenne).
const RYTHME = [12, 11, 9, 8, 7, 6, 5, 6, 7, 9, 11, 12];

/** Rythme d'arrosage un jour donné : il glisse doucement d'un mois à l'autre. */
export function rythme(day, f = 1) {
  const [y, m, j] = day.split('-').map(Number);
  const nb = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const t = (j - 0.5) / nb - 0.5; // -0,5 en début de mois, 0 au milieu, 0,5 à la fin
  const a = RYTHME[m - 1];
  const b = RYTHME[(m - 1 + (t < 0 ? 11 : 1)) % 12];
  return (a + (b - a) * Math.abs(t)) * f;
}

/** Prochaine date dans la bonne saison (mois de `de` à `a`), sinon le 1er jour de la prochaine. */
function enSaison(day, de, a) {
  const [y, m] = day.split('-').map(Number);
  if (m >= de && m <= a) return day;
  return `${m > a ? y + 1 : y}-${String(de).padStart(2, '0')}-01`;
}

function prochainArrosage(d, f) {
  let besoin = 0;
  for (let n = 1; n < 60; n++) {
    besoin += 1 / rythme(plusJours(d, n), f);
    if (besoin >= 0.999) return plusJours(d, n);
  }
  return plusJours(d, 60);
}

/** Toutes les échéances, de la plus proche à la plus lointaine. `lire(id)` donne la valeur rangée. */
export function echeances(lire) {
  const debut = lire('plante:debut')?.d;
  if (!debut) return [];
  const f = lire('plante:f')?.f || 1;
  const v = (k) => lire(`plante:${k}`) || {};
  const rempot = v('rempotage').d;
  const calcul = {
    eau: () => prochainArrosage(v('eau').d || debut, f),
    soin: () => plusJours(v('soin').d || debut, 30),
    engrais: () => {
      const base = plusJours(v('engrais').d || debut, 30);
      const terreau = rempot ? plusJours(rempot, 60) : ''; // un terreau neuf nourrit déjà
      return enSaison(base > terreau ? base : terreau, 4, 9);
    },
    rempotage: () => enSaison(rempot ? plusJours(rempot, 700) : plusJours(debut, 480), 4, 6),
    photo: () => (v('photo').d ? plusJours(v('photo').d, 182) : debut),
  };
  return Object.keys(calcul).map((k) => ({ k, le: v(k).s || calcul[k]() })).sort((a, b) => a.le.localeCompare(b.le));
}

/** Après « encore humide » : on repasse dans quelques jours. */
export const report = (day, f = 1) => plusJours(day, Math.max(2, Math.round(rythme(day, f) / 4)));

const PHRASES = {
  eau: "Pétunia a peut-être soif. Un doigt dans la terre : si c'est sec, on arrose.",
  soin: "Un coup d'éponge sur les palmes de Pétunia, et un quart de tour ?",
  engrais: "C'est la belle saison : un peu d'engrais pour Pétunia ?",
  rempotage: "Pétunia est peut-être à l'étroit. C'est la bonne période pour la rempoter.",
  photo: "Pétunia prend la pose : une photo pour voir comme elle grandit ?",
};
/** Le rappel du jour, une seule notification au plus. `envoyes` : clés déjà parties. */
export function rappel(lire, today, envoyes) {
  const dus = [];
  for (const { k, le } of echeances(lire)) {
    if (le > today) continue;
    // Une fois à la date prévue ; pour l'eau, une seconde fois deux jours après. Puis on n'insiste pas.
    const cle = k === 'eau' && envoyes.includes(`eau:${le}`) ? `eau:${le}:2` : `${k}:${le}`;
    if (envoyes.includes(cle) || (cle.endsWith(':2') && joursEntre(le, today) < 2)) continue;
    dus.push({ k, cle });
  }
  if (!dus.length) return null;
  dus.sort((a, b) => (a.k === 'eau' ? -1 : b.k === 'eau' ? 1 : 0));
  return { cles: dus.map((d) => d.cle), texte: PHRASES[dus[0].k] + (dus.length > 1 ? ' Et ce n\'est pas tout, viens voir.' : '') };
}
