import type { Metadata } from "next";
import { FindBooking } from "@/components/FindBooking";

export const metadata: Metadata = { title: "Mi turno" };

export default function MiTurno() {
  return (
    <section className="band">
      <div className="wrap" style={{ maxWidth: 720 }}>
        <h1>Mi turno</h1>
        <p className="lead">Ingresá tu teléfono y el código que recibiste al reservar para reprogramar o cancelar.</p>
        <FindBooking />
      </div>
    </section>
  );
}
