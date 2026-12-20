// Petit bandeau quand le serveur est injoignable : l'app marche sur sa copie
// locale, et tout ce qui est fait part à la prochaine connexion.
import React, { useEffect, useState } from 'react';
import { CloudOff } from 'lucide-react';
import { onReachable, onSyncChange } from '../services/api';

export const OfflineBanner: React.FC = () => {
  const [ok, setOk] = useState(true);
  const [pending, setPending] = useState(0);
  useEffect(() => onReachable(setOk), []);
  useEffect(() => onSyncChange((s) => setPending(s.pending)), []);
  if (ok) return null;
  return (
    <div role="status" style={{
      display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'center',
      padding: '6px 14px', fontSize: 13, lineHeight: 1.3, textAlign: 'center',
      background: 'var(--paper2)', color: 'var(--muted)', borderBottom: '1px solid var(--border)',
    }}>
      <CloudOff size={14} style={{ flexShrink: 0 }} />
      <span>Hors connexion. {pending ? `${pending} changement${pending > 1 ? 's' : ''} en attente, synchronisé${pending > 1 ? 's' : ''}` : 'La synchronisation se fera'} à la prochaine connexion.</span>
    </div>
  );
};
