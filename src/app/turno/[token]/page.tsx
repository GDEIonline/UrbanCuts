import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CancelButton } from "@/components/CancelButton";
import { getRepo } from "@/lib/repo";
import { fmtDate, local, money } from "@/lib/time";
import { calendarUrl, mapsUrl } from "@/lib/links";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Mi turno", robots: { index: false } };

const LABEL = { booked: "Confirmado", done: "Atendido", no_show: "No asistió", cancelled: "Cancelado" } as const;

export default async function Turno({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const repo = getRepo();
  const [a, shop] = await Promise.all([repo.getAppointmentByToken(token), repo.getShop()]);
  if (!a) notFound();
  const s = local(a.starts_at), e = local(a.ends_at);
  const editable = a.status === "booked" && new Date(a.starts_at) > new Date();

  return (
    <section className="band">
      <div className="wrap" style={{ maxWidth: 720 }}>
        <h1>Tu turno</h1>
        <p className="lead">Hola {a.client_name.split(" ")[0]}. Desde acá podés reprogramar o cancelar.</p>
        <div className="ticket">
          <small className={a.status === "booked" ? "ok" : "err"}>{LABEL[a.status]}</small>
          <div className="t">{fmtDate(s.date)} · {s.time}</div>
          <div>{a.service_name} con {a.barber_name}</div>
          <small>Código <b>{a.code}</b> · {money(a.price)}{a.deposit_status === "paid" && ` · seña de ${money(a.deposit_amount)} pagada`}</small>
        </div>
        {editable && (
          <>
            <div className="btns" style={{ margin: "16px 0" }}>
              <a className="btn dark" href={`/?reprogramar=${a.manage_token}`}>Reprogramar</a>
              <a className="btn alt" href={calendarUrl({ date: s.date, time: s.time, endTime: e.time, service: a.service_name }, shop)} target="_blank" rel="noopener">Google Calendar</a>
              <a className="btn alt" href={mapsUrl(shop)} target="_blank" rel="noopener">Cómo llegar</a>
            </div>
            <CancelButton token={a.manage_token} />
            <p className="mut" style={{ fontSize: 14 }}>{shop.policy}</p>
          </>
        )}
        {a.status === "cancelled" && <p><Link className="btn" href="/">Reservar otro turno</Link></p>}
      </div>
    </section>
  );
}
