import "server-only";
import { randomUUID } from "crypto";
import type { Appointment, Barber, Client, Service, Shop } from "../types";
import { SlotTakenError, type Repo, type WaitlistEntry } from "./types";

// Modo demo: datos en memoria, para ver la página funcionando antes de conectar Supabase.
// Se borran cada vez que se reinicia el servidor.
type Store = {
  shop: Shop;
  services: Service[];
  barbers: Barber[];
  clients: Client[];
  appts: Appointment[];
  waitlist: WaitlistEntry[];
};

const g = globalThis as unknown as { __ucDemo?: Store };
const store = (g.__ucDemo ??= {
  shop: {
    name: "UrbanCuts",
    address: "",
    hours_text: "Mar a sáb · 10 a 20 h",
    instagram: "",
    whatsapp: "",
    email: "",
    domain: "urbancuts.com.ar",
    policy: "Si cancelás o reprogramás con más de 24 h, la seña queda a favor para tu próximo turno.",
    review_url: "",
    stamps_goal: 8,
    prize: "Corte gratis",
    deposit_enabled: true,
    deposit_amount: 3000,
    remind_24h: true,
    remind_2h: true,
  },
  services: [
    { id: "s1", name: "Corte", minutes: 30, price: 12000 },
    { id: "s2", name: "Corte + barba", minutes: 60, price: 16000 },
    { id: "s3", name: "Barba", minutes: 30, price: 7000 },
    { id: "s4", name: "Corte niño", minutes: 30, price: 10000 },
  ],
  barbers: ["Barbero 1", "Barbero 2"].map((name, i) => ({
    id: "b" + (i + 1),
    name,
    hours: [2, 3, 4, 5, 6].map((weekday) => ({ weekday, start: "10:00", end: "20:00" })),
  })),
  clients: [],
  appts: [],
  waitlist: [],
});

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
  async getServices() { return store.services; },
  async getBarbers() { return store.barbers; },
  async getExceptions() { return []; },
  async getBusy(fromISO, toISO) {
    return store.appts.filter((a) => a.status !== "cancelled" && overlaps(a, { starts_at: fromISO, ends_at: toISO }));
  },
  async getClientByPhone(phone) { return store.clients.find((c) => c.phone === phone) ?? null; },
  async upsertClient(c) {
    let x = store.clients.find((y) => y.phone === c.phone);
    if (!x) {
      x = { id: randomUUID(), phone: c.phone, name: c.name, email: null, birthday: null, remind_channel: "whatsapp", stamps: 0 };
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
    Object.assign(a, next);
  },
  async addWaitlist(w) { store.waitlist.push({ ...w, id: randomUUID() }); },
  async findWaitlist(date, barberId) {
    return store.waitlist.filter((w) => w.date === date && (!w.barber_id || w.barber_id === barberId));
  },
  async addNotification(kind, text) { console.log(`[aviso:${kind}] ${text}`); },
  async listGallery() { return []; },
};
