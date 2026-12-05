import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { getRepo } from "@/lib/repo";
import { MONTHS, addDays, fmtDate, money, toInstant, todayLocal } from "@/lib/time";
import { addExpenseAction, deleteExpenseAction } from "../../actions";

export const dynamic = "force-dynamic";

const shiftMonth = (m: string, n: number) => {
  const [y, mo] = m.split("-").map(Number);
  const d = new Date(Date.UTC(y, mo - 1 + n, 1));
  return d.toISOString().slice(0, 7);
};

export default async function Caja({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(sp.m ?? "") ? sp.m! : todayLocal().slice(0, 7);
  const first = `${month}-01`, last = addDays(`${shiftMonth(month, 1)}-01`, -1);
  const repo = getRepo();
  const [appts, expenses, barbers] = await Promise.all([
    repo.listAppointments(toInstant(first, "00:00").toISOString(), toInstant(addDays(last, 1), "00:00").toISOString()),
    repo.listExpenses(first, last),
    repo.listAllBarbers(),
  ]);
  const done = appts.filter((a) => a.status === "done");
  const income = done.reduce((s, a) => s + a.price, 0);
  const spent = expenses.reduce((s, e) => s + e.amount, 0);
  const noShows = appts.filter((a) => a.status === "no_show");
  const per = barbers
    .map((b) => ({ b, n: done.filter((a) => a.barber_id === b.id).length, v: done.filter((a) => a.barber_id === b.id).reduce((s, a) => s + a.price, 0) }))
    .filter((x) => x.n > 0 || x.b.active);
  const max = Math.max(1, ...per.map((x) => x.v));
  const label = `${MONTHS[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`;

  return (
    <>
      <div className="btns" style={{ alignItems: "center", marginBottom: 14 }}>
        <Link className="btn alt sm" href={`/panel/caja?m=${shiftMonth(month, -1)}`} aria-label="Mes anterior">‹</Link>
        <b style={{ minWidth: 90, textAlign: "center" }}>{label}</b>
        <Link className="btn alt sm" href={`/panel/caja?m=${shiftMonth(month, 1)}`} aria-label="Mes siguiente">›</Link>
      </div>

      <div className="kpis">
        <div className="card kpi"><small>Ingresos (turnos atendidos)</small><b>{money(income)}</b><small>{done.length} turnos</small></div>
        <div className="card kpi"><small>Gastos</small><b>{money(spent)}</b><small>{expenses.length} cargados</small></div>
        <div className="card kpi"><small>Resultado del mes</small><b style={{ color: income - spent >= 0 ? "var(--ok)" : "var(--red)" }}>{money(income - spent)}</b></div>
        <div className="card kpi"><small>Perdido por ausencias</small><b>{money(noShows.reduce((s, a) => s + a.price, 0))}</b><small>{noShows.length} no vinieron</small></div>
      </div>

      <div className="grid2">
        <div className="card">
          <h3>Lo que generó cada barbero</h3>
          {per.map((x) => (
            <div key={x.b.id} className="brow"><b>{x.b.name}</b><div className="bar"><span style={{ width: `${(x.v / max) * 100}%` }} /></div><span className="num">{money(x.v)} · {x.n}</span></div>
          ))}
          <h3 style={{ marginTop: 22 }}>Gastos de {label}</h3>
          {expenses.length ? (
            <table className="tbl"><tbody>
              {expenses.map((e) => (
                <tr key={e.id}>
                  <td>{e.description}<br /><small>{fmtDate(e.date)}</small></td>
                  <td className="num">{money(e.amount)}</td>
                  <td style={{ width: 1 }}><form action={deleteExpenseAction}><input type="hidden" name="id" value={e.id} /><button className="btn alt sm" aria-label={`Borrar ${e.description}`}>×</button></form></td>
                </tr>
              ))}
            </tbody></table>
          ) : <small>Sin gastos cargados este mes.</small>}
        </div>
        <div className="card">
          <h3>Cargar gasto</h3>
          <form className="form" action={addExpenseAction}>
            <label>Concepto<input name="description" required placeholder="Ej.: productos, alquiler, luz" /></label>
            <div className="row">
              <label>Monto<input name="amount" type="number" min={1} step={1} required inputMode="numeric" /></label>
              <label>Fecha<input name="date" type="date" defaultValue={month === todayLocal().slice(0, 7) ? todayLocal() : first} required /></label>
            </div>
            <button className="btn dark">Guardar gasto</button>
          </form>
          <p className="mut" style={{ fontSize: 14 }}>Los ingresos se calculan solos con los turnos marcados como “Atendido”, al precio del servicio.</p>
        </div>
      </div>
    </>
  );
}
