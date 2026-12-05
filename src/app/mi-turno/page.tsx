import type { Metadata } from "next";
import { FindBooking } from "@/components/FindBooking";

export const metadata: Metadata = { title: "Mi turno" };

export default function MiTurno() {
  return (
    <section className="band">
      <div className="wrap" style={{ maxWidth: 720 }}>
        <h1>Mi turno</h1>
        <p className="lead">Ingresá el teléfono con el que reservaste para ver tus turnos y reprogramarlos o cancelarlos.</p>
        <FindBooking />
      </div>
    </section>
  );
}
