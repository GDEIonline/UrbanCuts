import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

// Acceso al panel con una contraseña del negocio (secret ADMIN_PASSWORD en Cloudflare).
// La sesión es una cookie firmada con HMAC: no se puede falsificar sin conocer las claves.
// Cambiar ADMIN_PASSWORD cierra todas las sesiones abiertas.

const COOKIE = "uc_admin";
const DAYS = 30;
const enc = new TextEncoder();

function password(): string | null {
  const p = process.env.ADMIN_PASSWORD;
  if (p) return p;
  // Sin base conectada (modo demo, sólo en desarrollo) la contraseña es "demo".
  return process.env.SUPABASE_URL ? null : "demo";
}

async function key(pw: string) {
  const raw = await crypto.subtle.digest("SHA-256", enc.encode(`${pw}|${process.env.SUPABASE_SECRET_KEY ?? "demo"}`));
  return crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
}

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

async function sign(pw: string, data: string) {
  return hex(await crypto.subtle.sign("HMAC", await key(pw), enc.encode(data)));
}

/** Comparación en tiempo constante (compara las firmas, no los textos). */
async function same(pw: string, a: string, b: string) {
  const [x, y] = await Promise.all([sign(pw, "cmp:" + a), sign(pw, "cmp:" + b)]);
  return x === y;
}

export const panelEnabled = () => password() !== null;

export async function isAdmin() {
  const pw = password();
  if (!pw) return false;
  const v = (await cookies()).get(COOKIE)?.value;
  if (!v) return false;
  const [exp, sig] = v.split(".");
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  return same(pw, sig, await sign(pw, `admin.${exp}`));
}

/** Llamar al principio de cada página y acción del panel. */
export async function requireAdmin() {
  if (!(await isAdmin())) redirect("/panel/login");
}

export async function login(attempt: string) {
  const pw = password();
  if (!pw || !(await same(pw, attempt, pw))) {
    await new Promise((r) => setTimeout(r, 800)); // frena intentos repetidos
    return false;
  }
  const exp = String(Date.now() + DAYS * 864e5);
  (await cookies()).set(COOKIE, `${exp}.${await sign(pw, `admin.${exp}`)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: DAYS * 86400,
  });
  return true;
}

export async function logout() {
  (await cookies()).delete(COOKIE);
}
