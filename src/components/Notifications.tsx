import React, { useEffect, useState } from 'react';
import { Bell } from 'lucide-react';
import { Button } from './UI';
import { pushState, enablePush, disablePush, testPush, type PushState } from '../services/push';

const HINTS: Record<PushState, string> = {
  indisponible: '',
  'ecran-accueil': "Sur iPhone, ouvre d'abord Bulle depuis l'écran d'accueil (Safari → Partager → Sur l'écran d'accueil), puis reviens ici.",
  refusees: "Les notifications sont bloquées pour Bulle. Réglages de l'iPhone → Notifications → Bulle → Autoriser.",
  actives: 'Activées sur ce téléphone. Tu reçois seulement ce qui te concerne : photos à raconter, dates clés, question du jour, nouvelle version.',
  inactives: 'Pour être prévenu quand il y a une journée à raconter, une date clé demain, ou une réponse qui t’attend.',
};

/** Réglage des notifications de ce téléphone (dans « Vous deux »). */
export const NotificationsSection: React.FC = () => {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    pushState().then(setState).catch(() => setState('indisponible'));
  }, []);
  if (!state || state === 'indisponible') return null;

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
    } catch (e: any) {
      setMsg(e?.message || 'Ça n’a pas marché.');
    }
    setState(await pushState().catch(() => state));
    setBusy(false);
  };

  return (
    <div className="stack-sm">
      <label className="muted small">Notifications</label>
      <p className="muted small">{HINTS[state]}</p>
      {state === 'inactives' && (
        <Button full variant="secondary" disabled={busy} onClick={() => run(enablePush)}>
          <Bell size={15} style={{ verticalAlign: -2, marginRight: 6 }} />Activer sur ce téléphone
        </Button>
      )}
      {state === 'actives' && (
        <div className="row">
          <button className="link-btn quiet grow" disabled={busy} onClick={() => run(async () => { await testPush(); setMsg('Notification d’essai envoyée.'); })}>Envoyer un essai</button>
          <button className="link-btn quiet grow" disabled={busy} onClick={() => run(disablePush)}>Désactiver</button>
        </div>
      )}
      {msg && <p className="muted small">{msg}</p>}
    </div>
  );
};

const NUDGE_KEY = 'bulle_notif_nudge_vu';

/** Petite invitation sur le Sofa, tant que les notifications ne sont pas réglées. */
export const NotificationsNudge: React.FC = () => {
  const [state, setState] = useState<PushState | null>(null);
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(NUDGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  useEffect(() => {
    if (!hidden) pushState().then(setState).catch(() => undefined);
  }, [hidden]);
  if (hidden || (state !== 'inactives' && state !== 'ecran-accueil')) return null;
  const hide = () => {
    setHidden(true);
    try {
      localStorage.setItem(NUDGE_KEY, '1');
    } catch {
      /* ignore */
    }
  };
  return (
    <div className="today-card" style={{ cursor: 'default', ['--tone' as string]: 'var(--accent)', alignItems: 'flex-start' }}>
      <span className="today-icon"><Bell size={18} /></span>
      <span className="today-body">
        <span className="today-label">Notifications</span>
        <span className="today-text" style={{ fontSize: 15 }}>{HINTS[state]}</span>
        <span className="row" style={{ marginTop: 6 }}>
          {state === 'inactives' && <Button size="sm" onClick={async () => { const s = await enablePush().catch(() => 'inactives' as PushState); setState(s); if (s === 'actives') hide(); }}>Activer</Button>}
          <button className="link-btn quiet" onClick={hide}>Plus tard</button>
        </span>
      </span>
    </div>
  );
};
