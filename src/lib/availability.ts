import type { Barber, Busy, Exception } from "./types";
import { local, toHHMM, toMin, weekday } from "./time";

export const SLOT_STEP = 30; // minutos entre horarios ofrecidos
export const MIN_LEAD = 30; // anticipación mínima para reservar hoy

/** Franjas de trabajo de un barbero en una fecha, o null si no trabaja. */
export function hoursFor(b: Barber, date: string, ex: Exception[]): [string, string][] | null {
  const e = ex.find((x) => x.barber_id === b.id && x.date === date);
  if (e?.kind === "off") return null;
  if (e?.kind === "hours" && e.start && e.end) return [[e.start, e.end]];
  const h = b.hours.filter((x) => x.weekday === weekday(date)).map((x) => [x.start, x.end] as [string, string]);
  return h.length ? h : null;
}

/**
 * Horarios libres para una fecha. Devuelve { "10:30": barberId, ... }:
 * para cada horario, el primer barbero (en orden) que lo tiene libre.
 */
export function freeSlots(opts: {
  barbers: Barber[];
  date: string;
  minutes: number;
  exceptions: Exception[];
  busy: Busy[];
  now?: Date;
}): Record<string, string> {
  const { barbers, date, minutes, exceptions, busy } = opts;
  const now = local(opts.now ?? new Date());
  if (date < now.date) return {};
  const cutoff = date === now.date ? toMin(now.time) + MIN_LEAD : -1;
  const out: Record<string, string> = {};

  for (const b of barbers) {
    const hs = hoursFor(b, date, exceptions);
    if (!hs) continue;
    const taken = busy
      .filter((x) => x.barber_id === b.id)
      .map((x) => {
        const s = local(x.starts_at);
        const e = local(x.ends_at);
        return [s.date === date ? toMin(s.time) : 0, e.date === date ? toMin(e.time) : 1440];
      });
    for (const [from, to] of hs) {
      for (let t = toMin(from); t + minutes <= toMin(to); t += SLOT_STEP) {
        if (t < cutoff) continue;
        if (taken.some(([s, e]) => t < e && t + minutes > s)) continue;
        const k = toHHMM(t);
        if (!(k in out)) out[k] = b.id;
      }
    }
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}
