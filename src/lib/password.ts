// Hash de contraseñas de barberos con PBKDF2 (Web Crypto, funciona en Cloudflare).
// Formato guardado: pbkdf2$<iteraciones>$<sal hex>$<hash hex>
const ITER = 100_000; // máximo que admite Cloudflare Workers
const enc = new TextEncoder();
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const unhex = (s: string) => new Uint8Array(s.match(/../g)?.map((x) => parseInt(x, 16)) ?? []);

async function derive(pw: string, salt: Uint8Array, iter: number) {
  const key = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations: iter }, key, 256));
}

export async function hashPassword(pw: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${ITER}$${hex(salt)}$${await derive(pw, salt, ITER)}`;
}

export async function verifyPassword(pw: string, stored: string | null | undefined) {
  const [alg, iter, salt, hash] = (stored ?? "").split("$");
  if (alg !== "pbkdf2" || !hash) return false;
  const got = await derive(pw, unhex(salt), Number(iter));
  // comparación sin cortar al primer carácter distinto
  let diff = got.length ^ hash.length;
  for (let i = 0; i < Math.min(got.length, hash.length); i++) diff |= got.charCodeAt(i) ^ hash.charCodeAt(i);
  return diff === 0;
}
