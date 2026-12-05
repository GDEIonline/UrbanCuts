import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { getRepo } from "@/lib/repo";
import { todayLocal } from "@/lib/time";
import { ExceptionsBox, WeekHours } from "@/components/ScheduleParts";
import { saveMyHoursAction } from "../../actions";

export const dynamic = "force-dynamic";

export default async function MisHorarios({ searchParams }: { searchParams: Promise<{ ok?: string; e?: string; conflictos?: string }> }) {
  const s = await requireStaff();
  if (s.role !== "barber") redirect("/panel/ajustes#barberos");
  const sp = await searchParams;
  const repo = getRepo();
  const [barbers, exceptions] = await Promise.all([repo.listAllBarbers(), repo.listExceptionsAdmin(todayLocal())]);
  const me = barbers.find((b) => b.id === s.barberId)!;

  return (
    <>
      {sp.ok === "semana" && <p className="ok">Horario guardado. Ya se ve en la página de reservas.</p>}
      {sp.ok === "dias" && <p className="ok">Día agregado.</p>}
      {sp.conflictos && <p className="err">Ojo: tenés {sp.conflictos} turno(s) reservado(s) ese día fuera del horario nuevo. Hablá con el encargado para reubicarlos.</p>}
      {sp.e && <p className="err">Revisá la fecha y el horario.</p>}
      <div className="cols wide" style={{ alignItems: "start" }}>
        <section className="card">
          <h3>Mi horario semanal</h3>
          <p className="mut" style={{ fontSize: 14 }}>Marcá los días que trabajás y tu horario. Los clientes sólo pueden reservarte dentro de este horario.</p>
          <form className="form" action={saveMyHoursAction} style={{ maxWidth: "none" }}>
            <WeekHours hours={me.hours} />
            <button className="btn dark">Guardar mi horario</button>
          </form>
        </section>
        <section className="card" id="dias">
          <h3>Mis días libres y horarios especiales</h3>
          <p className="mut" style={{ fontSize: 14 }}>Para un día puntual: un franco, un turno médico o un día que entrás más tarde.</p>
          <ExceptionsBox exceptions={exceptions.filter((x) => x.barber_id === s.barberId)} />
        </section>
      </div>
    </>
  );
}
