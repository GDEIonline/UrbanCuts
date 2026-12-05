import type { Metadata } from "next";
import { StampCard } from "@/components/StampCard";

export const metadata: Metadata = { title: "Cartón de sellos" };

export default function Sellos() {
  return (
    <section className="band">
      <div className="wrap" style={{ maxWidth: 720 }}>
        <h1>Cartón de sellos</h1>
        <p className="lead">Ingresá tu teléfono para ver tu cartón. El sello se suma solo cuando el barbero marca tu turno como atendido.</p>
        <StampCard />
      </div>
    </section>
  );
}
