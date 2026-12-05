import { requireAdmin } from "@/lib/auth";
import { getRepo } from "@/lib/repo";
import { DOW_LONG, fmtDate, money, todayLocal } from "@/lib/time";
import type { BarberAdmin } from "@/lib/repo/types";
import {
  addExceptionAction, deleteExceptionAction, deletePhotoAction, saveBarberAction,
  saveServiceAction, saveShopAction, uploadPhotosAction,
} from "../../actions";

export const dynamic = "force-dynamic";

const OK: Record<string, string> = { local: "Datos del local guardados.", servicios: "Servicio guardado.", barberos: "Barbero guardado.", dias: "Día agregado.", fotos: "Fotos subidas." };
const ERR: Record<string, string> = { servicio: "Revisá el servicio (duración entre 10 y 240 min).", barbero: "Falta el nombre del barbero.", dia: "Revisá la fecha y el horario." };
const WEEK = [1, 2, 3, 4, 5, 6, 0];

function BarberForm({ b, sort }: { b?: BarberAdmin; sort: number }) {
  return (
    <form className="form" action={saveBarberAction} style={{ maxWidth: "none" }}>
      {b && <input type="hidden" name="id" value={b.id} />}
      <div className="row">
        <label>Nombre<input name="name" defaultValue={b?.name} required /></label>
        <label>Orden<input name="sort" type="number" defaultValue={b?.sort ?? sort} min={0} /></label>
      </div>
      <label className="ck"><input type="checkbox" name="active" defaultChecked={b?.active ?? true} />Activo (aparece en la página de reservas)</label>
      <div className="week">
        {WEEK.map((d) => {
          const h = b?.hours.find((x) => x.weekday === d);
          return (
            <div key={d} style={{ display: "contents" }}>
              <label className="ck"><input type="checkbox" name={`on_${d}`} defaultChecked={!!h} />{DOW_LONG[d].slice(0, 3)}</label>
              <input type="time" name={`start_${d}`} defaultValue={h?.start ?? "10:00"} aria-label={`${DOW_LONG[d]} entra`} />
              <input type="time" name={`end_${d}`} defaultValue={h?.end ?? "20:00"} aria-label={`${DOW_LONG[d]} sale`} />
            </div>
          );
        })}
      </div>
      <button className="btn dark sm">{b ? "Guardar" : "Agregar barbero"}</button>
    </form>
  );
}

export default async function Ajustes({ searchParams }: { searchParams: Promise<{ ok?: string; e?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const repo = getRepo();
  const [shop, services, barbers, exceptions, photos] = await Promise.all([
    repo.getShop(), repo.listAllServices(), repo.listAllBarbers(), repo.listExceptionsAdmin(todayLocal()), repo.listGallery(),
  ]);
  const bname = (id: string) => barbers.find((b) => b.id === id)?.name ?? "—";

  return (
    <>
      {sp.ok && <p className="ok">{OK[sp.ok] ?? "Guardado."}</p>}
      {sp.e && <p className="err">{ERR[sp.e] ?? "No se pudo guardar."}</p>}
      <div className="cols wide" style={{ alignItems: "start" }}>
        <section className="card" id="local">
          <h3>Datos del local</h3>
          <p className="mut" style={{ fontSize: 14 }}>Se muestran en la página de reservas.</p>
          <form className="form" action={saveShopAction}>
            <label>Nombre<input name="name" defaultValue={shop.name} required /></label>
            <label>Dirección<input name="address" defaultValue={shop.address} placeholder="Calle 123, Barrio, Ciudad" /></label>
            <label>Horario visible<input name="hours_text" defaultValue={shop.hours_text} placeholder="Mar a sáb · 10 a 20 h" /></label>
            <div className="row">
              <label>Instagram<input name="instagram" defaultValue={shop.instagram} placeholder="urbancuts" /></label>
              <label>WhatsApp<input name="whatsapp" defaultValue={shop.whatsapp} placeholder="11 5555 5555" /></label>
            </div>
            <label>Email<input name="email" type="email" defaultValue={shop.email} /></label>
            <label>Link para dejar reseña en Google<input name="review_url" type="url" defaultValue={shop.review_url} placeholder="https://g.page/r/..." /></label>
            <label>Política de cancelación<textarea name="policy" rows={3} defaultValue={shop.policy} /></label>
            <div className="row">
              <label>Sellos para el premio<input name="stamps_goal" type="number" min={2} max={30} defaultValue={shop.stamps_goal} /></label>
              <label>Premio<input name="prize" defaultValue={shop.prize} /></label>
            </div>
            <label className="ck"><input type="checkbox" name="remind_24h" defaultChecked={shop.remind_24h} />Recordatorio 24 h antes</label>
            <label className="ck"><input type="checkbox" name="remind_2h" defaultChecked={shop.remind_2h} />Recordatorio 2 h antes</label>
            <button className="btn dark">Guardar datos del local</button>
          </form>
        </section>

        <section className="card" id="servicios">
          <h3>Servicios y precios</h3>
          {services.map((s) => (
            <form key={s.id} className="form" action={saveServiceAction} style={{ padding: "10px 0", borderBottom: "1px solid var(--line)" }}>
              <input type="hidden" name="id" value={s.id} />
              <div className="row">
                <label>Servicio<input name="name" defaultValue={s.name} required /></label>
                <label>Minutos<input name="minutes" type="number" min={10} max={240} step={5} defaultValue={s.minutes} /></label>
              </div>
              <div className="row">
                <label>Precio<input name="price" type="number" min={0} defaultValue={s.price} /></label>
                <label>Orden<input name="sort" type="number" min={0} defaultValue={s.sort} /></label>
              </div>
              <div className="inline" style={{ justifyContent: "space-between" }}>
                <label className="ck" style={{ flex: "none" }}><input type="checkbox" name="active" defaultChecked={s.active} />Visible</label>
                <button className="btn alt sm">Guardar · {money(s.price)}</button>
              </div>
            </form>
          ))}
          <h3 style={{ marginTop: 18 }}>Nuevo servicio</h3>
          <form className="form" action={saveServiceAction}>
            <div className="row">
              <label>Servicio<input name="name" required /></label>
              <label>Minutos<input name="minutes" type="number" min={10} max={240} step={5} defaultValue={30} /></label>
            </div>
            <div className="row">
              <label>Precio<input name="price" type="number" min={0} required /></label>
              <label>Orden<input name="sort" type="number" min={0} defaultValue={services.length + 1} /></label>
            </div>
            <input type="hidden" name="active" value="on" />
            <button className="btn dark sm">Agregar servicio</button>
          </form>
        </section>

        <section className="card" id="barberos">
          <h3>Barberos y horarios</h3>
          <p className="mut" style={{ fontSize: 14 }}>Marcá los días que trabaja cada uno y su horario de entrada y salida.</p>
          {barbers.map((b) => <div key={b.id} style={{ padding: "12px 0", borderBottom: "1px solid var(--line)" }}><BarberForm b={b} sort={b.sort} /></div>)}
          <h3 style={{ marginTop: 18 }}>Nuevo barbero</h3>
          <BarberForm sort={barbers.length + 1} />
        </section>

        <section className="card" id="dias">
          <h3>Días libres y horarios especiales</h3>
          <form className="form" action={addExceptionAction}>
            <div className="row">
              <label>Barbero<select name="barber">{barbers.filter((b) => b.active).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
              <label>Fecha<input name="date" type="date" min={todayLocal()} required /></label>
            </div>
            <label>Tipo<select name="kind"><option value="off">Día libre</option><option value="hours">Horario especial</option></select></label>
            <div className="row">
              <label>Desde (horario especial)<input name="start" type="time" defaultValue="10:00" /></label>
              <label>Hasta<input name="end" type="time" defaultValue="18:00" /></label>
            </div>
            <button className="btn dark sm">Agregar</button>
          </form>
          {exceptions.length > 0 && (
            <table className="tbl" style={{ marginTop: 12 }}><tbody>
              {exceptions.map((x) => (
                <tr key={x.id}>
                  <td>{bname(x.barber_id)}<br /><small>{fmtDate(x.date)} · {x.kind === "off" ? "día libre" : `${x.start}–${x.end}`}</small></td>
                  <td style={{ width: 1 }}><form action={deleteExceptionAction}><input type="hidden" name="id" value={x.id} /><button className="btn alt sm" aria-label="Borrar">×</button></form></td>
                </tr>
              ))}
            </tbody></table>
          )}
        </section>

        <section className="card" id="fotos">
          <h3>Galería de cortes</h3>
          <p className="mut" style={{ fontSize: 14 }}>JPG, PNG o WebP de hasta 5 MB. Se ven en la página de reservas, la más nueva primero.</p>
          <form className="form" action={uploadPhotosAction}>
            <label>Elegir fotos<input type="file" name="photos" accept="image/jpeg,image/png,image/webp" multiple required /></label>
            <button className="btn dark sm">Subir fotos</button>
          </form>
          {photos.length > 0 && (
            <div className="thumbs" style={{ marginTop: 12 }}>
              {photos.map((p) => (
                <figure key={p}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p} alt="Foto de la galería" loading="lazy" />
                  <form action={deletePhotoAction}><input type="hidden" name="url" value={p} /><button className="btn sm" aria-label="Borrar foto">×</button></form>
                </figure>
              ))}
            </div>
          )}
        </section>
      </div>
    </>
  );
}
