import type {
  Appointment,
  AppointmentView,
  Barber,
  Busy,
  Client,
  Exception,
  NewAppointment,
  Service,
  Shop,
} from "../types";

export class SlotTakenError extends Error {
  constructor() {
    super("SLOT_TAKEN");
  }
}

export type WaitlistEntry = {
  id: string;
  date: string;
  barber_id: string | null;
  service_id: string | null;
  name: string;
  phone: string;
};

/** Todo lo que la página necesita de la base de datos. */
export interface Repo {
  mode: "supabase" | "demo";
  getShop(): Promise<Shop>;
  getServices(): Promise<Service[]>;
  getBarbers(): Promise<Barber[]>;
  getExceptions(from: string, to: string): Promise<Exception[]>;
  /** Turnos no cancelados que se superponen con [fromISO, toISO). */
  getBusy(fromISO: string, toISO: string): Promise<Busy[]>;
  getClientByPhone(phone: string): Promise<Client | null>;
  upsertClient(c: { phone: string; name: string; email?: string | null; birthday?: string | null; remind_channel?: Client["remind_channel"] }): Promise<Client>;
  /** Lanza SlotTakenError si el barbero ya tiene un turno superpuesto. */
  insertAppointment(a: NewAppointment): Promise<Appointment>;
  getAppointmentByToken(token: string): Promise<AppointmentView | null>;
  findAppointmentByCode(code: string): Promise<AppointmentView | null>;
  /** Lanza SlotTakenError si el cambio de horario choca con otro turno. */
  updateAppointment(id: string, patch: Partial<Pick<Appointment, "barber_id" | "service_id" | "starts_at" | "ends_at" | "status" | "price">>): Promise<void>;
  addWaitlist(w: Omit<WaitlistEntry, "id">): Promise<void>;
  findWaitlist(date: string, barberId: string): Promise<WaitlistEntry[]>;
  addNotification(kind: string, text: string): Promise<void>;
  listGallery(): Promise<string[]>;
}
