import { useEffect } from 'react';

type Verrou = { release: () => Promise<void> };
/** L'écran du téléphone ne s'éteint pas pendant qu'on joue. */
export function useEcranAllume(actif = true) {
  useEffect(() => {
    if (!actif) return;
    let verrou: Verrou | null = null;
    let fini = false;
    const demander = () => {
      if (document.visibilityState !== 'visible') return;
      (navigator as unknown as { wakeLock?: { request: (t: string) => Promise<Verrou> } }).wakeLock?.request('screen')
        .then((v) => { if (fini) v.release().catch(() => undefined); else verrou = v; }).catch(() => undefined);
    };
    demander();
    document.addEventListener('visibilitychange', demander); // le téléphone le relâche quand on quitte l'appli
    return () => { fini = true; document.removeEventListener('visibilitychange', demander); verrou?.release().catch(() => undefined); };
  }, [actif]);
}
