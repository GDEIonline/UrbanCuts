import "server-only";
import { after } from "next/server";
import { getRepo } from "./repo";
import { fmtDate, local } from "./time";
import { sendTemplate, whatsappReady } from "./whatsapp";

// Avisos por WhatsApp al barbero cuando le reservan, cancelan o reprograman un turno.
// Plantillas que hay que crear y aprobar en WhatsApp Manager (categoría "Utilidad", idioma Español (ARG)):
//   urbancuts_reserva         → {{1}} cliente, {{2}} servicio, {{3}} día, {{4}} hora
//   urbancuts_cancelacion     → {{1}} cliente, {{2}} día, {{3}} hora
//   urbancuts_reprogramacion  → {{1}} cliente, {{2}} día y hora anterior, {{3}} día y hora nueva
// Se envían después de responder al cliente, así la reserva no espera al WhatsApp.

type Event =
  | { kind: "booking"; appointmentId: string }
  | { kind: "cancel"; appointmentId: string }
  | { kind: "reschedule"; appointmentId: string; before: { date: string; time: string; barberId: string } };

async function run(ev: Event) {
  const repo = getRepo();
  const a = await repo.getAppointmentById(ev.appointmentId);
  if (!a) return;
  const when = local(a.starts_at);
  const target = async (barberId: string) => {
    const b = await repo.getBarberPrivate(barberId);
    return b && b.active && b.notify_whatsapp && b.phone ? b.phone : null;
  };

  if (ev.kind === "booking") {
    const to = await target(a.barber_id);
    if (to) await sendTemplate(to, "urbancuts_reserva", [a.client_name, a.service_name, fmtDate(when.date), when.time]);
  } else if (ev.kind === "cancel") {
    const to = await target(a.barber_id);
    if (to) await sendTemplate(to, "urbancuts_cancelacion", [a.client_name, fmtDate(when.date), when.time]);
  } else {
    const prev = `${fmtDate(ev.before.date)} ${ev.before.time}`;
    if (ev.before.barberId === a.barber_id) {
      const to = await target(a.barber_id);
      if (to) await sendTemplate(to, "urbancuts_reprogramacion", [a.client_name, prev, `${fmtDate(when.date)} ${when.time}`]);
    } else {
      // Cambió de barbero: al anterior se le avisa como cancelación y al nuevo como reserva.
      const [old, now] = await Promise.all([target(ev.before.barberId), target(a.barber_id)]);
      if (old) await sendTemplate(old, "urbancuts_cancelacion", [a.client_name, fmtDate(ev.before.date), ev.before.time]);
      if (now) await sendTemplate(now, "urbancuts_reserva", [a.client_name, a.service_name, fmtDate(when.date), when.time]);
    }
  }
}

export function notifyBarber(ev: Event) {
  if (!whatsappReady()) return; // apagado hasta que se carguen las claves de WhatsApp
  after(() => run(ev).catch((e) => console.error("[aviso barbero]", e)));
}
