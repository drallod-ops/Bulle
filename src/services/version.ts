// L'appli s'ouvre depuis la copie du téléphone. On compare donc, au lancement et à chaque
// retour dans l'appli, le programme affiché avec celui du serveur.
declare const __BUILD__: string;
export const BUILD = new Date(__BUILD__);

const programme = (html: string) => html.match(/src="(\.\/assets\/[^"]+\.js)"/)?.[1] || '';
const actuel = () => document.querySelector('script[type="module"][src*="assets/"]')?.getAttribute('src') || '';

export type EtatVersion = 'a-jour' | 'nouvelle' | 'injoignable';
export async function verifier(): Promise<EtatVersion> {
  const ici = actuel();
  if (!ici) return 'a-jour'; // en développement
  try {
    const res = await fetch(`./?maj=${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(10000) });
    const la = res.ok ? programme(await res.text()) : '';
    return !la ? 'injoignable' : la === ici ? 'a-jour' : 'nouvelle';
  } catch { return 'injoignable'; }
}

/** Télécharge la nouvelle version dans la copie du téléphone, puis relance l'appli. */
export async function installer(): Promise<boolean> {
  const sw = navigator.serviceWorker?.controller;
  if (sw) {
    const ok = await new Promise<boolean>((resolve) => {
      const canal = new MessageChannel();
      canal.port1.onmessage = (e) => resolve(e.data === true);
      setTimeout(() => resolve(false), 20000);
      sw.postMessage({ type: 'bulle-maj' }, [canal.port2]);
    });
    if (!ok) return false;
  }
  location.reload();
  return true;
}
