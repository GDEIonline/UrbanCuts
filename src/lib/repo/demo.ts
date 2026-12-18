import "server-only";
import { randomUUID } from "crypto";
import type { Appointment, Client, Shop } from "../types";
import { addDays, toInstant, todayLocal } from "../time";
import { SlotTakenError, type BarberAdmin, type ExceptionAdmin, type Expense, type Notification, type Repo, type PushSubscriptionRow, type ServiceAdmin, type WaitlistEntry } from "./types";

// Modo demo: datos en memoria, para ver la página funcionando antes de conectar Supabase.
// Se borran cada vez que se reinicia el servidor.
type Store = {
  shop: Shop;
  services: ServiceAdmin[];
  barbers: (BarberAdmin & { access_hash: string | null })[];
  exceptions: ExceptionAdmin[];
  clients: (Client & { created_at: string })[];
  appts: Appointment[];
  waitlist: (WaitlistEntry & { notified_at?: string })[];
  notifs: Notification[];
  expenses: Expense[];
  photos: string[];
  secrets: Record<string, string>;
  pushSubs: PushSubscriptionRow[];
};

function seed(): Store {
  const s: Store = {
    shop: {
      name: "UrbanCuts", address: "", hours_text: "Mar a sáb · 10 a 20 h", instagram: "", whatsapp: "", email: "",
      domain: "urbancuts.com.ar", policy: "Si cancelás o reprogramás con más de 24 h, la seña queda a favor para tu próximo turno.",
      review_url: "", stamps_goal: 8, prize: "Corte gratis", deposit_enabled: true, deposit_amount: 3000, remind_24h: true, remind_2h: true,
    },
    services: [
      { id: "s1", name: "Corte", minutes: 30, price: 12000, active: true, sort: 1 },
      { id: "s2", name: "Corte + barba", minutes: 60, price: 16000, active: true, sort: 2 },
      { id: "s3", name: "Barba", minutes: 30, price: 7000, active: true, sort: 3 },
      { id: "s4", name: "Corte niño", minutes: 30, price: 10000, active: true, sort: 4 },
    ],
    barbers: ["Barbero 1", "Barbero 2"].map((name, i) => ({
      id: "b" + (i + 1), name, active: true, sort: i + 1, phone: null, notify_whatsapp: true, has_access: false, access_hash: null,
      hours: [2, 3, 4, 5, 6].map((weekday) => ({ weekday, start: "10:00", end: "20:00" })),
    })),
    exceptions: [], clients: [], appts: [], waitlist: [], notifs: [], expenses: [], photos: [], secrets: {}, pushSubs: [],
  };
  // Algunos turnos de ejemplo para ver el panel con datos
  const names = ["Juan Pérez", "Tomás Díaz", "Franco Ruiz", "Bruno Gómez"];
  names.forEach((name, i) => s.clients.push({ id: "c" + i, phone: "1150000" + (100 + i), name, email: null, birthday: null, remind_channel: "whatsapp", stamps: 0, created_at: new Date().toISOString() }));
  const today = todayLocal();
  [[-9, "11:00", 0, "s1", "done"], [-6, "12:00", 1, "s2", "done"], [-2, "15:00", 2, "s1", "no_show"], [-1, "10:00", 0, "s3", "done"], [0, "17:00", 3, "s1", "booked"], [1, "11:30", 1, "s1", "booked"]].forEach(([d, t, c, sv, st], i) => {
    const date = addDays(today, d as number), svc = s.services.find((x) => x.id === sv)!;
    const start = toInstant(date, t as string);
    s.appts.push({ id: randomUUID(), code: "DEMO0" + i, manage_token: randomUUID(), barber_id: i % 2 ? "b2" : "b1", service_id: svc.id, client_id: "c" + c, starts_at: start.toISOString(), ends_at: new Date(start.getTime() + svc.minutes * 6e4).toISOString(), status: st as Appointment["status"], source: "web", price: svc.price, deposit_status: "none", deposit_amount: 0 });
    if (st === "done") s.clients[c as number].stamps++;
  });
  s.expenses.push({ id: randomUUID(), date: today.slice(0, 8) + "01", description: "Alquiler del local (ejemplo)", amount: 380000 });
  return s;
}

const g = globalThis as unknown as { __ucDemo2?: Store };
const store = (g.__ucDemo2 ??= seed());

const overlaps = (a: { starts_at: string; ends_at: string }, b: { starts_at: string; ends_at: string }) =>
  a.starts_at < b.ends_at && b.starts_at < a.ends_at;

const view = (a: Appointment) => {
  const c = store.clients.find((x) => x.id === a.client_id);
  return {
    ...a,
    service_name: store.services.find((s) => s.id === a.service_id)?.name ?? "",
    barber_name: store.barbers.find((b) => b.id === a.barber_id)?.name ?? "",
    client_name: c?.name ?? "",
    client_phone: c?.phone ?? "",
  };
};

export const demoRepo: Repo = {
  mode: "demo",
  async getShop() { return store.shop; },
  async getServices() { return store.services.filter((s) => s.active).sort((a, b) => a.sort - b.sort); },
  async getBarbers() { return store.barbers.filter((b) => b.active).sort((a, b) => a.sort - b.sort).map(({ id, name, hours }) => ({ id, name, hours })); },
  async getExceptions(from, to) { return store.exceptions.filter((e) => e.date >= from && e.date <= to); },
  async getBusy(fromISO, toISO) {
    return store.appts.filter((a) => a.status !== "cancelled" && overlaps(a, { starts_at: fromISO, ends_at: toISO }));
  },
  async getClientByPhone(phone) { return store.clients.find((c) => c.phone === phone) ?? null; },
  async upsertClient(c) {
    let x = store.clients.find((y) => y.phone === c.phone);
    if (!x) {
      x = { id: randomUUID(), phone: c.phone, name: c.name, email: null, birthday: null, remind_channel: "whatsapp", stamps: 0, created_at: new Date().toISOString() };
      store.clients.push(x);
    }
    x.name = c.name;
    if (c.email) x.email = c.email;
    if (c.birthday) x.birthday = c.birthday;
    if (c.remind_channel) x.remind_channel = c.remind_channel;
    return x;
  },
  async insertAppointment(a) {
    const norm = { starts_at: new Date(a.starts_at).toISOString(), ends_at: new Date(a.ends_at).toISOString() };
    if (store.appts.some((x) => x.status !== "cancelled" && x.barber_id === a.barber_id && overlaps(x, norm))) throw new SlotTakenError();
    const row: Appointment = { ...a, ...norm, id: randomUUID(), manage_token: randomUUID(), code: Math.random().toString(36).slice(2, 8).toUpperCase(), status: "booked" };
    store.appts.push(row);
    return row;
  },
  async getAppointmentByToken(token) {
    const a = store.appts.find((x) => x.manage_token === token);
    return a ? view(a) : null;
  },
  async findAppointmentByCode(code) {
    const a = store.appts.find((x) => x.code === code.toUpperCase());
    return a ? view(a) : null;
  },
  async updateAppointment(id, patch) {
    const a = store.appts.find((x) => x.id === id);
    if (!a) return;
    const next = { ...a, ...patch };
    if (patch.starts_at) next.starts_at = new Date(patch.starts_at).toISOString();
    if (patch.ends_at) next.ends_at = new Date(patch.ends_at).toISOString();
    if (next.status !== "cancelled" && store.appts.some((x) => x.id !== id && x.status !== "cancelled" && x.barber_id === next.barber_id && overlaps(x, next))) throw new SlotTakenError();
    // Igual que el trigger de la base: sello al pasar a atendido
    const c = store.clients.find((x) => x.id === a.client_id);
    if (c && next.status === "done" && a.status !== "done") c.stamps++;
    if (c && a.status === "done" && next.status !== "done") c.stamps = Math.max(0, c.stamps - 1);
    Object.assign(a, next);
  },
  async addWaitlist(w) { store.waitlist.push({ ...w, id: randomUUID() }); },
  async findWaitlist(date, barberId) {
    return store.waitlist.filter((w) => w.date === date && !w.notified_at && (!w.barber_id || w.barber_id === barberId));
  },
  async addNotification(kind, text) {
    store.notifs.unshift({ id: randomUUID(), kind, text, read: false, created_at: new Date().toISOString() });
  },
  async listGallery() { return store.photos; },

  async listAppointments(fromISO, toISO) {
    return store.appts.filter((a) => a.starts_at >= fromISO && a.starts_at < toISO).sort((a, b) => a.starts_at.localeCompare(b.starts_at)).map(view);
  },
  async listWaitlist(date) { return store.waitlist.filter((w) => w.date === date); },
  async markWaitlistNotified(id) {
    const w = store.waitlist.find((x) => x.id === id);
    if (w) w.notified_at = new Date().toISOString();
  },
  async listNotifications(limit) { return store.notifs.slice(0, limit); },
  async markNotificationsRead() { store.notifs.forEach((n) => (n.read = true)); },
  async listClients() {
    const now = new Date().toISOString();
    return store.clients.map((c) => {
      const mine = store.appts.filter((a) => a.client_id === c.id);
      const done = mine.filter((a) => a.status === "done").map((a) => a.starts_at).sort();
      const next = mine.filter((a) => a.status === "booked" && a.starts_at > now).map((a) => a.starts_at).sort();
      return { ...c, visits: done.length, last_visit: done.at(-1) ?? null, next_visit: next[0] ?? null };
    }).sort((a, b) => (b.last_visit ?? "").localeCompare(a.last_visit ?? ""));
  },
  async setClientStamps(id, stamps) {
    const c = store.clients.find((x) => x.id === id);
    if (c) c.stamps = stamps;
  },
  async listExpenses(from, to) { return store.expenses.filter((e) => e.date >= from && e.date <= to).sort((a, b) => a.date.localeCompare(b.date)); },
  async addExpense(e) { store.expenses.push({ ...e, id: randomUUID() }); },
  async deleteExpense(id) { store.expenses = store.expenses.filter((e) => e.id !== id); },
  async updateShop(patch) { Object.assign(store.shop, patch); },
  async listAllServices() { return [...store.services].sort((a, b) => a.sort - b.sort); },
  async saveService(s) {
    const x = s.id && store.services.find((y) => y.id === s.id);
    if (x) Object.assign(x, s);
    else store.services.push({ active: true, sort: store.services.length + 1, ...s, id: randomUUID() });
  },
  async listAllBarbers() {
    return [...store.barbers].sort((a, b) => a.sort - b.sort).map(({ access_hash, ...b }) => ({ ...b, has_access: !!access_hash }));
  },
  async saveBarber(b) {
    const x = b.id && store.barbers.find((y) => y.id === b.id);
    if (x) { Object.assign(x, b); return x.id; }
    const id = randomUUID();
    store.barbers.push({ ...b, id, hours: [], has_access: false, access_hash: null });
    return id;
  },
  async getBarberPrivate(id) {
    const b = store.barbers.find((x) => x.id === id);
    return b ? { id: b.id, name: b.name, active: b.active, phone: b.phone, notify_whatsapp: b.notify_whatsapp, access_hash: b.access_hash } : null;
  },
  async setBarberAccess(id, hash) {
    const b = store.barbers.find((x) => x.id === id);
    if (b) b.access_hash = hash;
  },
  async getAppointmentById(id) {
    const a = store.appts.find((x) => x.id === id);
    return a ? view(a) : null;
  },
  async listUpcomingByPhone(phone) {
    const c = store.clients.find((x) => x.phone === phone);
    const now = new Date().toISOString();
    return c ? store.appts.filter((a) => a.client_id === c.id && a.status === "booked" && a.starts_at > now).sort((a, b) => a.starts_at.localeCompare(b.starts_at)).map(view) : [];
  },
  async deleteAppointment(id) {
    const a = store.appts.find((x) => x.id === id);
    if (a?.status === "done") { const c = store.clients.find((x) => x.id === a.client_id); if (c) c.stamps = Math.max(0, c.stamps - 1); }
    store.appts = store.appts.filter((x) => x.id !== id);
  },
  async deleteClient(id) {
    const c = store.clients.find((x) => x.id === id);
    store.appts = store.appts.filter((a) => a.client_id !== id);
    store.waitlist = store.waitlist.filter((w) => w.phone !== c?.phone);
    store.clients = store.clients.filter((x) => x.id !== id);
  },
  async getException(id) { return store.exceptions.find((e) => e.id === id) ?? null; },
  async getSecret(key) { return store.secrets[key] ?? null; },
  async ensureSecret(key, value) { return (store.secrets[key] ??= value); },
  async savePushSubscription(sub) {
    const old = store.pushSubs.find((x) => x.endpoint === sub.endpoint);
    if (old) { Object.assign(old, sub); return old.id; }
    const id = randomUUID();
    store.pushSubs.push({ ...sub, id });
    return id;
  },
  async deletePushSubscription(by) {
    store.pushSubs = store.pushSubs.filter((x) => !((by.id && x.id === by.id) || (by.endpoint && x.endpoint === by.endpoint) || (by.barberId && x.barber_id === by.barberId)));
  },
  async listPushSubscriptions(t) {
    return store.pushSubs.filter((x) => (t.admin && x.role === "admin") || (x.barber_id && t.barberIds.includes(x.barber_id)));
  },
  async logWhatsApp(e) { console.log(`[whatsapp:${e.status}] ${e.template} → ${e.to_phone} ${e.error ?? ""}`); },
  async setBarberHours(id, hours) {
    const b = store.barbers.find((x) => x.id === id);
    if (b) b.hours = hours;
  },
  async listExceptionsAdmin(from) { return store.exceptions.filter((e) => e.date >= from).sort((a, b) => a.date.localeCompare(b.date)); },
  async addException(e) { store.exceptions.push({ ...e, id: randomUUID() }); },
  async deleteException(id) { store.exceptions = store.exceptions.filter((e) => e.id !== id); },
  async uploadPhoto(_name, data, type) {
    store.photos.unshift(`data:${type};base64,${Buffer.from(data).toString("base64")}`);
  },
  async deletePhoto(url) { store.photos = store.photos.filter((p) => p !== url); },
};
