// Notifications sur les téléphones (Web Push), sans aucune dépendance.
//
// - Les clés du serveur (VAPID) sont créées toutes seules au premier
//   lancement, dans data/vapid.json. Ne pas supprimer ce fichier : sinon
//   il faudrait réactiver les notifications sur chaque téléphone.
// - Les téléphones abonnés sont rangés dans data/push.json.
// - Chiffrement du message : RFC 8291 (aes128gcm) ; signature : RFC 8292 (ES256).

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const b64url = (buf) => Buffer.from(buf).toString('base64url');
const fromB64url = (s) => Buffer.from(String(s), 'base64url');

export function createPush({ dataDir, contact = 'mailto:bulle@example.com', fetchImpl = fetch, log = console }) {
  const VAPID_FILE = path.join(dataDir, 'vapid.json');
  const STORE_FILE = path.join(dataDir, 'push.json');

  // ─── Clés du serveur ──────────────────────────────────────────
  let vapid;
  try {
    vapid = JSON.parse(fs.readFileSync(VAPID_FILE, 'utf8'));
  } catch {
    const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const jwk = privateKey.export({ format: 'jwk' });
    vapid = { jwk };
    fs.writeFileSync(VAPID_FILE, JSON.stringify(vapid), { mode: 0o600 });
  }
  const privateKey = crypto.createPrivateKey({ key: vapid.jwk, format: 'jwk' });
  const publicKeyRaw = Buffer.concat([Buffer.from([4]), fromB64url(vapid.jwk.x), fromB64url(vapid.jwk.y)]);
  const publicKey = b64url(publicKeyRaw);

  // ─── Abonnements et mémoire des envois ────────────────────────
  let store = { subs: [], state: {} };
  try {
    store = { subs: [], state: {}, ...JSON.parse(fs.readFileSync(STORE_FILE, 'utf8')) };
  } catch {
    /* premier lancement */
  }
  const save = () => {
    const tmp = STORE_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(store, null, 1));
    fs.renameSync(tmp, STORE_FILE);
  };

  function subscribe(name, sub) {
    if (!name || !sub || !sub.endpoint || !sub.keys || !sub.keys.p256dh || !sub.keys.auth) throw new Error('Abonnement invalide.');
    if (!/^https:\/\//.test(sub.endpoint)) throw new Error('Adresse de notification invalide.');
    store.subs = store.subs.filter((s) => s.endpoint !== sub.endpoint);
    store.subs.push({ name, endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth }, created_at: new Date().toISOString() });
    save();
    return true;
  }

  function unsubscribe(endpoint) {
    store.subs = store.subs.filter((s) => s.endpoint !== endpoint);
    save();
    return true;
  }

  const isSubscribed = (endpoint) => store.subs.some((s) => s.endpoint === endpoint);

  // ─── Signature (VAPID) ────────────────────────────────────────
  function vapidHeader(endpoint) {
    const aud = new URL(endpoint).origin;
    const header = b64url(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
    const claims = b64url(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: contact }));
    const signature = crypto.sign('sha256', Buffer.from(`${header}.${claims}`), { key: privateKey, dsaEncoding: 'ieee-p1363' });
    return `vapid t=${header}.${claims}.${b64url(signature)}, k=${publicKey}`;
  }

  // ─── Chiffrement du message (aes128gcm) ───────────────────────
  function encrypt(sub, payload) {
    const uaPublic = fromB64url(sub.keys.p256dh);
    const authSecret = fromB64url(sub.keys.auth);
    const ecdh = crypto.createECDH('prime256v1');
    ecdh.generateKeys();
    const asPublic = ecdh.getPublicKey();
    const shared = ecdh.computeSecret(uaPublic);
    const hmac = (key, data) => crypto.createHmac('sha256', key).update(data).digest();

    const prkKey = hmac(authSecret, shared);
    const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0'), uaPublic, asPublic]);
    const ikm = hmac(prkKey, Buffer.concat([keyInfo, Buffer.from([1])])).subarray(0, 32);
    const salt = crypto.randomBytes(16);
    const prk = hmac(salt, ikm);
    const cek = hmac(prk, Buffer.from('Content-Encoding: aes128gcm\0\x01')).subarray(0, 16);
    const nonce = hmac(prk, Buffer.from('Content-Encoding: nonce\0\x01')).subarray(0, 12);

    const cipher = crypto.createCipheriv('aes-128-gcm', cek, nonce);
    const body = Buffer.concat([cipher.update(Buffer.concat([Buffer.from(payload), Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
    const rs = Buffer.alloc(4);
    rs.writeUInt32BE(4096);
    return Buffer.concat([salt, rs, Buffer.from([asPublic.length]), asPublic, body]);
  }

  async function sendTo(sub, message) {
    const res = await fetchImpl(sub.endpoint, {
      method: 'POST',
      headers: {
        Authorization: vapidHeader(sub.endpoint),
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: '86400',
        Urgency: 'normal',
      },
      body: encrypt(sub, JSON.stringify(message)),
    });
    if (res.status === 404 || res.status === 410) {
      unsubscribe(sub.endpoint); // téléphone désabonné ou réinstallé
      return false;
    }
    if (!res.ok) throw new Error(`Service de notification : ${res.status} ${await res.text().catch(() => '')}`.trim());
    return true;
  }

  /** Envoie à tous les téléphones d'une personne. message = { title, body, go } */
  async function notify(name, message) {
    const targets = store.subs.filter((s) => s.name === name);
    let sent = 0;
    for (const sub of targets) {
      try {
        if (await sendTo(sub, message)) sent++;
      } catch (e) {
        log.error('[push]', name, e.message);
      }
    }
    return sent;
  }

  return { publicKey, subscribe, unsubscribe, isSubscribed, notify, state: store.state, saveState: save, encrypt, vapidHeader };
}
