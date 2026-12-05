"use client";

import { useState, useTransition } from "react";
import { getStampCard } from "@/app/actions";

type Card = { firstName: string; stamps: number; goal: number; prize: string };

export function StampCard() {
  const [card, setCard] = useState<Card | null>(null);
  const [error, setError] = useState("");
  const [busy, start] = useTransition();

  return (
    <>
      <form className="form card" action={(f) => start(async () => {
        const r = await getStampCard(String(f.get("phone")));
        if (r.ok) { setCard(r); setError(""); } else { setCard(null); setError(r.error); }
      })}>
        <label>Tu teléfono<input name="phone" type="tel" inputMode="numeric" required autoComplete="tel" /></label>
        {error && <p className="err" style={{ margin: 0 }}>{error}</p>}
        <button className="btn" disabled={busy}>{busy ? "Buscando…" : "Ver mi cartón"}</button>
      </form>
      {card && (() => {
        const n = Math.min(card.stamps, card.goal), left = card.goal - n;
        return (
          <div className="card" style={{ marginTop: 18 }}>
            <h3>Hola, {card.firstName}</h3>
            <p className="mut" style={{ margin: "4px 0 0" }}>{n} de {card.goal} sellos · premio: <b>{card.prize}</b></p>
            <div className="stamp">
              {Array.from({ length: card.goal }, (_, i) => (
                <div key={i} className={`st ${i < n ? "on" : ""}`} aria-label={i < n ? "sello" : "vacío"}>{i + 1}</div>
              ))}
            </div>
            {left === 0
              ? <p className="ok">¡Premio listo! Mostrá esta pantalla en el mostrador.</p>
              : <small>Te {left === 1 ? "falta 1 visita" : `faltan ${left} visitas`}.</small>}
          </div>
        );
      })()}
    </>
  );
}
