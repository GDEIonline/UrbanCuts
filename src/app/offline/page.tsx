import type { Metadata } from "next";
import { RetryButton } from "@/components/RetryButton";

export const metadata: Metadata = { title: "Sin conexión", robots: { index: false } };

// La app instalada guarda esta pantalla y la muestra cuando no hay internet.
export default function Offline() {
  return (
    <section className="band">
      <div className="wrap" style={{ maxWidth: 520, textAlign: "center" }}>
        <h1>Sin conexión</h1>
        <p className="lead" style={{ margin: "10px auto 20px" }}>Para reservar o ver tu turno necesitás internet. Revisá la conexión y probá de nuevo.</p>
        <RetryButton />
      </div>
    </section>
  );
}
