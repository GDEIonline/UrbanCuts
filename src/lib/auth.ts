import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getRepo } from "./repo";
import { verifyPassword } from "./password";

// Dos tipos de acceso al panel:
//  - Dueño/encargado: contraseña del secret ADMIN_PASSWORD (en Cloudflare). Ve y edita todo.
//  - Barbero: contraseña propia que el dueño le asigna en Ajustes. Ve su agenda y edita sus horarios.
// La sesión es una cookie firmada con HMAC. Cambiar ADMIN_PASSWORD cierra todas las sesiones;
// cambiar o quitar la contraseña de un barbero cierra sólo las de ese barbero.

export type Session = { role: "admin" } | { role: "barber"; barberId: string; name: string };

const COOKIE = "uc_admin";
const DAYS = 30;
const enc = new TextEncoder();

function adminPassword(): string | null {
  const p = process.env.ADMIN_PASSWORD;
  if (p) return p;
  // Sin base conectada (modo demo, sólo en desarrollo) la contraseña es "demo".
  return process.env.SUPABASE_URL ? null : "demo";
}

async function hmac(data: string) {
  const root = adminPassword() ?? "";
  const raw = await crypto.subtle.digest("SHA-256", enc.encode(`${root}|${process.env.SUPABASE_SECRET_KEY ?? "demo"}`));
  const key = await crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(data)))].map((x) => x.toString(16).padStart(2, "0")).join("");
}

/** Compara dos textos en tiempo constante (compara sus firmas). */
async function same(a: string, b: string) {
  const [x, y] = await Promise.all([hmac("cmp:" + a), hmac("cmp:" + b)]);
  return x === y;
}

// Para barberos, la firma incluye un pedacito de su hash: si cambia la contraseña, la sesión deja de valer.
const payload = (who: string, exp: string, fp = "") => `${who}.${exp}.${fp}`;
const fingerprint = (hash: string | null) => (hash ?? "").slice(-16);

export const panelEnabled = () => adminPassword() !== null;

export async function getSession(): Promise<Session | null> {
  if (!adminPassword()) return null;
  const v = (await cookies()).get(COOKIE)?.value;
  const [who, exp, sig] = (v ?? "").split("|");
  if (!who || !exp || !sig || Number(exp) < Date.now()) return null;
  if (who === "admin") return (await same(sig, await hmac(payload(who, exp)))) ? { role: "admin" } : null;
  if (who.startsWith("b:")) {
    const b = await getRepo().getBarberPrivate(who.slice(2));
    if (!b || !b.active || !b.access_hash) return null;
    return (await same(sig, await hmac(payload(who, exp, fingerprint(b.access_hash))))) ? { role: "barber", barberId: b.id, name: b.name } : null;
  }
  return null;
}

/** Cualquier persona con acceso al panel (dueño o barbero). */
export async function requireStaff(): Promise<Session> {
  const s = await getSession();
  if (!s) redirect("/panel/login");
  return s;
}

/** Sólo el dueño/encargado. A un barbero lo manda a su agenda. */
export async function requireAdmin() {
  const s = await requireStaff();
  if (s.role !== "admin") redirect("/panel");
}

async function setSession(who: string, fp = "") {
  const exp = String(Date.now() + DAYS * 864e5);
  (await cookies()).set(COOKIE, `${who}|${exp}|${await hmac(payload(who, exp, fp))}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: DAYS * 86400,
  });
}

/** who = "admin" o el id de un barbero. */
export async function login(who: string, attempt: string) {
  const pw = adminPassword();
  let ok = false;
  if (pw && who === "admin") {
    ok = await same(attempt, pw);
    if (ok) await setSession("admin");
  } else if (pw) {
    const b = await getRepo().getBarberPrivate(who);
    ok = !!b && b.active && (await verifyPassword(attempt, b.access_hash));
    if (ok) await setSession(`b:${b!.id}`, fingerprint(b!.access_hash));
  }
  if (!ok) await new Promise((r) => setTimeout(r, 800)); // frena intentos repetidos
  return ok;
}

export async function logout() {
  (await cookies()).delete(COOKIE);
}
