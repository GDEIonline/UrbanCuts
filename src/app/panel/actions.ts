"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { pushPublicKey, sendPush } from "@/lib/push";
import { login, logout, requireAdmin, requireStaff, type Session } from "@/lib/auth";
import { getRepo, SlotTakenError } from "@/lib/repo";
import { hashPassword } from "@/lib/password";
import { normPhone } from "@/lib/phone";
import { notifyBarber } from "@/lib/notify-barber";
import { alertStaff, type Actor } from "@/lib/alerts";
import { fmtDate, isDate, isTime, local, toInstant, todayLocal } from "@/lib/time";
import type { AppointmentStatus, WeeklyHours } from "@/lib/types";

// Todas las acciones del panel verifican la sesión y el permiso primero: se pueden invocar
// con un POST directo, así que la protección tiene que estar acá y no sólo en la pantalla.
// Un barbero sólo puede tocar sus propios turnos, horarios y días libres.

const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
const int = (f: FormData, k: string) => Math.max(0, Math.round(Number(f.get(k)) || 0));
const digits = (s: string) => normPhone(s);
const refresh = () => revalidatePath("/", "layout");
const canTouch = (s: Session, barberId: string) => s.role === "admin" || s.barberId === barberId;
const actorOf = (s: Session): Actor => (s.role === "admin" ? { kind: "admin" } : { kind: "barber", barberId: s.barberId });

export async function loginAction(f: FormData) {
  if (await login(str(f, "who", 60), str(f, "password"))) redirect("/panel");
  redirect(`/panel/login?e=1&who=${encodeURIComponent(str(f, "who", 60))}`);
}

export async function logoutAction() {
  // Si este celular tenía avisos activados, se apagan: el que sale ya no debería recibirlos.
  const jar = await cookies();
  const pushId = jar.get(PUSH_COOKIE)?.value;
  if (pushId) { await getRepo().deletePushSubscription({ id: pushId }).catch(() => {}); jar.delete(PUSH_COOKIE); }
  await logout();
  redirect("/panel/login");
}

// ---------- Avisos en el celular ----------
const PUSH_COOKIE = "uc_push";

export async function pushKeyAction() {
  await requireStaff();
  return pushPublicKey();
}

type BrowserSubscription = { endpoint?: string; keys?: { p256dh?: string; auth?: string } };

export async function subscribePushAction(sub: BrowserSubscription, device: string) {
  const s = await requireStaff();
  const endpoint = String(sub?.endpoint ?? ""), p256dh = String(sub?.keys?.p256dh ?? ""), auth = String(sub?.keys?.auth ?? "");
  if (!/^https:\/\//.test(endpoint) || !p256dh || !auth) return { ok: false as const };
  const id = await getRepo().savePushSubscription({
    endpoint, p256dh, auth,
    role: s.role, barber_id: s.role === "barber" ? s.barberId : null,
    device: device.slice(0, 120) || null,
  });
  (await cookies()).set(PUSH_COOKIE, id, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 365 * 86400 });
  return { ok: true as const };
}

export async function unsubscribePushAction(endpoint: string) {
  await requireStaff();
  if (endpoint) await getRepo().deletePushSubscription({ endpoint });
  (await cookies()).delete(PUSH_COOKIE);
}

/** Manda un aviso de prueba sólo a este celular. */
export async function testPushAction() {
  const s = await requireStaff();
  const id = (await cookies()).get(PUSH_COOKIE)?.value;
  const repo = getRepo();
  const mine = id ? (await repo.listPushSubscriptions(s.role === "admin" ? { admin: true, barberIds: [] } : { admin: false, barberIds: [s.barberId] })).find((x) => x.id === id) : null;
  if (!mine) return 0;
  // Se envía a todas las del mismo dueño/barbero, pero el contenido deja claro que es una prueba.
  return sendPush(s.role === "admin" ? { admin: true, barberIds: [] } : { admin: false, barberIds: [s.barberId] }, {
    title: "UrbanCuts · prueba", body: "Las notificaciones están funcionando ✓", url: "/panel", tag: "prueba",
  });
}

// ---------- Agenda ----------
const STATUSES: AppointmentStatus[] = ["done", "no_show", "cancelled"];

export async function setStatusAction(f: FormData) {
  const s = await requireStaff();
  const status = str(f, "status") as AppointmentStatus;
  if (!STATUSES.includes(status)) return;
  const repo = getRepo();
  const a = await repo.getAppointmentById(str(f, "id"));
  if (!a || a.status !== "booked" || !canTouch(s, a.barber_id)) return;
  await repo.updateAppointment(a.id, { status });
  if (status === "done") {
    const [shop, c] = await Promise.all([repo.getShop(), repo.getClientByPhone(a.client_phone)]);
    if (c && c.stamps === shop.stamps_goal) await repo.addNotification("stamps", `${c.name} completó el cartón de sellos: ${shop.prize}`);
  }
  if (status === "cancelled") {
    const l = local(a.starts_at);
    const who = s.role === "admin" ? "negocio" : s.name;
    await repo.addNotification("cancel", `Cancelación (${who}): ${a.client_name} · ${fmtDate(l.date)} ${l.time} con ${a.barber_name}`);
    if (s.role === "admin") notifyBarber({ kind: "cancel", appointmentId: a.id });
    alertStaff({ kind: "cancel", appointmentId: a.id }, actorOf(s));
  }
  refresh();
}

/** Vuelve un turno a "reservado" (por si se tocó Atendido, No vino o Cancelar por error). */
export async function undoStatusAction(f: FormData) {
  const s = await requireStaff();
  const repo = getRepo();
  const a = await repo.getAppointmentById(str(f, "id"));
  if (!a || a.status === "booked" || !canTouch(s, a.barber_id)) return;
  try {
    await repo.updateAppointment(a.id, { status: "booked" });
  } catch (e) {
    // Un turno cancelado no se puede reactivar si otro cliente ya tomó ese horario.
    if (e instanceof SlotTakenError) redirect(`/panel?d=${local(a.starts_at).date}&e=ocupado`);
    throw e;
  }
  refresh();
}

/** Borra el turno para siempre (sale de la agenda, de la caja y descuenta el sello si estaba atendido). */
export async function deleteAppointmentAction(f: FormData) {
  await requireAdmin();
  const repo = getRepo();
  const a = await repo.getAppointmentById(str(f, "id"));
  if (!a) return;
  await repo.deleteAppointment(a.id);
  refresh();
  redirect(`/panel?d=${local(a.starts_at).date}&ok=borrado`);
}

export async function manualBookingAction(f: FormData) {
  const s = await requireStaff();
  const date = str(f, "date"), time = str(f, "time"), back = `/panel?d=${date}`;
  const barberId = s.role === "barber" ? s.barberId : str(f, "barber");
  const name = str(f, "name", 80), phone = digits(str(f, "phone"));
  if (!isDate(date) || !isTime(time) || name.length < 2 || phone.length < 8) redirect(`${back}&e=datos`);
  const repo = getRepo();
  const svc = (await repo.listAllServices()).find((x) => x.id === str(f, "service"));
  if (!svc) redirect(`${back}&e=datos`);
  const client = await repo.upsertClient({ phone, name });
  const start = toInstant(date, time);
  let id = "";
  try {
    id = (await repo.insertAppointment({
      barber_id: barberId, service_id: svc.id, client_id: client.id,
      starts_at: start.toISOString(), ends_at: new Date(start.getTime() + svc.minutes * 60_000).toISOString(),
      source: "manual", price: svc.price, deposit_status: "none", deposit_amount: 0,
    })).id;
  } catch (e) {
    if (e instanceof SlotTakenError) redirect(`${back}&e=ocupado`);
    throw e;
  }
  // Si lo cargó el dueño, el barbero se entera por WhatsApp. Si lo cargó el propio barbero, no hace falta.
  if (s.role === "admin") notifyBarber({ kind: "booking", appointmentId: id });
  alertStaff({ kind: "booking", appointmentId: id }, actorOf(s));
  refresh();
  redirect(`${back}&ok=1`);
}

export async function waitlistNotifiedAction(f: FormData) {
  await requireStaff();
  await getRepo().markWaitlistNotified(str(f, "id"));
  refresh();
}

// ---------- Clientes ----------
export async function redeemAction(f: FormData) {
  await requireAdmin();
  const repo = getRepo();
  const [shop, clients] = await Promise.all([repo.getShop(), repo.listClients()]);
  const c = clients.find((x) => x.id === str(f, "id"));
  if (c && c.stamps >= shop.stamps_goal) await repo.setClientStamps(c.id, c.stamps - shop.stamps_goal);
  refresh();
}

/** Borra el cliente con todos sus turnos (para clientes de prueba o duplicados). */
export async function deleteClientAction(f: FormData) {
  await requireAdmin();
  await getRepo().deleteClient(str(f, "id"));
  refresh();
  redirect("/panel/clientes?ok=borrado");
}

// ---------- Caja ----------
export async function addExpenseAction(f: FormData) {
  await requireAdmin();
  const date = str(f, "date"), description = str(f, "description", 120), amount = int(f, "amount");
  if (isDate(date) && description && amount > 0) await getRepo().addExpense({ date, description, amount });
  refresh();
}

export async function deleteExpenseAction(f: FormData) {
  await requireAdmin();
  await getRepo().deleteExpense(str(f, "id"));
  refresh();
}

// ---------- Ajustes ----------
export async function saveShopAction(f: FormData) {
  await requireAdmin();
  await getRepo().updateShop({
    name: str(f, "name", 60) || "UrbanCuts",
    address: str(f, "address"),
    hours_text: str(f, "hours_text"),
    instagram: str(f, "instagram", 60).replace(/^@/, "").replace(/^https?:\/\/(www\.)?instagram\.com\//, "").replace(/\/$/, ""),
    whatsapp: str(f, "whatsapp", 30),
    email: str(f, "email", 120),
    review_url: /^https:\/\//.test(str(f, "review_url", 500)) ? str(f, "review_url", 500) : "",
    policy: str(f, "policy", 400),
    stamps_goal: Math.min(30, Math.max(2, int(f, "stamps_goal") || 8)),
    prize: str(f, "prize", 80) || "Corte gratis",
    remind_24h: f.get("remind_24h") === "on",
    remind_2h: f.get("remind_2h") === "on",
  });
  refresh();
  redirect("/panel/ajustes?ok=local");
}

export async function saveServiceAction(f: FormData) {
  await requireAdmin();
  const name = str(f, "name", 60), minutes = int(f, "minutes"), price = int(f, "price");
  if (!name || minutes < 10 || minutes > 240) redirect("/panel/ajustes?e=servicio");
  await getRepo().saveService({ id: str(f, "id") || undefined, name, minutes, price, active: f.get("active") === "on", sort: int(f, "sort") });
  refresh();
  redirect("/panel/ajustes?ok=servicios#servicios");
}

function readWeek(f: FormData): WeeklyHours[] {
  const hours: WeeklyHours[] = [];
  for (let d = 0; d < 7; d++) {
    const start = str(f, `start_${d}`), end = str(f, `end_${d}`);
    if (f.get(`on_${d}`) === "on" && isTime(start) && isTime(end) && end > start) hours.push({ weekday: d, start, end });
  }
  return hours;
}

/** Dueño: datos completos del barbero (nombre, WhatsApp, acceso, horarios). */
export async function saveBarberAction(f: FormData) {
  await requireAdmin();
  const name = str(f, "name", 60);
  if (!name) redirect("/panel/ajustes?e=barbero#barberos");
  const phone = digits(str(f, "phone", 30));
  const password = str(f, "password", 100);
  if (password && password.length < 6) redirect("/panel/ajustes?e=clave#barberos");
  const repo = getRepo();
  const id = await repo.saveBarber({
    id: str(f, "id") || undefined, name, active: f.get("active") === "on", sort: int(f, "sort"),
    phone: phone.length >= 8 ? phone : null, notify_whatsapp: f.get("notify_whatsapp") === "on",
  });
  await repo.setBarberHours(id, readWeek(f));
  if (password) await repo.setBarberAccess(id, await hashPassword(password));
  if (f.get("remove_access") === "on") {
    await repo.setBarberAccess(id, null);
    await repo.deletePushSubscription({ barberId: id }); // deja de recibir avisos en su celular
  }
  refresh();
  redirect("/panel/ajustes?ok=barberos#barberos");
}

/** Barbero: sólo su horario semanal. */
export async function saveMyHoursAction(f: FormData) {
  const s = await requireStaff();
  const id = s.role === "barber" ? s.barberId : str(f, "id");
  const repo = getRepo();
  await repo.setBarberHours(id, readWeek(f));
  if (s.role === "barber") await repo.addNotification("agenda", `${s.name} actualizó su horario semanal`);
  refresh();
  redirect("/panel/horarios?ok=semana");
}

export async function addExceptionAction(f: FormData) {
  const s = await requireStaff();
  const back = s.role === "admin" ? "/panel/ajustes" : "/panel/horarios";
  const barberId = s.role === "barber" ? s.barberId : str(f, "barber");
  const date = str(f, "date"), kind = str(f, "kind") === "hours" ? "hours" : "off";
  const start = str(f, "start"), end = str(f, "end");
  if (!isDate(date) || date < todayLocal() || (kind === "hours" && !(isTime(start) && isTime(end) && end > start))) redirect(`${back}?e=dia#dias`);
  const repo = getRepo();
  await repo.addException({ barber_id: barberId, date, kind, start: kind === "hours" ? start : null, end: kind === "hours" ? end : null });
  const b = await repo.getBarberPrivate(barberId);
  // Turnos ya reservados ese día que quedan fuera del nuevo horario: se avisa para reubicarlos.
  const dayAppts = (await repo.listAppointments(toInstant(date, "00:00").toISOString(), toInstant(date, "23:59").toISOString()))
    .filter((a) => a.barber_id === barberId && a.status === "booked")
    .filter((a) => kind === "off" || local(a.starts_at).time < start || local(a.ends_at).time > end);
  const extra = dayAppts.length ? ` · ojo: ${dayAppts.length} turno(s) reservado(s) quedan afuera, hay que reubicarlos` : "";
  await repo.addNotification("agenda", `${b?.name ?? "Barbero"}: ${kind === "off" ? "día libre" : `horario especial ${start}–${end}`} el ${fmtDate(date)}${extra}`);
  refresh();
  redirect(`${back}?ok=dias${dayAppts.length ? `&conflictos=${dayAppts.length}` : ""}#dias`);
}

export async function deleteExceptionAction(f: FormData) {
  const s = await requireStaff();
  const repo = getRepo();
  const e = await repo.getException(str(f, "id"));
  if (!e || !canTouch(s, e.barber_id)) return;
  await repo.deleteException(e.id);
  refresh();
}

const PHOTO_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export async function uploadPhotosAction(f: FormData) {
  await requireAdmin();
  const repo = getRepo();
  const files = f.getAll("photos").filter((x): x is File => x instanceof File && x.size > 0).slice(0, 10);
  for (const file of files) {
    const ext = PHOTO_TYPES[file.type];
    if (!ext || file.size > 5 * 1024 * 1024) continue;
    await repo.uploadPhoto(`${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`, await file.arrayBuffer(), file.type);
  }
  refresh();
  redirect("/panel/ajustes?ok=fotos#fotos");
}

export async function deletePhotoAction(f: FormData) {
  await requireAdmin();
  await getRepo().deletePhoto(str(f, "url", 100000));
  refresh();
}
