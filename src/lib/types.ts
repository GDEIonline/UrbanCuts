export type Shop = {
  name: string;
  address: string;
  hours_text: string;
  instagram: string;
  whatsapp: string;
  email: string;
  domain: string;
  policy: string;
  review_url: string;
  stamps_goal: number;
  prize: string;
  deposit_enabled: boolean;
  deposit_amount: number;
  remind_24h: boolean;
  remind_2h: boolean;
};

export type Service = { id: string; name: string; minutes: number; price: number };

export type WeeklyHours = { weekday: number; start: string; end: string };
export type Barber = { id: string; name: string; hours: WeeklyHours[] };

export type Exception = {
  barber_id: string;
  date: string;
  kind: "off" | "hours";
  start: string | null;
  end: string | null;
};

export type Busy = { id: string; barber_id: string; starts_at: string; ends_at: string };

export type Client = {
  id: string;
  phone: string;
  name: string;
  email: string | null;
  birthday: string | null;
  remind_channel: "whatsapp" | "email";
  stamps: number;
};

export type AppointmentStatus = "booked" | "done" | "no_show" | "cancelled";

export type Appointment = {
  id: string;
  code: string;
  manage_token: string;
  barber_id: string;
  service_id: string;
  client_id: string;
  starts_at: string;
  ends_at: string;
  status: AppointmentStatus;
  source: "web" | "manual";
  price: number;
  deposit_status: "none" | "pending" | "paid" | "refunded";
  deposit_amount: number;
};

/** Turno con los nombres ya resueltos, para mostrar. */
export type AppointmentView = Appointment & {
  service_name: string;
  barber_name: string;
  client_name: string;
  client_phone: string;
};

export type NewAppointment = Omit<Appointment, "id" | "code" | "manage_token" | "status">;
