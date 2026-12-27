import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { BUILD, installer, verifier } from '../services/version';
import { showNotice } from '../stores/undoStore';

const lancer = async (setBusy: (b: boolean) => void) => {
  setBusy(true);
  if (!(await installer())) { setBusy(false); showNotice('La mise à jour n\'a pas pu se télécharger. Réessaie dans un instant.'); }
};

/** Bandeau « Nouvelle version » : vérifié au lancement et à chaque retour dans l'appli. */
export const BandeauVersion: React.FC = () => {
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let last = 0;
    const check = () => {
      if (document.visibilityState !== 'visible' || Date.now() - last < 60000) return;
      last = Date.now();
      verifier().then((e) => { if (e === 'nouvelle') setShow(true); else if (e === 'injoignable') last = 0; });
    };
    check();
    document.addEventListener('visibilitychange', check);
    const id = setInterval(check, 600000);
    return () => { document.removeEventListener('visibilitychange', check); clearInterval(id); };
  }, []);
  if (!show) return null;
  return (
    <button className="maj" disabled={busy} onClick={() => lancer(setBusy)}>
      <RefreshCw size={18} className={busy ? 'tourne' : ''} />
      <span>{busy ? 'Mise à jour en cours…' : 'Nouvelle version de Bulle'}</span>
      {!busy && <b>Mettre à jour</b>}
    </button>
  );
};

/** Réglages : la version du téléphone, et un bouton pour vérifier. */
export const VersionLigne: React.FC = () => {
  const [busy, setBusy] = useState(false);
  const [etat, setEtat] = useState('');
  const quand = BUILD.toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  const go = async () => {
    setBusy(true); setEtat('');
    const e = await verifier();
    if (e === 'nouvelle') { setEtat('Nouvelle version trouvée, elle s\'installe…'); await lancer(setBusy); return; }
    setBusy(false);
    setEtat(e === 'a-jour' ? 'Ce téléphone a la dernière version du serveur.' : 'Le serveur ne répond pas. Vérifie ta connexion (et Tailscale).');
  };
  return (
    <div className="stack-sm">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <span className="muted small">Version du {quand}</span>
        <button className="link-btn" disabled={busy} onClick={go}>{busy ? 'Un instant…' : 'Vérifier'}</button>
      </div>
      {etat && <p className="muted small" role="status" style={{ margin: 0 }}>{etat}</p>}
    </div>
  );
};
