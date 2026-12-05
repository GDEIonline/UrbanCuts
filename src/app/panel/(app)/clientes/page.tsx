import { requireAdmin } from "@/lib/auth";
import { getRepo } from "@/lib/repo";
import { MONTHS, fmtDate, local, todayLocal } from "@/lib/time";
import { waLink } from "@/lib/links";
import { deleteClientAction, redeemAction } from "../../actions";

export const dynamic = "force-dynamic";

const INACTIVE_DAYS = 45;
const daysSince = (iso: string) => Math.floor((Date.now() - new Date(iso).getTime()) / 864e5);

export default async function Clientes({ searchParams }: { searchParams: Promise<{ q?: string; ok?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().toLowerCase();
  const repo = getRepo();
  const [all, shop] = await Promise.all([repo.listClients(), repo.getShop()]);
  const month = todayLocal().slice(5, 7);
  const bdays = all.filter((c) => c.birthday?.slice(5, 7) === month).sort((a, b) => a.birthday!.localeCompare(b.birthday!));
  const prizes = all.filter((c) => c.stamps >= shop.stamps_goal);
  const gone = all.filter((c) => c.last_visit && daysSince(c.last_visit) > INACTIVE_DAYS && !c.next_visit);
  const list = q ? all.filter((c) => c.name.toLowerCase().includes(q) || c.phone.includes(q.replace(/\D/g, "") || "~")) : all;

  return (
    <>
      {sp.ok === "borrado" && <p className="ok">Cliente borrado junto con sus turnos.</p>}
      <div className="kpis">
        <div className="card kpi"><small>Clientes</small><b>{all.length}</b></div>
        <div className="card kpi"><small>Cumplen este mes</small><b>{bdays.length}</b><small>{bdays.map((c) => `${c.name.split(" ")[0]} (${c.birthday!.slice(8)})`).join(", ")}</small></div>
        <div className="card kpi"><small>Premio para canjear</small><b>{prizes.length}</b><small>{prizes.map((c) => c.name.split(" ")[0]).join(", ")}</small></div>
        <div className="card kpi"><small>Dejaron de venir (+{INACTIVE_DAYS} días)</small><b>{gone.length}</b></div>
      </div>

      <form className="inline" style={{ maxWidth: 480, marginBottom: 12 }}>
        <label>Buscar<input name="q" defaultValue={q} placeholder="Nombre o teléfono" /></label>
        <button className="btn alt sm">Buscar</button>
      </form>

      <div className="card">
        {list.length ? (
          <table className="tbl stack">
            <thead><tr><th>Cliente</th><th>Teléfono</th><th>Última visita</th><th className="num">Visitas</th><th>Próximo turno</th><th>Cumpleaños</th><th>Sellos</th><th></th></tr></thead>
            <tbody>
              {list.map((c) => {
                const ds = c.last_visit ? daysSince(c.last_visit) : null;
                return (
                  <tr key={c.id}>
                    <td data-l="Cliente"><b>{c.name}</b>{c.email && <><br /><small>{c.email}</small></>}</td>
                    <td data-l="Teléfono">{c.phone}</td>
                    <td data-l="Última visita">{c.last_visit ? <>{fmtDate(local(c.last_visit).date)} <small>(hace {ds} d)</small>{ds! > INACTIVE_DAYS && !c.next_visit && <> <span className="pill r">dejó de venir</span></>}</> : "—"}</td>
                    <td data-l="Visitas" className="num">{c.visits}</td>
                    <td data-l="Próximo turno">{c.next_visit ? `${fmtDate(local(c.next_visit).date)} ${local(c.next_visit).time}` : "—"}</td>
                    <td data-l="Cumpleaños">{c.birthday ? `${Number(c.birthday.slice(8))} ${MONTHS[Number(c.birthday.slice(5, 7)) - 1]}` : "—"}</td>
                    <td data-l="Sellos">{c.stamps}/{shop.stamps_goal}</td>
                    <td>
                      <div className="btns">
                        <a className="btn alt sm" href={waLink(c.phone, `Hola ${c.name.split(" ")[0]}!`)} target="_blank" rel="noopener">WhatsApp</a>
                        {c.stamps >= shop.stamps_goal && (
                          <form action={redeemAction}><input type="hidden" name="id" value={c.id} /><button className="btn sm">Canjear premio</button></form>
                        )}
                        <details className="del">
                          <summary className="btn alt sm">Borrar</summary>
                          <div className="note" style={{ marginTop: 6 }}>
                            Se borra {c.name} con {c.visits + (c.next_visit ? 1 : 0) > 0 ? "todos sus turnos (también salen de la caja)" : "sus datos"}. No se puede deshacer.
                            <form action={deleteClientAction} style={{ marginTop: 6 }}><input type="hidden" name="id" value={c.id} /><button className="btn sm">Sí, borrar cliente</button></form>
                          </div>
                        </details>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : <p className="mut" style={{ margin: 0 }}>{q ? "No hay clientes con esa búsqueda." : "Todavía no hay clientes. Se agregan solos con cada reserva."}</p>}
      </div>
    </>
  );
}
