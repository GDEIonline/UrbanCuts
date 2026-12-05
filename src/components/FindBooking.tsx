"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { findBooking } from "@/app/actions";

export function FindBooking() {
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const router = useRouter();
  return (
    <form className="form card" action={(f) => start(async () => {
      const r = await findBooking(String(f.get("phone")), String(f.get("code")));
      if (r.ok) router.push(`/turno/${r.token}`); else setError(r.error);
    })}>
      <div className="row">
        <label>Teléfono<input name="phone" type="tel" inputMode="numeric" required autoComplete="tel" /></label>
        <label>Código del turno<input name="code" required maxLength={8} style={{ textTransform: "uppercase" }} autoComplete="off" /></label>
      </div>
      {error && <p className="err" style={{ margin: 0 }}>{error}</p>}
      <button className="btn" disabled={busy}>{busy ? "Buscando…" : "Buscar mi turno"}</button>
    </form>
  );
}
