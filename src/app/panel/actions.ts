"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { login, logout, requireAdmin } from "@/lib/auth";
import { getRepo, SlotTakenError } from "@/lib/repo";
import { fmtDate, isDate, isTime, toInstant } from "@/lib/time";
import type { AppointmentStatus, WeeklyHours } from "@/lib/types";

// Todas las acciones del panel verifican la sesión primero: se pueden invocar
// con un POST directo, así que la protección tiene que estar acá y no sólo en la pantalla.

const str = (f: FormData, k: string, max = 200) => String(f.get(k) ?? "").trim().slice(0, max);
const int = (f: FormData, k: string) => Math.max(0, Math.round(Number(f.get(k)) || 0));
const digits = (s: string) => s.replace(/\D/g, "");
const refresh = () => revalidatePath("/", "layout");

export async function loginAction(f: FormData) {
  if (await login(str(f, "password"))) redirect("/panel");
  redirect("/panel/login?e=1");
}

export async function logoutAction() {
  await logout();
  redirect("/panel/login");
}

// ---------- Agenda ----------
const STATUSES: AppointmentStatus[] = ["done", "no_show", "cancelled", "booked"];

export async function setStatusAction(f: FormData) {
  await requireAdmin();
  const status = str(f, "status") as AppointmentStatus;
  if (!STATUSES.includes(status)) return;
  const repo = getRepo();
  await repo.updateAppointment(str(f, "id"), { status });
  if (status === "done") {
    const [shop, clients] = await Promise.all([repo.getShop(), repo.listClients()]);
    const c = clients.find((x) => x.id === str(f, "client"));
    if (c && c.stamps === shop.stamps_goal) await repo.addNotification("stamps", `${c.name} completó el cartón de sellos: ${shop.prize}`);
  }
  refresh();
}

export async function manualBookingAction(f: FormData) {
  await requireAdmin();
  const date = str(f, "date"), time = str(f, "time"), back = `/panel?d=${date}`;
  const name = str(f, "name", 80), phone = digits(str(f, "phone"));
  if (!isDate(date) || !isTime(time) || name.length < 2 || phone.length < 8) redirect(`${back}&e=datos`);
  const repo = getRepo();
  const svc = (await repo.listAllServices()).find((s) => s.id === str(f, "service"));
  if (!svc) redirect(`${back}&e=datos`);
  const client = await repo.upsertClient({ phone, name });
  const start = toInstant(date, time);
  try {
    await repo.insertAppointment({
      barber_id: str(f, "barber"), service_id: svc.id, client_id: client.id,
      starts_at: start.toISOString(), ends_at: new Date(start.getTime() + svc.minutes * 60_000).toISOString(),
      source: "manual", price: svc.price, deposit_status: "none", deposit_amount: 0,
    });
  } catch (e) {
    if (e instanceof SlotTakenError) redirect(`${back}&e=ocupado`);
    throw e;
  }
  refresh();
  redirect(`${back}&ok=1`);
}

export async function waitlistNotifiedAction(f: FormData) {
  await requireAdmin();
  await getRepo().markWaitlistNotified(str(f, "id"));
  refresh();
}

export async function markReadAction() {
  await requireAdmin();
  await getRepo().markNotificationsRead();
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

export async function saveBarberAction(f: FormData) {
  await requireAdmin();
  const name = str(f, "name", 60);
  if (!name) redirect("/panel/ajustes?e=barbero#barberos");
  const hours: WeeklyHours[] = [];
  for (let d = 0; d < 7; d++) {
    const start = str(f, `start_${d}`), end = str(f, `end_${d}`);
    if (f.get(`on_${d}`) === "on" && isTime(start) && isTime(end) && end > start) hours.push({ weekday: d, start, end });
  }
  const repo = getRepo();
  const id = await repo.saveBarber({ id: str(f, "id") || undefined, name, active: f.get("active") === "on", sort: int(f, "sort") });
  await repo.setBarberHours(id, hours);
  refresh();
  redirect("/panel/ajustes?ok=barberos#barberos");
}

export async function addExceptionAction(f: FormData) {
  await requireAdmin();
  const date = str(f, "date"), kind = str(f, "kind") === "hours" ? "hours" : "off";
  const start = str(f, "start"), end = str(f, "end");
  if (!isDate(date) || (kind === "hours" && !(isTime(start) && isTime(end) && end > start))) redirect("/panel/ajustes?e=dia#dias");
  await getRepo().addException({ barber_id: str(f, "barber"), date, kind, start: kind === "hours" ? start : null, end: kind === "hours" ? end : null });
  const b = (await getRepo().listAllBarbers()).find((x) => x.id === str(f, "barber"));
  await getRepo().addNotification("agenda", `${b?.name ?? "Barbero"}: ${kind === "off" ? "día libre" : `horario especial ${start}–${end}`} el ${fmtDate(date)}`);
  refresh();
  redirect("/panel/ajustes?ok=dias#dias");
}

export async function deleteExceptionAction(f: FormData) {
  await requireAdmin();
  await getRepo().deleteException(str(f, "id"));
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
