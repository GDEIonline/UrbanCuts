import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { AppointmentView, Barber, Client, Shop } from "../types";
import { SlotTakenError, type Repo } from "./types";

const hhmm = (t: string | null) => (t ? t.slice(0, 5) : null);
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const newCode = () => Array.from({ length: 6 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join("");

type Row = Record<string, unknown>;
const view = (r: Row): AppointmentView => {
  const s = r.services as Row | null, b = r.barbers as Row | null, c = r.clients as Row | null;
  return {
    ...(r as unknown as AppointmentView),
    service_name: String(s?.name ?? ""),
    barber_name: String(b?.name ?? ""),
    client_name: String(c?.name ?? ""),
    client_phone: String(c?.phone ?? ""),
  };
};
const VIEW = "*, services(name), barbers(name), clients(name, phone)";

export function supabaseRepo(url: string, key: string): Repo {
  const db: SupabaseClient = createClient(url, key, { auth: { persistSession: false } });
  const must = <T>(r: { data: T | null; error: { message: string; code?: string } | null }): T => {
    if (r.error) throw new Error(r.error.message);
    return r.data as T;
  };

  return {
    mode: "supabase",
    async getShop() {
      return must(await db.from("shop_settings").select("*").eq("id", 1).single()) as Shop;
    },
    async getServices() {
      return must(await db.from("services").select("id,name,minutes,price").eq("active", true).order("sort"));
    },
    async getBarbers() {
      const rows = must(await db.from("barbers").select("id,name,barber_hours(weekday,start_time,end_time)").eq("active", true).order("sort")) as Row[];
      return rows.map((r): Barber => ({
        id: String(r.id),
        name: String(r.name),
        hours: ((r.barber_hours as Row[]) ?? []).map((h) => ({ weekday: Number(h.weekday), start: hhmm(String(h.start_time))!, end: hhmm(String(h.end_time))! })),
      }));
    },
    async getExceptions(from, to) {
      const rows = must(await db.from("barber_exceptions").select("barber_id,date,kind,start_time,end_time").gte("date", from).lte("date", to)) as Row[];
      return rows.map((r) => ({ barber_id: String(r.barber_id), date: String(r.date), kind: r.kind as "off" | "hours", start: hhmm(r.start_time as string | null), end: hhmm(r.end_time as string | null) }));
    },
    async getBusy(fromISO, toISO) {
      return must(await db.from("appointments").select("id,barber_id,starts_at,ends_at").neq("status", "cancelled").lt("starts_at", toISO).gt("ends_at", fromISO));
    },
    async getClientByPhone(phone) {
      return must(await db.from("clients").select("*").eq("phone", phone).maybeSingle()) as Client | null;
    },
    async upsertClient(c) {
      const patch: Row = { phone: c.phone, name: c.name };
      if (c.email) patch.email = c.email;
      if (c.birthday) patch.birthday = c.birthday;
      if (c.remind_channel) patch.remind_channel = c.remind_channel;
      return must(await db.from("clients").upsert(patch, { onConflict: "phone" }).select("*").single()) as Client;
    },
    async insertAppointment(a) {
      for (let i = 0; i < 5; i++) {
        const r = await db.from("appointments").insert({ ...a, code: newCode() }).select("*").single();
        if (!r.error) return r.data;
        if (r.error.code === "23P01") throw new SlotTakenError();
        if (r.error.code !== "23505") throw new Error(r.error.message); // 23505 = código repetido, reintenta
      }
      throw new Error("No se pudo generar el código del turno");
    },
    async getAppointmentByToken(token) {
      if (!/^[0-9a-f-]{36}$/i.test(token)) return null;
      const r = must(await db.from("appointments").select(VIEW).eq("manage_token", token).maybeSingle());
      return r ? view(r as Row) : null;
    },
    async findAppointmentByCode(code) {
      const r = must(await db.from("appointments").select(VIEW).eq("code", code.toUpperCase()).maybeSingle());
      return r ? view(r as Row) : null;
    },
    async updateAppointment(id, patch) {
      const r = await db.from("appointments").update(patch).eq("id", id);
      if (r.error?.code === "23P01") throw new SlotTakenError();
      if (r.error) throw new Error(r.error.message);
    },
    async addWaitlist(w) {
      must(await db.from("waitlist").insert(w));
    },
    async findWaitlist(date, barberId) {
      return must(await db.from("waitlist").select("*").eq("date", date).is("notified_at", null).or(`barber_id.is.null,barber_id.eq.${barberId}`).order("created_at"));
    },
    async addNotification(kind, text) {
      await db.from("notifications").insert({ kind, text });
    },
    async listGallery() {
      const r = await db.storage.from("galeria").list("", { limit: 24, sortBy: { column: "created_at", order: "desc" } });
      if (r.error || !r.data) return [];
      return r.data
        .filter((f) => /\.(jpe?g|png|webp)$/i.test(f.name))
        .map((f) => db.storage.from("galeria").getPublicUrl(f.name).data.publicUrl);
    },

    // ---------- Panel ----------
    async listAppointments(fromISO, toISO) {
      const rows = must(await db.from("appointments").select(VIEW).gte("starts_at", fromISO).lt("starts_at", toISO).order("starts_at")) as Row[];
      return rows.map(view);
    },
    async listWaitlist(date) {
      return must(await db.from("waitlist").select("*").eq("date", date).order("created_at"));
    },
    async markWaitlistNotified(id) {
      must(await db.from("waitlist").update({ notified_at: new Date().toISOString() }).eq("id", id));
    },
    async listNotifications(limit) {
      return must(await db.from("notifications").select("*").order("created_at", { ascending: false }).limit(limit));
    },
    async markNotificationsRead() {
      must(await db.from("notifications").update({ read: true }).eq("read", false));
    },
    async listClients() {
      return must(await db.from("client_stats").select("*").order("last_visit", { ascending: false, nullsFirst: false }));
    },
    async setClientStamps(clientId, stamps) {
      must(await db.from("clients").update({ stamps }).eq("id", clientId));
    },
    async listExpenses(from, to) {
      return must(await db.from("expenses").select("id,date,description,amount").gte("date", from).lte("date", to).order("date"));
    },
    async addExpense(e) {
      must(await db.from("expenses").insert(e));
    },
    async deleteExpense(id) {
      must(await db.from("expenses").delete().eq("id", id));
    },
    async updateShop(patch) {
      must(await db.from("shop_settings").update(patch).eq("id", 1));
    },
    async listAllServices() {
      return must(await db.from("services").select("id,name,minutes,price,active,sort").order("sort"));
    },
    async saveService(s) {
      const { id, ...rest } = s;
      if (id) must(await db.from("services").update(rest).eq("id", id));
      else must(await db.from("services").insert(rest));
    },
    async listAllBarbers() {
      const rows = must(await db.from("barbers").select("id,name,active,sort,phone,notify_whatsapp,access_hash,barber_hours(weekday,start_time,end_time)").order("sort")) as Row[];
      return rows.map((r) => ({
        id: String(r.id), name: String(r.name), active: Boolean(r.active), sort: Number(r.sort),
        phone: (r.phone as string | null) ?? null, notify_whatsapp: r.notify_whatsapp !== false, has_access: Boolean(r.access_hash),
        hours: ((r.barber_hours as Row[]) ?? []).map((h) => ({ weekday: Number(h.weekday), start: hhmm(String(h.start_time))!, end: hhmm(String(h.end_time))! })),
      }));
    },
    async saveBarber(b) {
      const { id, ...rest } = b;
      if (id) { must(await db.from("barbers").update(rest).eq("id", id)); return id; }
      return String((must(await db.from("barbers").insert(rest).select("id").single()) as Row).id);
    },
    async getBarberPrivate(id) {
      if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
      return must(await db.from("barbers").select("id,name,active,phone,notify_whatsapp,access_hash").eq("id", id).maybeSingle());
    },
    async setBarberAccess(id, hash) {
      must(await db.from("barbers").update({ access_hash: hash }).eq("id", id));
    },
    async getAppointmentById(id) {
      if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
      const r = must(await db.from("appointments").select(VIEW).eq("id", id).maybeSingle());
      return r ? view(r as Row) : null;
    },
    async listUpcomingByPhone(phone) {
      const c = must(await db.from("clients").select("id").eq("phone", phone).maybeSingle()) as Row | null;
      if (!c) return [];
      const rows = must(await db.from("appointments").select(VIEW).eq("client_id", c.id).eq("status", "booked").gt("starts_at", new Date().toISOString()).order("starts_at").limit(10)) as Row[];
      return rows.map(view);
    },
    async deleteAppointment(id) {
      must(await db.from("appointments").delete().eq("id", id));
    },
    async deleteClient(id) {
      must(await db.rpc("delete_client", { p_id: id }));
    },
    async getException(id) {
      if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
      const r = must(await db.from("barber_exceptions").select("id,barber_id,date,kind,start_time,end_time").eq("id", id).maybeSingle()) as Row | null;
      return r ? { id: String(r.id), barber_id: String(r.barber_id), date: String(r.date), kind: r.kind as "off" | "hours", start: hhmm(r.start_time as string | null), end: hhmm(r.end_time as string | null) } : null;
    },
    async getSecret(key) {
      const r = must(await db.from("app_secrets").select("value").eq("key", key).maybeSingle()) as Row | null;
      return r ? String(r.value) : null;
    },
    async ensureSecret(key, value) {
      await db.from("app_secrets").upsert({ key, value }, { onConflict: "key", ignoreDuplicates: true });
      return String((must(await db.from("app_secrets").select("value").eq("key", key).single()) as Row).value);
    },
    async savePushSubscription(s) {
      const r = must(await db.from("push_subscriptions").upsert(s, { onConflict: "endpoint" }).select("id").single()) as Row;
      return String(r.id);
    },
    async deletePushSubscription(by) {
      let q = db.from("push_subscriptions").delete();
      if (by.id) q = q.eq("id", by.id);
      else if (by.endpoint) q = q.eq("endpoint", by.endpoint);
      else if (by.barberId) q = q.eq("barber_id", by.barberId);
      else return;
      must(await q);
    },
    async listPushSubscriptions(t) {
      const ors = [t.admin && "role.eq.admin", t.barberIds.length && `barber_id.in.(${t.barberIds.filter((x) => /^[0-9a-f-]{36}$/i.test(x)).join(",")})`].filter(Boolean);
      if (!ors.length) return [];
      return must(await db.from("push_subscriptions").select("id,endpoint,p256dh,auth,role,barber_id,device").or(ors.join(",")));
    },
    async logWhatsApp(e) {
      await db.from("whatsapp_log").insert({ ...e, error: e.error ?? null });
    },
    async setBarberHours(barberId, hours) {
      must(await db.from("barber_hours").delete().eq("barber_id", barberId));
      if (hours.length) must(await db.from("barber_hours").insert(hours.map((h) => ({ barber_id: barberId, weekday: h.weekday, start_time: h.start, end_time: h.end }))));
    },
    async listExceptionsAdmin(from) {
      const rows = must(await db.from("barber_exceptions").select("id,barber_id,date,kind,start_time,end_time").gte("date", from).order("date")) as Row[];
      return rows.map((r) => ({ id: String(r.id), barber_id: String(r.barber_id), date: String(r.date), kind: r.kind as "off" | "hours", start: hhmm(r.start_time as string | null), end: hhmm(r.end_time as string | null) }));
    },
    async addException(e) {
      must(await db.from("barber_exceptions").insert({ barber_id: e.barber_id, date: e.date, kind: e.kind, start_time: e.start, end_time: e.end }));
    },
    async deleteException(id) {
      must(await db.from("barber_exceptions").delete().eq("id", id));
    },
    async uploadPhoto(name, data, type) {
      const r = await db.storage.from("galeria").upload(name, data, { contentType: type, upsert: false });
      if (r.error) throw new Error(r.error.message);
    },
    async deletePhoto(url) {
      const name = decodeURIComponent(url.split("/galeria/").pop() ?? "");
      if (name) await db.storage.from("galeria").remove([name]);
    },
  };
}
