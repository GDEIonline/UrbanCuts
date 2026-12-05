"use client";

import { useEffect, useState, useTransition } from "react";
import {
  createBooking, getDays, getSlots, joinWaitlist, rescheduleBooking,
  type BookingSummary, type DayInfo,
} from "@/app/actions";
import type { Service, Shop } from "@/lib/types";
import { DOW, MONTHS, fmtDate, money } from "@/lib/time";
import { calendarUrl } from "@/lib/links";
import { rememberBooking } from "./FindBooking";

type Props = {
  shop: Shop;
  services: Service[];
  barbers: { id: string; name: string; days: number[] }[];
  /** Si viene, el flujo reprograma ese turno en vez de crear uno nuevo. */
  reschedule?: { token: string; code: string; serviceId: string; barberId: string };
  /** Recordatorios automáticos activos (cuando se conecte WhatsApp). Si no, no se prometen. */
  remindersOn: boolean;
};

const d = (s: string) => new Date(`${s}T12:00:00Z`);

export function BookingFlow({ shop, services, barbers, reschedule, remindersOn }: Props) {
  const [svc, setSvc] = useState<string | null>(reschedule?.serviceId ?? null);
  const [barber, setBarber] = useState(reschedule?.barberId ?? "any");
  const [days, setDays] = useState<DayInfo[]>([]);
  const [date, setDate] = useState<string | null>(null);
  const [times, setTimes] = useState<string[] | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [done, setDone] = useState<BookingSummary | null>(null);
  const [waitOk, setWaitOk] = useState(false);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const service = services.find((s) => s.id === svc);

  useEffect(() => {
    if (!svc) return;
    let live = true;
    getDays(svc, barber, reschedule?.token).then((r) => live && setDays(r));
    return () => { live = false; };
  }, [svc, barber, reschedule?.token]);

  useEffect(() => {
    if (!svc || !date) return;
    let live = true;
    getSlots(svc, barber, date, reschedule?.token).then((r) => live && setTimes(r));
    return () => { live = false; };
  }, [svc, barber, date, reschedule?.token]);

  const pickSvc = (id: string) => { setSvc(id); setTime(null); setTimes(null); setError(""); };
  const pickBarber = (id: string) => { setBarber(id); setTime(null); setTimes(null); setError(""); };
  const pickDate = (x: string) => { setDate(x); setTime(null); setTimes(null); setWaitOk(false); setError(""); };

  function submit(f: FormData) {
    if (!svc || !date || !time) return;
    setError("");
    start(async () => {
      const r = reschedule
        ? await rescheduleBooking(reschedule.token, { serviceId: svc, barberId: barber, date, time })
        : await createBooking({
            serviceId: svc, barberId: barber, date, time,
            name: String(f.get("name")), phone: String(f.get("phone")),
            email: String(f.get("email") || ""), birthday: String(f.get("birthday") || ""),
            remind: f.get("remind") === "email" ? "email" : "whatsapp",
            website: String(f.get("website") || ""),
          });
      if (r.ok) { rememberBooking(r.booking.token); setDone(r.booking); window.scrollTo({ top: 0, behavior: "smooth" }); }
      else { setError(r.error); setTime(null); setTimes(await getSlots(svc, barber, date, reschedule?.token)); }
    });
  }

  function wait(f: FormData) {
    if (!svc || !date) return;
    start(async () => {
      const r = await joinWaitlist({ date, barberId: barber, serviceId: svc, name: String(f.get("name")), phone: String(f.get("phone")) });
      if (r.ok) setWaitOk(true); else setError(r.error);
    });
  }

  if (done) {
    const reminders = remindersOn ? [shop.remind_24h && "24 h", shop.remind_2h && "2 h"].filter(Boolean).join(" y ") : "";
    return (
      <div>
        <p className="ok">{reschedule ? "Turno reprogramado" : "Turno confirmado"}</p>
        <div className="ticket" style={{ margin: "10px 0 14px" }}>
          <div className="t">{fmtDate(done.date)} · {done.time}</div>
          <div>{done.service} con {done.barber}</div>
          <small>Código <b>{done.code}</b> · {money(done.price)}</small>
        </div>
        {reminders && <p className="mut">Te vamos a recordar el turno {reminders} antes.</p>}
        <p className="mut" style={{ fontSize: 14 }}>Para ver, reprogramar o cancelar tu turno entrá a <a href="/mi-turno">Mi turno</a> con tu teléfono.</p>
        <div className="btns">
          <a className="btn dark" href={calendarUrl(done, shop)} target="_blank" rel="noopener">Agregar a Google Calendar</a>
          <a className="btn alt" href={`/turno/${done.token}`}>Reprogramar o cancelar</a>
          {!reschedule && <button className="btn alt" onClick={() => { setDone(null); setTime(null); setTimes(null); setDate(null); }}>Otra reserva</button>}
        </div>
      </div>
    );
  }

  return (
    <div>
      {reschedule && <p className="note" style={{ marginTop: 0 }}>Reprogramando el turno <b>{reschedule.code}</b>. Elegí el nuevo día y horario.</p>}

      <section className="step">
        <h3><span className="n">1</span>Servicio</h3>
        <div className="chips">
          {services.map((s) => (
            <button key={s.id} className="chip" aria-pressed={svc === s.id} onClick={() => pickSvc(s.id)}>
              <b>{s.name}</b><small>{s.minutes} min · {money(s.price)}</small>
            </button>
          ))}
        </div>
      </section>

      <section className={`step ${service ? "" : "dim"}`}>
        <h3><span className="n">2</span>Barbero</h3>
        <div className="chips">
          <button className="chip" aria-pressed={barber === "any"} onClick={() => pickBarber("any")} disabled={!service}>
            <b>Cualquiera</b><small>el primero libre</small>
          </button>
          {barbers.map((b) => (
            <button key={b.id} className="chip" aria-pressed={barber === b.id} onClick={() => pickBarber(b.id)} disabled={!service}>
              <b>{b.name}</b><small>{b.days.map((x) => DOW[x]).join(" ")}</small>
            </button>
          ))}
        </div>
      </section>

      <section className={`step ${service ? "" : "dim"}`}>
        <h3><span className="n">3</span>Día</h3>
        {service ? (
          <div className="chips row1" role="group" aria-label="Días">
            {(days.length ? days : []).map((x) => (
              <button key={x.date} className={`chip day ${x.full ? "full" : ""}`} aria-pressed={date === x.date} disabled={!x.open} onClick={() => pickDate(x.date)}>
                <small>{DOW[d(x.date).getUTCDay()]}</small>
                <b>{d(x.date).getUTCDate()}</b>
                <small>{x.full ? "lleno" : MONTHS[d(x.date).getUTCMonth()]}</small>
              </button>
            ))}
            {!days.length && <small>Cargando días…</small>}
          </div>
        ) : <small>Elegí primero el servicio.</small>}
      </section>

      <section className={`step ${service && date ? "" : "dim"}`}>
        <h3><span className="n">4</span>Horario</h3>
        {!service || !date ? <small>Elegí servicio y día.</small>
          : times === null ? <small>Buscando horarios…</small>
          : times.length ? (
            <div className="times">
              {times.map((t) => (
                <button key={t} className="chip" aria-pressed={time === t} onClick={() => { setTime(t); setError(""); }}>{t}</button>
              ))}
            </div>
          ) : waitOk ? (
            <p className="ok">Listo, estás en la lista de espera. Si se libera un horario te avisamos por WhatsApp.</p>
          ) : (
            <>
              <p className="note"><b>No quedan horarios ese día.</b> Anotate en la lista de espera y te avisamos si se libera uno.</p>
              <form className="form" action={wait} style={{ marginTop: 12 }}>
                <div className="row">
                  <label>Nombre<input name="name" required autoComplete="name" /></label>
                  <label>Teléfono<input name="phone" type="tel" inputMode="numeric" required autoComplete="tel" /></label>
                </div>
                <button className="btn dark" disabled={busy}>Anotarme en lista de espera</button>
              </form>
            </>
          )}
        {error && !time && <p className="err">{error}</p>}
      </section>

      {time && (
        <section className="step">
          <h3><span className="n">5</span>{reschedule ? "Confirmar" : "Tus datos"}</h3>
          <form className="form" action={submit}>
            {!reschedule && (
              <>
                <div className="row">
                  <label>Nombre y apellido<input name="name" required autoComplete="name" /></label>
                  <label>Teléfono (WhatsApp)<input name="phone" type="tel" inputMode="numeric" required autoComplete="tel" placeholder="11 5555 5555" /></label>
                </div>
                <div className="row">
                  <label>Email (opcional)<input name="email" type="email" autoComplete="email" /></label>
                  <label>Cumpleaños (opcional)<input name="birthday" type="date" /></label>
                </div>
                {remindersOn && (
                  <label>Recordatorio por
                    <select name="remind"><option value="whatsapp">WhatsApp</option><option value="email">Email</option></select>
                  </label>
                )}
                <label className="hp" aria-hidden="true">Sitio web<input name="website" tabIndex={-1} autoComplete="off" /></label>
              </>
            )}
            <p className="mut" style={{ margin: 0, fontSize: 14 }}>
              {service?.name} · {date && fmtDate(date)} · {time} · {service && money(service.price)}<br />{shop.policy}
            </p>
            {error && <p className="err" style={{ margin: 0 }}>{error}</p>}
            <button className="btn" disabled={busy}>{busy ? "Confirmando…" : reschedule ? "Confirmar nuevo horario" : "Confirmar turno"}</button>
          </form>
        </section>
      )}
    </div>
  );
}
