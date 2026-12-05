"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { findBookings, getBookingsByTokens, type UpcomingBooking } from "@/app/actions";
import { fmtDate } from "@/lib/time";

export const SAVED_KEY = "uc_turnos";

export function readSaved(): string[] {
  try { return JSON.parse(localStorage.getItem(SAVED_KEY) ?? "[]"); } catch { return []; }
}

export function rememberBooking(token: string) {
  try { localStorage.setItem(SAVED_KEY, JSON.stringify([token, ...readSaved().filter((t) => t !== token)].slice(0, 10))); } catch { /* sin almacenamiento */ }
}

function List({ items }: { items: UpcomingBooking[] }) {
  return (
    <div style={{ display: "grid", gap: 10 }}>
      {items.map((b) => (
        <Link key={b.token} href={`/turno/${b.token}`} className="ticket" style={{ textDecoration: "none", color: "inherit", display: "block" }}>
          <div className="t">{fmtDate(b.date)} · {b.time}</div>
          <div>{b.service} con {b.barber}</div>
          <small>Tocá para reprogramar o cancelar ›</small>
        </Link>
      ))}
    </div>
  );
}

export function FindBooking() {
  const [saved, setSaved] = useState<UpcomingBooking[]>([]);
  const [found, setFound] = useState<UpcomingBooking[] | null>(null);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();

  useEffect(() => {
    const tokens = readSaved();
    if (tokens.length) getBookingsByTokens(tokens).then(setSaved).catch(() => {});
  }, []);

  return (
    <>
      {saved.length > 0 && !found && (
        <section style={{ marginBottom: 22 }}>
          <h3 style={{ marginBottom: 10 }}>Tus turnos en este celular</h3>
          <List items={saved} />
        </section>
      )}
      <form className="form card" action={(f) => start(async () => {
        const r = await findBookings(String(f.get("phone")));
        if (r.ok) { setFound(r.bookings); setError(""); } else { setFound(null); setError(r.error); }
      })}>
        <label>Tu teléfono<input name="phone" type="tel" inputMode="numeric" required autoComplete="tel" placeholder="Con código de área, ej. 3804 123456" /></label>
        {error && <p className="err" style={{ margin: 0 }}>{error} <Link href="/">Reservar un turno</Link></p>}
        <button className="btn" disabled={busy}>{busy ? "Buscando…" : "Buscar mis turnos"}</button>
      </form>
      {found && <section style={{ marginTop: 18 }}><List items={found} /></section>}
    </>
  );
}
