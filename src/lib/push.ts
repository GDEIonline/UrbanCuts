import "server-only";
import { buildPushPayload } from "@block65/webcrypto-web-push";
import { getRepo } from "./repo";

// Notificaciones push a la app instalada (Web Push estándar: Chrome/Android, Edge, Safari/iPhone 16.4+).
// No usa servicios pagos: cada navegador trae su propio servicio de avisos (Google, Apple, Mozilla).
// Cifrado aes128gcm (RFC 8291) y firma VAPID (RFC 8292): el formato actual, que exige Apple.
// La clave para firmar los avisos (VAPID) se genera sola la primera vez y queda guardada en la base.

const SECRET_KEY = "vapid_private_jwk";
const CONTACT = "mailto:avisos@urbancuts.com.ar";

let cached: { jwk: JsonWebKey; publicKey: string } | null = null;

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));

/** Clave pública en el formato que pide el navegador (punto P-256 sin comprimir: 0x04 + x + y). */
const publicFromJwk = (jwk: JsonWebKey) => b64url(new Uint8Array([4, ...fromB64url(jwk.x!), ...fromB64url(jwk.y!)]));

async function vapid() {
  if (cached) return cached;
  const repo = getRepo();
  let raw = await repo.getSecret(SECRET_KEY);
  if (!raw) {
    const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    const jwk = (await crypto.subtle.exportKey("jwk", (pair as CryptoKeyPair).privateKey)) as JsonWebKey;
    raw = await repo.ensureSecret(SECRET_KEY, JSON.stringify({ kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, d: jwk.d }));
  }
  const jwk = JSON.parse(raw) as JsonWebKey;
  cached = { jwk, publicKey: publicFromJwk(jwk) };
  return cached;
}

export async function pushPublicKey() {
  return (await vapid()).publicKey;
}

export type PushMessage = { title: string; body: string; url?: string; tag?: string };

/** Envía un aviso al dueño y/o a ciertos barberos. Devuelve cuántos celulares lo recibieron. */
export async function sendPush(target: { admin: boolean; barberIds: string[] }, msg: PushMessage) {
  const repo = getRepo();
  const subs = await repo.listPushSubscriptions(target);
  if (!subs.length) return 0;
  const { jwk, publicKey } = await vapid();
  let ok = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        const req = await buildPushPayload(
          { data: msg, options: { ttl: 12 * 3600, urgency: "high", ...(msg.tag ? { topic: msg.tag.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32) } : {}) } },
          { endpoint: s.endpoint, expirationTime: null, keys: { p256dh: s.p256dh, auth: s.auth } },
          { subject: CONTACT, publicKey, privateKey: jwk.d! },
        );
        const res = await fetch(s.endpoint, { method: "POST", headers: req.headers, body: req.body });
        if (res.status === 404 || res.status === 410) await repo.deletePushSubscription({ id: s.id }); // el celular la dio de baja
        else if (res.ok) ok++;
        else console.error("[push]", res.status, (await res.text()).slice(0, 200));
      } catch (e) {
        console.error("[push]", e);
      }
    })
  );
  return ok;
}
