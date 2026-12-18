import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { getRepo } from "@/lib/repo";
import { PanelTabs } from "@/components/PanelTabs";
import { PushToggle } from "@/components/PushToggle";
import { logoutAction } from "../actions";

export const metadata: Metadata = { title: "Panel", robots: { index: false } };

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const s = await requireStaff();
  const repo = getRepo();
  return (
    <section className="band">
      <div className="wrap">
        <h1>{s.role === "admin" ? "Panel del negocio" : `Hola, ${s.name}`}</h1>
        {repo.mode === "demo" && <p className="note">Modo demo: datos de ejemplo en memoria.</p>}
        <nav className="ptabs" aria-label="Panel">
          <PanelTabs role={s.role} />
          <form action={logoutAction}><button className="btn alt sm">Salir</button></form>
        </nav>
        <PushToggle />
        {children}
      </div>
    </section>
  );
}
