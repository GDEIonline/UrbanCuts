"use server";

import { freeSlots } from "@/lib/availability";
import { getRepo, SlotTakenError } from "@/lib/repo";
import { addDays, fmtDate, isDate, isTime, local, toInstant, todayLocal } from "@/lib/time";
import type { AppointmentView } from "@/lib/types";
import { notifyBarber } from "@/lib/notify-barber";
import { alertStaff } from "@/lib/alerts";
import { normPhone, phoneCandidates } from "@/lib/phone";

// Estas funciones las llama el navegador, pero corren en el servidor:
// todo lo que llega se valida acá, nunca se confía en el cliente.

const DAYS_AHEAD = 14;
const digits = (s: unknown) => normPhone(s);
const clean = (s: unknown, max = 80) => String(s ?? "").trim().slice(0, max);
const validPhone = (p: string) => p.length >= 8 && p.length <= 15;

type Result<T> = { ok: true } & T | { ok: false; error: string };

async function context(from: string, to: string) {
  const repo = getRepo();
  const [services, barbers, exceptions, busy] = await Promise.all([
    repo.getServices(),
    repo.getBarbers(),
    repo.getExceptions(from, to),
    repo.getBusy(toInstant(from, "00:00").toISOString(), toInstant(addDays(to, 1), "00:00").toISOString()),
  ]);
  return { repo, services, barbers, exceptions, busy };
}

function slotsFor(ctx: Awaited<ReturnType<typeof context>>, serviceId: string, barberId: string, date: string, ignoreId?: string) {
  const svc = ctx.services.find((s) => s.id === serviceId);
  if (!svc) return null;
  const barbers = barberId === "any" ? ctx.barbers : ctx.barbers.filter((b) => b.id === barberId);
  return freeSlots({ barbers, date, minutes: svc.minutes, exceptions: ctx.exceptions, busy: ctx.busy.filter((b) => b.id !== ignoreId) });
}

export type DayInfo = { date: string; open: boolean; full: boolean };

/** Próximos 14 días: si alguien trabaja ese día y si quedan horarios. */
export async function getDays(serviceId: string, barberId: string, ignoreToken?: string): Promise<DayInfo[]> {
  const from = todayLocal(), to = addDays(from, DAYS_AHEAD - 1);
  const ctx = await context(from, to);
  const ignore = ignoreToken ? (await ctx.repo.getAppointmentByToken(ignoreToken))?.id : undefined;
  return Array.from({ length: DAYS_AHEAD }, (_, i) => {
    const date = addDays(from, i);
    const barbers = barberId === "any" ? ctx.barbers : ctx.barbers.filter((b) => b.id === barberId);
    const open = barbers.some((b) => {
      const e = ctx.exceptions.find((x) => x.barber_id === b.id && x.date === date);
      return e ? e.kind === "hours" : b.hours.some((h) => h.weekday === new Date(`${date}T12:00:00Z`).getUTCDay());
    });
    const slots = open ? slotsFor(ctx, serviceId, barberId, date, ignore) : {};
    return { date, open, full: open && Object.keys(slots ?? {}).length === 0 };
  });
}

export async function getSlots(serviceId: string, barberId: string, date: string, ignoreToken?: string): Promise<string[]> {
  if (!isDate(date)) return [];
  const ctx = await context(date, date);
  const ignore = ignoreToken ? (await ctx.repo.getAppointmentByToken(ignoreToken))?.id : undefined;
  return Object.keys(slotsFor(ctx, serviceId, barberId, date, ignore) ?? {});
}

export type BookingInput = {
  serviceId: string;
  barberId: string;
  date: string;
  time: string;
  name: string;
  phone: string;
  email?: string;
  birthday?: string;
  remind: "whatsapp" | "email";
  website?: string; // campo trampa anti-bots: las personas no lo ven
};

export type BookingSummary = {
  code: string;
  token: string;
  date: string;
  time: string;
  endTime: string;
  service: string;
  barber: string;
  price: number;
};

const summary = (a: AppointmentView): BookingSummary => ({
  code: a.code,
  token: a.manage_token,
  date: local(a.starts_at).date,
  time: local(a.starts_at).time,
  endTime: local(a.ends_at).time,
  service: a.service_name,
  barber: a.barber_name,
  price: a.price,
});

export async function createBooking(input: BookingInput): Promise<Result<{ booking: BookingSummary }>> {
  if (input.website) return { ok: false, error: "No se pudo reservar." };
  const name = clean(input.name), phone = digits(input.phone), email = clean(input.email, 120) || null;
  if (name.length < 2) return { ok: false, error: "Escribí tu nombre." };
  if (!validPhone(phone)) return { ok: false, error: "Revisá el teléfono (con código de área, sin 0 ni 15)." };
  if (!isDate(input.date) || !isTime(input.time)) return { ok: false, error: "Elegí día y horario." };
  const today = todayLocal();
  if (input.date < today || input.date > addDays(today, DAYS_AHEAD)) return { ok: false, error: "Ese día no está disponible." };

  const ctx = await context(input.date, input.date);
  const svc = ctx.services.find((s) => s.id === input.serviceId);
  const barberId = slotsFor(ctx, input.serviceId, input.barberId, input.date)?.[input.time];
  if (!svc || !barberId) return { ok: false, error: "Ese horario se acaba de ocupar. Elegí otro." };

  const client = await ctx.repo.upsertClient({
    phone, name, email,
    birthday: isDate(input.birthday) ? input.birthday : null,
    remind_channel: input.remind === "email" && email ? "email" : "whatsapp",
  });
  const starts = toInstant(input.date, input.time);
  try {
    const a = await ctx.repo.insertAppointment({
      barber_id: barberId,
      service_id: svc.id,
      client_id: client.id,
      starts_at: starts.toISOString(),
      ends_at: new Date(starts.getTime() + svc.minutes * 60_000).toISOString(),
      source: "web",
      price: svc.price,
      deposit_status: "none", // pasa a "pending" cuando conectemos Mercado Pago
      deposit_amount: 0,
    });
    const v = (await ctx.repo.getAppointmentByToken(a.manage_token))!;
    await ctx.repo.addNotification("booking", `Reserva nueva: ${name} · ${fmtDate(input.date)} ${input.time} · ${svc.name} con ${v.barber_name}`);
    notifyBarber({ kind: "booking", appointmentId: a.id });
    alertStaff({ kind: "booking", appointmentId: a.id }, { kind: "client" });
    return { ok: true, booking: summary(v) };
  } catch (e) {
    if (e instanceof SlotTakenError) return { ok: false, error: "Ese horario se acaba de ocupar. Elegí otro." };
    throw e;
  }
}

export async function rescheduleBooking(token: string, input: { serviceId: string; barberId: string; date: string; time: string }): Promise<Result<{ booking: BookingSummary }>> {
  const repo = getRepo();
  const a = await repo.getAppointmentByToken(token);
  if (!a || a.status !== "booked") return { ok: false, error: "Ese turno ya no se puede modificar." };
  if (!isDate(input.date) || !isTime(input.time)) return { ok: false, error: "Elegí día y horario." };
  const ctx = await context(input.date, input.date);
  const svc = ctx.services.find((s) => s.id === input.serviceId);
  const barberId = slotsFor(ctx, input.serviceId, input.barberId, input.date, a.id)?.[input.time];
  if (!svc || !barberId) return { ok: false, error: "Ese horario se acaba de ocupar. Elegí otro." };
  const starts = toInstant(input.date, input.time);
  const before = local(a.starts_at);
  try {
    await repo.updateAppointment(a.id, {
      barber_id: barberId,
      service_id: svc.id,
      price: svc.price,
      starts_at: starts.toISOString(),
      ends_at: new Date(starts.getTime() + svc.minutes * 60_000).toISOString(),
    });
  } catch (e) {
    if (e instanceof SlotTakenError) return { ok: false, error: "Ese horario se acaba de ocupar. Elegí otro." };
    throw e;
  }
  await repo.addNotification("reschedule", `Reprogramación: ${a.client_name} pasó de ${fmtDate(before.date)} ${before.time} a ${fmtDate(input.date)} ${input.time}`);
  await offerToWaitlist(before.date, a.barber_id, before.time);
  notifyBarber({ kind: "reschedule", appointmentId: a.id, before: { ...before, barberId: a.barber_id } });
  alertStaff({ kind: "reschedule", appointmentId: a.id, before: { ...before, barberId: a.barber_id } }, { kind: "client" });
  return { ok: true, booking: summary((await repo.getAppointmentByToken(token))!) };
}

async function offerToWaitlist(date: string, barberId: string, time: string) {
  const repo = getRepo();
  const w = await repo.findWaitlist(date, barberId);
  if (w[0]) await repo.addNotification("waitlist", `Se liberó ${time} del ${fmtDate(date)}: avisar a ${w[0].name} (${w[0].phone}) de la lista de espera`);
}

export async function cancelBooking(token: string): Promise<Result<object>> {
  const repo = getRepo();
  const a = await repo.getAppointmentByToken(token);
  if (!a || a.status !== "booked") return { ok: false, error: "Ese turno ya no se puede cancelar." };
  await repo.updateAppointment(a.id, { status: "cancelled" });
  const l = local(a.starts_at);
  await repo.addNotification("cancel", `Cancelación: ${a.client_name} · ${fmtDate(l.date)} ${l.time} con ${a.barber_name}`);
  await offerToWaitlist(l.date, a.barber_id, l.time);
  notifyBarber({ kind: "cancel", appointmentId: a.id });
  alertStaff({ kind: "cancel", appointmentId: a.id }, { kind: "client" });
  return { ok: true };
}

export type UpcomingBooking = { token: string; date: string; time: string; service: string; barber: string; code: string };

const upcoming = (a: AppointmentView): UpcomingBooking => {
  const l = local(a.starts_at);
  return { token: a.manage_token, date: l.date, time: l.time, service: a.service_name, barber: a.barber_name, code: a.code };
};

/** "Mi turno": con el teléfono devuelve los próximos turnos reservados. */
export async function findBookings(phone: string): Promise<Result<{ bookings: UpcomingBooking[] }>> {
  const repo = getRepo();
  const cands = phoneCandidates(phone);
  if (!cands.length) return { ok: false, error: "Escribí tu teléfono con código de área." };
  for (const p of cands) {
    const list = await repo.listUpcomingByPhone(p);
    if (list.length) return { ok: true, bookings: list.map(upcoming) };
  }
  return { ok: false, error: "No encontramos turnos próximos con ese teléfono." };
}

/** Turnos guardados en este celular (links de reservas anteriores). */
export async function getBookingsByTokens(tokens: string[]): Promise<UpcomingBooking[]> {
  const repo = getRepo();
  const now = new Date();
  const found = await Promise.all(tokens.slice(0, 10).map((t) => repo.getAppointmentByToken(String(t))));
  return found.filter((a): a is AppointmentView => !!a && a.status === "booked" && new Date(a.starts_at) > now).map(upcoming);
}

export async function joinWaitlist(input: { date: string; barberId: string; serviceId: string; name: string; phone: string }): Promise<Result<object>> {
  const name = clean(input.name), phone = digits(input.phone);
  if (name.length < 2 || !validPhone(phone) || !isDate(input.date)) return { ok: false, error: "Revisá nombre y teléfono." };
  const repo = getRepo();
  await repo.addWaitlist({ date: input.date, barber_id: input.barberId === "any" ? null : input.barberId, service_id: input.serviceId || null, name, phone });
  await repo.addNotification("waitlist", `Lista de espera: ${name} para el ${fmtDate(input.date)}`);
  alertStaff({ kind: "waitlist", date: input.date, name, barberId: input.barberId === "any" ? null : input.barberId }, { kind: "client" });
  return { ok: true };
}

export async function getStampCard(phone: string): Promise<Result<{ firstName: string; stamps: number; goal: number; prize: string }>> {
  const repo = getRepo();
  const shop = await repo.getShop();
  let c = null;
  for (const p of phoneCandidates(phone)) if ((c = await repo.getClientByPhone(p))) break;
  if (!c) return { ok: false, error: "Todavía no tenés visitas registradas con ese teléfono." };
  return { ok: true, firstName: c.name.split(" ")[0], stamps: c.stamps, goal: shop.stamps_goal, prize: shop.prize };
}
