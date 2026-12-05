import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { getRepo } from "@/lib/repo";
import { PanelTabs } from "@/components/PanelTabs";
import { logoutAction } from "../actions";

export const metadata: Metadata = { title: "Panel", robots: { index: false } };

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  const repo = getRepo();
  const unread = (await repo.listNotifications(50)).filter((n) => !n.read).length;
  return (
    <section className="band">
      <div className="wrap">
        <h1>Panel del negocio</h1>
        {repo.mode === "demo" && <p className="note">Modo demo: datos de ejemplo en memoria.</p>}
        <nav className="ptabs" aria-label="Panel">
          <PanelTabs unread={unread} />
          <form action={logoutAction}><button className="btn alt sm">Salir</button></form>
        </nav>
        {children}
      </div>
    </section>
  );
}
