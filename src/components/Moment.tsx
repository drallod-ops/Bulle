import React, { useMemo, useState } from 'react';
import { ChevronLeft, X, Shuffle, Heart } from 'lucide-react';
import { Button } from './UI';
import { Bubble, CielIcon, Rising } from './Bubble';
import { MotComposer } from './Mots';
import { useMemoryStore } from '../stores/memoryStore';
import { useBucketStore } from '../stores/bucketStore';
import { usePrayerStore } from '../stores/prayerStore';
import { useCustomContentStore } from '../stores/customContentStore';
import { useAlbum, albumPhotoUrl, memoryPhotos } from '../services/album';
import { answerToday, canChangeQuestion, changeQuestion, dailyAnswers, questionOfDay } from '../services/daily';
import { isQuestionTheme } from '../services/perso';
import { todayKey } from '../services/time';
import { CIELS, allMots, buildJours, cielOf, duo, envieToRate, fillOf, isGrey, meteoOf, setMeteo, setWants, souvenirOfDay, useBulleData, wants, type Ciel } from '../services/bulle';
import { showNotice } from '../stores/undoStore';
import { useTape } from '../services/tape';
import { CONTEXT } from '../theme';

type StepId = 'meteo' | 'question' | 'envie' | 'souvenir' | 'mot' | 'fin';

/**
 * Le moment du jour : une minute, un écran à la fois, dans l'ordre.
 * Chaque étape se passe, et ce qui est déjà fait n'est pas redemandé.
 */
export const Moment: React.FC<{ only?: 'meteo' | null; onClose: () => void; onOpenMemory: (id: string) => void; onRaconter: (day: string) => void }> = ({ only, onClose, onOpenMemory, onRaconter }) => {
  useBulleData();
  const { me, other } = duo();
  const day = todayKey();
  const memories = useMemoryStore((s) => s.memories);
  const envies = useBucketStore((s) => s.items);
  const prieres = usePrayerStore((s) => s.topics);
  const albumState = useAlbum();
  const album = Array.isArray(albumState) ? albumState : null;
  const custom = useCustomContentStore((s) => s.questions).filter((q) => isQuestionTheme(q.theme)).map((q) => q.question);

  // Fixés à l'ouverture : une étape ne disparaît pas sous les doigts une fois remplie.
  const [envie] = useState(() => envieToRate(envies));
  const [souvenir] = useState(() => souvenirOfDay(memories, album, day));
  const [steps] = useState<StepId[]>(() => {
    if (only) return [only];
    const list: StepId[] = [];
    if (!meteoOf(day, me)) list.push('meteo');
    if (!dailyAnswers(day)[me]) list.push('question');
    if (envie) list.push('envie');
    if (souvenir) list.push('souvenir');
    if (!allMots().some((m) => m.from === me && todayKey(new Date(m.at)) === day)) list.push('mot');
    return [...list, 'fin'];
  });
  const [i, setI] = useState(0);
  const step = steps[i];
  const next = () => (i + 1 < steps.length ? setI(i + 1) : onClose());

  // Météo
  const saved = meteoOf(day, me);
  const theirs = meteoOf(day, other);
  const [ciel, setCiel] = useState<Ciel | null>(saved?.c || null);
  const [why, setWhy] = useState(saved?.t || '');
  // Question
  const [draft, setDraft] = useState('');
  const answers = dailyAnswers(day);
  // Envie
  const [voted, setVoted] = useState<boolean | null>(null);

  // Mot en cours d'écriture, gardé si on revient en arrière.
  const [mot] = useState({ text: '' });

  // Une tape à gauche revient, une tape à droite avance, sans jamais perdre ni envoyer un texte par erreur.
  const prev = () => {
    if (!i) return;
    if (steps[i - 1] === 'envie') setVoted(null); // on peut changer d'avis
    setI(i - 1);
  };
  const avancer = () => {
    if (step === 'fin' || only) return;
    if (step === 'question' && !answers[me] && draft.trim()) { showNotice('Ta réponse n\'est pas envoyée. Touche «\u00a0Répondre\u00a0», ou «\u00a0Passer\u00a0».'); return; }
    if (step === 'mot' && mot.text.trim()) { showNotice('Ton mot n\'est pas envoyé. Touche «\u00a0Glisser ce mot\u00a0», ou «\u00a0Passer\u00a0».'); return; }
    if (step === 'meteo' && ciel && (ciel !== saved?.c || why !== (saved?.t || ''))) setMeteo(ciel, why);
    next();
  };
  const tape = useTape(prev, avancer);

  const jour = useMemo(() => buildJours(day, { memories, envies, prieres, album }).get(day), [day, memories, envies, prieres, album, step]); // eslint-disable-line react-hooks/exhaustive-deps
  const full = fillOf(jour) === 1;
  const primary = { background: CONTEXT.adeux, color: 'var(--on-tone)' };

  return (
    <div className="moment" role="dialog" aria-modal="true" aria-label="Le moment du jour" style={{ ['--tint' as string]: step === 'meteo' && ciel ? cielOf(ciel)!.color : step === 'souvenir' ? CONTEXT.instants : step === 'envie' ? CONTEXT.envies : CONTEXT.adeux }}>
      <div className="story-top">
        {i > 0 && <button className="icon-btn" onClick={prev} aria-label="Revenir"><ChevronLeft size={24} /></button>}
        {steps.length > 1 && <div className="story-bars" aria-label={`Étape ${i + 1} sur ${steps.length}`}>{steps.map((s, k) => <i key={s} className={k <= i ? 'on' : ''} />)}</div>}
        <button className="icon-btn" onClick={onClose} aria-label="Fermer"><X size={24} /></button>
      </div>

      <div className="moment-body" key={step} {...tape}>
        {step === 'meteo' && (
          <>
            <h2>Quel temps fait-il dans ton cœur ?</h2>
            <div className="ciels" role="group" aria-label="Ta météo">
              {CIELS.map((c) => (
                <button key={c.id} className={ciel === c.id ? 'on' : ''} aria-pressed={ciel === c.id} style={{ ['--c' as string]: c.color }} onClick={() => setCiel(c.id)}>
                  <span><CielIcon ciel={c.id} size={28} /></span>{c.label}
                </button>
              ))}
            </div>
            {ciel && <input className="field reveal-in" maxLength={140} placeholder="Quelques mots pour l'expliquer, si tu veux" value={why} onChange={(e) => setWhy(e.target.value)} aria-label="Quelques mots sur ta météo" />}
            {theirs && <p className="muted center">Chez {other} : {cielOf(theirs.c)?.label.toLowerCase()}{theirs.t ? `, « ${theirs.t} »` : ''}</p>}
          </>
        )}

        {step === 'question' && (
          <>
            <p className="moment-kicker">La question du jour</p>
            <h2>{questionOfDay(day, custom)}</h2>
            {answers[me] ? (
              <div className="stack-sm">
                <div className="answer"><span className="answer-who">Toi</span>{answers[me]}</div>
                {answers[other] ? <div className="answer"><span className="answer-who">{other}</span>{answers[other]}</div> : <p className="muted center">{other} découvrira ta réponse en donnant la sienne.</p>}
              </div>
            ) : (
              <>
                {answers[other] && <p className="moment-hint">{other} a répondu. Réponds pour découvrir sa réponse.</p>}
                <textarea className="field" rows={4} placeholder="Ta réponse…" value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Ta réponse" />
                {canChangeQuestion(day) && (
                  <button className="link-btn quiet" onClick={() => changeQuestion(custom)}><Shuffle size={14} style={{ verticalAlign: -2, marginRight: 6 }} />Autre question</button>
                )}
              </>
            )}
          </>
        )}

        {step === 'envie' && envie && (
          <>
            <p className="moment-kicker">{envie.author && envie.author !== me ? `Une envie de ${envie.author}` : 'Dans votre liste'}</p>
            <h2>{envie.title}</h2>
            {voted === null ? (
              <p className="muted center">Et toi, ça te dit ?</p>
            ) : (
              <p className={`moment-hint reveal-in${voted && wants(envie, other) ? ' match' : ''}`}>
                {voted && wants(envie, other) ? <><Heart size={18} fill="currentColor" /> Vous en avez envie tous les deux !</> : voted ? `C'est noté. On verra si ${other} aussi !` : "C'est noté."}
              </p>
            )}
          </>
        )}

        {step === 'souvenir' && souvenir && (
          <>
            <p className="moment-kicker">{souvenir.label}</p>
            {souvenir.m ? (
              <>
                {memoryPhotos(souvenir.m)[0] && <img className="moment-photo" src={memoryPhotos(souvenir.m)[0]} alt="" />}
                {souvenir.m.title && <h2>{souvenir.m.title}</h2>}
                <p className="moment-text">{souvenir.m.text.length > 260 ? `${souvenir.m.text.slice(0, 260).trimEnd()}…` : souvenir.m.text}</p>
                <button className="link-btn" onClick={() => onOpenMemory(souvenir.m!.id)}>Ouvrir ce souvenir</button>
              </>
            ) : souvenir.photos && (
              <>
                <img className="moment-photo" src={albumPhotoUrl(souvenir.photos[0].id)} alt="" />
                <button className="link-btn" onClick={() => onRaconter(souvenir.photoDay!)}>Raconter cette journée</button>
              </>
            )}
          </>
        )}

        {step === 'mot' && (
          <>
            <h2>{isGrey(theirs) ? `Le ciel de ${other} est gris. Un mot doux ?` : `Un petit mot pour ${other} ?`}</h2>
            <MotComposer onSent={next} sendLabel="Glisser ce mot" brouillon={mot} />
          </>
        )}

        {step === 'fin' && (
          <>
            {full && <Rising />}
            <Bubble jour={jour} label="La bulle du jour" size={220} />
            <h2>{full ? 'Votre bulle est complète' : 'Ta part est faite'}</h2>
            <p className="muted center">{full ? 'Elle rejoint vos jours, à relire quand vous voulez.' : `Elle se remplira quand ${other} passera à son tour.`}</p>
          </>
        )}
      </div>

      <div className="moment-foot">
        {step === 'meteo' && <Button full size="lg" disabled={!ciel} style={ciel ? primary : undefined} onClick={() => { setMeteo(ciel!, why); next(); }}>{only ? 'Enregistrer' : 'Continuer'}</Button>}
        {step === 'question' && (answers[me]
          ? <Button full size="lg" style={primary} onClick={next}>Continuer</Button>
          : <Button full size="lg" disabled={!draft.trim()} style={draft.trim() ? primary : undefined} onClick={() => answerToday(draft, custom)}>Répondre</Button>)}
        {step === 'envie' && envie && (voted === null ? (
          <div className="row">
            <Button full size="lg" variant="secondary" onClick={() => { setWants(envie, false); setVoted(false); }}>Pas trop</Button>
            <Button full size="lg" style={{ background: CONTEXT.envies, color: 'var(--on-tone)' }} onClick={() => { setWants(envie, true); setVoted(true); }}>Oh oui</Button>
          </div>
        ) : <Button full size="lg" style={primary} onClick={next}>Continuer</Button>)}
        {step === 'souvenir' && <Button full size="lg" style={primary} onClick={next}>Continuer</Button>}
        {step === 'fin' && <Button full size="lg" style={primary} onClick={onClose}>À demain</Button>}
        {(step === 'mot' || (step === 'question' && !answers[me]) || (step === 'meteo' && !only) || (step === 'envie' && voted === null)) && <button className="link-btn quiet" onClick={next}>Passer</button>}
      </div>
    </div>
  );
};
