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
  };
}
