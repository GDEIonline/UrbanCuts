import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isAdmin, panelEnabled } from "@/lib/auth";
import { loginAction } from "../actions";

export const metadata: Metadata = { title: "Ingresar al panel", robots: { index: false } };

export default async function Login({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  if (await isAdmin()) redirect("/panel");
  const { e } = await searchParams;
  return (
    <section className="band">
      <div className="wrap" style={{ maxWidth: 440 }}>
        <h1>Panel del negocio</h1>
        <p className="lead">Ingresá con la contraseña de UrbanCuts.</p>
        {panelEnabled() ? (
          <form className="form card" action={loginAction}>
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
