// Notifications sur ce téléphone (serveur maison uniquement).
// Sur iPhone, elles ne marchent que si Bulle est ouverte depuis l'écran d'accueil.
import { call, config } from './api';

export type PushState = 'indisponible' | 'ecran-accueil' | 'refusees' | 'actives' | 'inactives';

const supported = () =>
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const standalone = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true);

const isIos = () => typeof navigator !== 'undefined' && /iPhone|iPad|iPod/.test(navigator.userAgent);

let serverKey: string | null | undefined;
async function key(): Promise<string | null> {
  if (serverKey !== undefined) return serverKey;
  try {
    serverKey = await call<string>('pushKey');
  } catch {
    serverKey = null; // version de test : pas de notifications
  }
  return serverKey;
}

async function currentSubscription(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.getRegistration();
  return reg ? reg.pushManager.getSubscription() : null;
}

export async function pushState(): Promise<PushState> {
  if (!(await key())) return 'indisponible';
  if (isIos() && !standalone()) return 'ecran-accueil';
  if (!supported()) return 'indisponible';
  if (Notification.permission === 'denied') return 'refusees';
  const sub = await currentSubscription().catch(() => null);
  if (!sub) return 'inactives';
  // Le serveur connaît-il toujours ce téléphone ?
  const known = await call<boolean>('pushStatus', { endpoint: sub.endpoint }).catch(() => true);
  return known ? 'actives' : 'inactives';
}

function toBytes(b64url: string): Uint8Array {
  const pad = '='.repeat((4 - (b64url.length % 4)) % 4);
  const raw = atob((b64url + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** À appeler depuis un appui sur un bouton (exigé par Safari). */
export async function enablePush(): Promise<PushState> {
  const k = await key();
  if (!k || !supported()) return 'indisponible';
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return 'refusees';
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(k).buffer as ArrayBuffer });
  await call('pushSubscribe', { name: config.me(), subscription: sub.toJSON() });
  return 'actives';
}

export async function disablePush(): Promise<void> {
  const sub = await currentSubscription();
  if (!sub) return;
  await call('pushUnsubscribe', { endpoint: sub.endpoint }).catch(() => undefined);
  await sub.unsubscribe().catch(() => undefined);
}

export const testPush = () => call('pushTest', { name: config.me() });
