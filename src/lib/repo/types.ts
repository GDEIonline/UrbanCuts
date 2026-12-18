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
  WeeklyHours,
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

  // ---------- Panel del negocio ----------
  listAppointments(fromISO: string, toISO: string): Promise<AppointmentView[]>;
  listWaitlist(date: string): Promise<WaitlistEntry[]>;
  markWaitlistNotified(id: string): Promise<void>;
  listNotifications(limit: number): Promise<Notification[]>;
  markNotificationsRead(): Promise<void>;
  listClients(): Promise<ClientStats[]>;
  setClientStamps(clientId: string, stamps: number): Promise<void>;
  listExpenses(from: string, to: string): Promise<Expense[]>;
  addExpense(e: Omit<Expense, "id">): Promise<void>;
  deleteExpense(id: string): Promise<void>;
  updateShop(patch: Partial<Shop>): Promise<void>;
  listAllServices(): Promise<ServiceAdmin[]>;
  saveService(s: Partial<ServiceAdmin> & { name: string; minutes: number; price: number }): Promise<void>;
  listAllBarbers(): Promise<BarberAdmin[]>;
  saveBarber(b: { id?: string; name: string; active: boolean; sort: number; phone: string | null; notify_whatsapp: boolean }): Promise<string>;
  /** Datos sensibles del barbero: sólo para el login y el envío de avisos. */
  getBarberPrivate(id: string): Promise<{ id: string; name: string; active: boolean; phone: string | null; notify_whatsapp: boolean; access_hash: string | null } | null>;
  setBarberAccess(id: string, hash: string | null): Promise<void>;
  getAppointmentById(id: string): Promise<AppointmentView | null>;
  /** Próximos turnos reservados de un cliente (para "Mi turno"). */
  listUpcomingByPhone(phone: string): Promise<AppointmentView[]>;
  deleteAppointment(id: string): Promise<void>;
  /** Borra el cliente con sus turnos y su lista de espera. */
  deleteClient(id: string): Promise<void>;
  getException(id: string): Promise<ExceptionAdmin | null>;
  // ---------- Notificaciones push ----------
  getSecret(key: string): Promise<string | null>;
  /** Guarda la clave sólo si no existe y devuelve la que quedó guardada (evita pisarla si dos pedidos llegan juntos). */
  ensureSecret(key: string, value: string): Promise<string>;
  savePushSubscription(s: Omit<PushSubscriptionRow, "id">): Promise<string>;
  deletePushSubscription(by: { id?: string; endpoint?: string; barberId?: string }): Promise<void>;
  /** Suscripciones del dueño (admin) y/o de ciertos barberos. */
  listPushSubscriptions(target: { admin: boolean; barberIds: string[] }): Promise<PushSubscriptionRow[]>;
  logWhatsApp(e: { to_phone: string; template: string; status: "sent" | "error" | "skipped"; error?: string | null }): Promise<void>;
  setBarberHours(barberId: string, hours: WeeklyHours[]): Promise<void>;
  listExceptionsAdmin(from: string): Promise<ExceptionAdmin[]>;
  addException(e: Omit<ExceptionAdmin, "id">): Promise<void>;
  deleteException(id: string): Promise<void>;
  uploadPhoto(name: string, data: ArrayBuffer, type: string): Promise<void>;
  deletePhoto(url: string): Promise<void>;
}

export type PushSubscriptionRow = { id: string; endpoint: string; p256dh: string; auth: string; role: "admin" | "barber"; barber_id: string | null; device: string | null };
export type Notification = { id: string; kind: string; text: string; read: boolean; created_at: string };
export type ClientStats = Client & { visits: number; last_visit: string | null; next_visit: string | null; created_at: string };
export type Expense = { id: string; date: string; description: string; amount: number };
export type ServiceAdmin = Service & { active: boolean; sort: number };
export type BarberAdmin = Barber & { active: boolean; sort: number; phone: string | null; notify_whatsapp: boolean; has_access: boolean };
export type ExceptionAdmin = Exception & { id: string };
