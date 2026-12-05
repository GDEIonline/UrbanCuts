import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession, panelEnabled } from "@/lib/auth";
import { getRepo } from "@/lib/repo";
import { loginAction } from "../actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Ingresar al panel", robots: { index: false } };

export default async function Login({ searchParams }: { searchParams: Promise<{ e?: string; who?: string }> }) {
  if (await getSession()) redirect("/panel");
  const { e, who } = await searchParams;
  const barbers = (await getRepo().listAllBarbers()).filter((b) => b.active && b.has_access);
  return (
    <section className="band">
      <div className="wrap" style={{ maxWidth: 440 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="UrbanCuts Barber Shop" width={700} height={689} className="brand" style={{ maxWidth: 180, margin: "0 0 12px" }} />
        <h1>Panel del negocio</h1>
        <p className="lead">Elegí quién sos e ingresá tu contraseña.</p>
        {panelEnabled() ? (
          <form className="form card" action={loginAction}>
            <label>Quién sos
              <select name="who" defaultValue={who ?? "admin"}>
                <option value="admin">Dueño / encargado</option>
                {barbers.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </label>
            <label>Contraseña<input name="password" type="password" required autoComplete="current-password" autoFocus /></label>
            {e && <p className="err" style={{ margin: 0 }}>Contraseña incorrecta.</p>}
            <button className="btn">Ingresar</button>
          </form>
        ) : (
          <p className="note">El panel todavía no tiene contraseña. Cargá el secret <b>ADMIN_PASSWORD</b> en Cloudflare.</p>
        )}
      </div>
    </section>
  );
}
