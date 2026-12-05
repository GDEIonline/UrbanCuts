"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { cancelBooking } from "@/app/actions";

export function CancelButton({ token }: { token: string }) {
  const [ask, setAsk] = useState(false);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();
  const router = useRouter();

  if (!ask) return <button className="btn alt" onClick={() => setAsk(true)}>Cancelar turno</button>;
  return (
    <div className="note">
      <p style={{ marginTop: 0 }}><b>¿Seguro que querés cancelar?</b> El horario se le ofrece a otra persona.</p>
      <div className="btns">
        <button className="btn" disabled={busy} onClick={() => start(async () => {
          const r = await cancelBooking(token);
          if (r.ok) router.refresh(); else setError(r.error);
        })}>{busy ? "Cancelando…" : "Sí, cancelar"}</button>
        <button className="btn alt" onClick={() => setAsk(false)}>Volver</button>
      </div>
      {error && <p className="err">{error}</p>}
    </div>
  );
}
