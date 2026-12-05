import Link from "next/link";
import { after } from "next/server";
import { requireStaff } from "@/lib/auth";
import { getRepo } from "@/lib/repo";
import { hoursFor } from "@/lib/availability";
import { DOW_LONG, addDays, fmtDate, isDate, local, money, toInstant, todayLocal, weekday } from "@/lib/time";
import { waLink } from "@/lib/links";
import { deleteAppointmentAction, manualBookingAction, setStatusAction, undoStatusAction, waitlistNotifiedAction } from "../actions";

export const dynamic = "force-dynamic";

const LABEL = { booked: "reservado", done: "atendido", no_show: "no vino", cancelled: "cancelado" } as const;
const ERR: Record<string, string> = { ocupado: "Ese horario ya está ocupado para ese barbero (otro cliente lo tomó).", datos: "Revisá los datos del turno." };

export default async function Agenda({ searchParams }: { searchParams: Promise<{ d?: string; e?: string; ok?: string }> }) {
  const session = await requireStaff();
  const mine = session.role === "barber" ? session.barberId : null;
  const sp = await searchParams;
  const day = isDate(sp.d) ? sp.d : todayLocal();
  const repo = getRepo();
  const [allBarbers, services, allAppts, exceptions, waitlist, notifs] = await Promise.all([
    repo.getBarbers(),
    repo.getServices(),
    repo.listAppointments(toInstant(day, "00:00").toISOString(), toInstant(addDays(day, 1), "00:00").toISOString()),
    repo.getExceptions(day, day),
    repo.listWaitlist(day),
    mine ? Promise.resolve([]) : repo.listNotifications(30),
  ]);
  const barbers = mine ? allBarbers.filter((b) => b.id === mine) : allBarbers;
  const appts = mine ? allAppts.filter((a) => a.barber_id === mine) : allAppts;
  const unread = notifs.filter((n) => !n.read).length;
  // Al abrir la agenda, los avisos quedan vistos (se resaltan sólo esta vez).
  if (!mine && unread) after(() => repo.markNotificationsRead().catch(() => {}));
  const wl = mine ? waitlist.filter((w) => !w.barber_id || w.barber_id === mine) : waitlist;
  const active = appts.filter((a) => a.status !== "cancelled");
  const expected = active.reduce((s, a) => s + a.price, 0);

  return (
    <div className="grid2">
      <div>
        <div className="btns" style={{ alignItems: "center", marginBottom: 14 }}>
          <Link className="btn alt sm" href={`/panel?d=${addDays(day, -1)}`} aria-label="Día anterior">‹</Link>
          <form className="inline" action="/panel"><input type="date" name="d" defaultValue={day} style={{ width: "auto" }} /><button className="btn alt sm">Ir</button></form>
          <Link className="btn alt sm" href={`/panel?d=${addDays(day, 1)}`} aria-label="Día siguiente">›</Link>
          {day !== todayLocal() && <Link className="btn alt sm" href="/panel">Hoy</Link>}
          <b>{DOW_LONG[weekday(day)]} {fmtDate(day).split(" ").slice(1).join(" ")}</b>
          <small>{active.length} turnos · {money(expected)}</small>
        </div>
        {unread > 0 && <p className="note"><a href="#avisos">{unread === 1 ? "1 aviso nuevo" : `${unread} avisos nuevos`}</a> (reservas, cancelaciones o cambios).</p>}
        {sp.e && <p className="err">{ERR[sp.e] ?? "No se pudo guardar."}</p>}
        {sp.ok && <p className="ok">{sp.ok === "borrado" ? "Turno borrado." : "Turno cargado."}</p>}

        <div className="cols">
          {barbers.map((b) => {
            const h = hoursFor(b, day, exceptions);
            const list = appts.filter((a) => a.barber_id === b.id);
            return (
              <div key={b.id}>
                <div className="colh"><h3>{b.name}</h3><small>{h ? h.map((x) => x.join("–")).join(", ") : "Día libre"}</small></div>
                {list.length ? list.map((a) => (
                  <div key={a.id} className={`ap ${a.status}`}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                      <span className="t">{local(a.starts_at).time}</span>
                      <span className={`pill ${a.status === "done" ? "g" : a.status === "no_show" ? "r" : ""}`}>{LABEL[a.status]}</span>
                    </div>
                    <div><b>{a.client_name}</b> · {a.service_name}</div>
                    <div>
                      <span className="pill">{a.source === "manual" ? "cargado a mano" : "web"}</span>
                      {a.deposit_status === "paid" && <span className="pill g">seña</span>}
                      <a className="pill" href={waLink(a.client_phone)} target="_blank" rel="noopener">WhatsApp</a>
                    </div>
                    {a.status !== "booked" && (
                      <div className="btns" style={{ marginTop: 8, alignItems: "center" }}>
                        <form action={undoStatusAction}><input type="hidden" name="id" value={a.id} /><button className="btn alt sm">Deshacer</button></form>
                        {!mine && (
                          <details className="del">
                            <summary className="btn alt sm">Borrar</summary>
                            <div className="note" style={{ marginTop: 6 }}>
                              Se borra el turno para siempre: sale de la agenda y de la caja{a.status === "done" ? " y se descuenta el sello" : ""}.
                              <form action={deleteAppointmentAction} style={{ marginTop: 6 }}><input type="hidden" name="id" value={a.id} /><button className="btn sm">Sí, borrar turno</button></form>
                            </div>
                          </details>
                        )}
                      </div>
                    )}
                    {a.status === "booked" && (
                      <div className="btns" style={{ marginTop: 8 }}>
                        <form action={setStatusAction}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="client" value={a.client_id} /><input type="hidden" name="status" value="done" /><button className="btn sm">Atendido</button></form>
                        <form action={setStatusAction}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="status" value="no_show" /><button className="btn alt sm">No vino</button></form>
                        <form action={setStatusAction}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="status" value="cancelled" /><button className="btn alt sm">Cancelar</button></form>
                      </div>
                    )}
                  </div>
                )) : <small>Sin turnos.</small>}
              </div>
            );
          })}
        </div>
      </div>

      <div>
        <div className="card sec">
          <h3>Cargar turno a mano</h3>
          <form className="form" action={manualBookingAction}>
            <input type="hidden" name="date" value={day} />
            <div className="row">
              {!mine && <label>Barbero<select name="barber">{barbers.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>}
              <label>Hora<input name="time" type="time" step={900} required /></label>
            </div>
            <label>Servicio<select name="service">{services.map((s) => <option key={s.id} value={s.id}>{s.name} · {money(s.price)}</option>)}</select></label>
            <div className="row">
              <label>Cliente<input name="name" required /></label>
              <label>Teléfono<input name="phone" type="tel" inputMode="numeric" required /></label>
            </div>
            <button className="btn dark">Agregar al {fmtDate(day)}</button>
          </form>
        </div>

        <div className="card sec">
          <h3>Lista de espera · {fmtDate(day)}</h3>
          {wl.length ? wl.map((w) => (
            <div key={w.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center", padding: "6px 0" }}>
              <span><b>{w.name}</b><br /><small>{w.phone}{"notified_at" in w && w.notified_at ? " · avisado" : ""}</small></span>
              <span className="btns">
                <a className="btn alt sm" target="_blank" rel="noopener" href={waLink(w.phone, `Hola ${w.name.split(" ")[0]}! Se liberó un turno en UrbanCuts para el ${fmtDate(day)}. ¿Lo querés?`)}>Avisar</a>
                <form action={waitlistNotifiedAction}><input type="hidden" name="id" value={w.id} /><button className="btn alt sm">Listo</button></form>
              </span>
            </div>
          )) : <small>Nadie en espera.</small>}
        </div>

        {!mine && <div className="card" id="avisos">
          <div className="colh"><h3>Avisos</h3>{unread > 0 && <span className="pill r">{unread} nuevos</span>}</div>
          {notifs.length ? (
            <ul className="feed">
              {notifs.map((n) => {
                const l = local(n.created_at);
                return <li key={n.id} className={n.read ? "" : "new"}><small>{fmtDate(l.date)} {l.time}</small><br />{n.text}</li>;
              })}
            </ul>
          ) : <small>Todavía no hay avisos. Acá aparecen las reservas nuevas, cancelaciones y reprogramaciones.</small>}
        </div>}
      </div>
    </div>
  );
}
