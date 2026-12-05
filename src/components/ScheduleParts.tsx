import { DOW_LONG, fmtDate, todayLocal } from "@/lib/time";
import type { WeeklyHours } from "@/lib/types";
import type { ExceptionAdmin } from "@/lib/repo/types";
import { addExceptionAction, deleteExceptionAction } from "@/app/panel/actions";

const WEEK = [1, 2, 3, 4, 5, 6, 0];

/** Grilla de días de la semana con entrada y salida (va dentro de un <form>). */
export function WeekHours({ hours }: { hours: WeeklyHours[] }) {
  return (
    <div className="week">
      {WEEK.map((d) => {
        const h = hours.find((x) => x.weekday === d);
        return (
          <div key={d} style={{ display: "contents" }}>
            <label className="ck"><input type="checkbox" name={`on_${d}`} defaultChecked={!!h} />{DOW_LONG[d].slice(0, 3)}</label>
            <input type="time" name={`start_${d}`} defaultValue={h?.start ?? "10:00"} aria-label={`${DOW_LONG[d]} entra`} />
            <input type="time" name={`end_${d}`} defaultValue={h?.end ?? "20:00"} aria-label={`${DOW_LONG[d]} sale`} />
          </div>
        );
      })}
    </div>
  );
}

/** Alta y lista de días libres / horarios especiales. Si no hay lista de barberos, es para el barbero logueado. */
export function ExceptionsBox({ exceptions, barbers }: { exceptions: ExceptionAdmin[]; barbers?: { id: string; name: string; active: boolean }[] }) {
  const bname = (id: string) => barbers?.find((b) => b.id === id)?.name;
  return (
    <>
      <form className="form" action={addExceptionAction}>
        <div className="row">
          {barbers && <label>Barbero<select name="barber">{barbers.filter((b) => b.active).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>}
          <label>Fecha<input name="date" type="date" min={todayLocal()} required /></label>
        </div>
        <label>Tipo<select name="kind"><option value="off">Día libre</option><option value="hours">Horario especial</option></select></label>
        <div className="row">
          <label>Desde (horario especial)<input name="start" type="time" defaultValue="10:00" /></label>
          <label>Hasta<input name="end" type="time" defaultValue="18:00" /></label>
        </div>
        <button className="btn dark sm">Agregar</button>
      </form>
      {exceptions.length > 0 ? (
        <table className="tbl" style={{ marginTop: 12 }}><tbody>
          {exceptions.map((x) => (
            <tr key={x.id}>
              <td>{bname(x.barber_id) && <>{bname(x.barber_id)}<br /></>}<small>{fmtDate(x.date)} · {x.kind === "off" ? "día libre" : `${x.start}–${x.end}`}</small></td>
              <td style={{ width: 1 }}><form action={deleteExceptionAction}><input type="hidden" name="id" value={x.id} /><button className="btn alt sm" aria-label="Borrar">×</button></form></td>
            </tr>
          ))}
        </tbody></table>
      ) : <p className="mut" style={{ fontSize: 14 }}>No hay días libres ni horarios especiales cargados.</p>}
    </>
  );
}
