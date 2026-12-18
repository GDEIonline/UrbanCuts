import "server-only";
import { after } from "next/server";
import { getRepo } from "./repo";
import { fmtDate, local } from "./time";
import { sendPush, type PushMessage } from "./push";

// Avisos al celular del equipo (app instalada).
// Reglas: el barbero recibe lo de SUS turnos; el dueño recibe todo.
// Nadie recibe aviso de algo que hizo él mismo.

export type Actor = { kind: "client" } | { kind: "admin" } | { kind: "barber"; barberId: string };

type Event =
  | { kind: "booking"; appointmentId: string }
  | { kind: "cancel"; appointmentId: string }
  | { kind: "reschedule"; appointmentId: string; before: { date: string; time: string; barberId: string } }
  | { kind: "waitlist"; date: string; name: string; barberId: string | null };

const isSelf = (actor: Actor, barberId: string) => actor.kind === "barber" && actor.barberId === barberId;

async function run(ev: Event, actor: Actor) {
  const toAdmin = actor.kind !== "admin";
  const send = (admin: boolean, barberIds: string[], msg: PushMessage) =>
    admin || barberIds.length ? sendPush({ admin, barberIds }, msg) : Promise.resolve(0);

  if (ev.kind === "waitlist") {
    const msg = { title: "Lista de espera", body: `${ev.name} quiere un turno el ${fmtDate(ev.date)}. Si se libera un horario, avisale.`, url: `/panel?d=${ev.date}`, tag: `wl-${ev.date}` };
    await send(toAdmin, ev.barberId && !isSelf(actor, ev.barberId) ? [ev.barberId] : [], msg);
    return;
  }

  const a = await getRepo().getAppointmentById(ev.appointmentId);
  if (!a) return;
  const { date, time } = local(a.starts_at);
  const when = `${fmtDate(date)} ${time}`;
  const url = `/panel?d=${date}`;
  const tag = `ap-${a.id.replace(/-/g, "").slice(0, 24)}`;
  const forBarber = !isSelf(actor, a.barber_id) ? [a.barber_id] : [];

  if (ev.kind === "booking") {
    const who = actor.kind === "client" ? "" : actor.kind === "admin" ? " (cargado por el encargado)" : ` (cargado por ${a.barber_name})`;
    await Promise.all([
      send(false, forBarber, { title: "Nueva reserva", body: `${a.client_name} · ${a.service_name}\n${when}${who}`, url, tag }),
      send(toAdmin, [], { title: `Nueva reserva · ${a.barber_name}`, body: `${a.client_name} · ${a.service_name}\n${when}${who}`, url, tag }),
    ]);
  } else if (ev.kind === "cancel") {
    const who = actor.kind === "client" ? "Canceló el cliente" : actor.kind === "admin" ? "Lo canceló el encargado" : `Lo canceló ${a.barber_name}`;
    await Promise.all([
      send(false, forBarber, { title: "Turno cancelado", body: `${a.client_name} · ${when}\n${who}. El horario quedó libre.`, url, tag }),
      send(toAdmin, [], { title: `Turno cancelado · ${a.barber_name}`, body: `${a.client_name} · ${when}\n${who}.`, url, tag }),
    ]);
  } else {
    const prev = `${fmtDate(ev.before.date)} ${ev.before.time}`;
    const jobs: Promise<number>[] = [send(toAdmin, [], { title: `Turno reprogramado · ${a.barber_name}`, body: `${a.client_name}: ${prev} → ${when}`, url, tag })];
    if (ev.before.barberId === a.barber_id) {
      jobs.push(send(false, forBarber, { title: "Turno reprogramado", body: `${a.client_name}: ${prev} → ${when}`, url, tag }));
    } else {
      // Cambió de barbero: al anterior se le libera el horario y al nuevo le entra un turno.
      if (!isSelf(actor, ev.before.barberId)) jobs.push(send(false, [ev.before.barberId], { title: "Turno cancelado", body: `${a.client_name} · ${prev}\nSe pasó a otro barbero. El horario quedó libre.`, url: `/panel?d=${ev.before.date}`, tag: `${tag}-old` }));
      jobs.push(send(false, forBarber, { title: "Nueva reserva", body: `${a.client_name} · ${a.service_name}\n${when}`, url, tag }));
    }
    await Promise.all(jobs);
  }
}

/** Se ejecuta después de responder, así quien reserva no espera a que salgan los avisos. */
export function alertStaff(ev: Event, actor: Actor) {
  after(() => run(ev, actor).catch((e) => console.error("[avisos]", e)));
}
