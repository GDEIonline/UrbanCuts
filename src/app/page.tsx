import { BookingFlow } from "@/components/BookingFlow";
import { getRepo } from "@/lib/repo";
import { local } from "@/lib/time";
import { mapsEmbed, mapsUrl } from "@/lib/links";
import { money } from "@/lib/time";
import { whatsappReady } from "@/lib/whatsapp";

export const dynamic = "force-dynamic";

const STYLES = ["Fade bajo", "Crop texturizado", "Buzz cut", "Pompadour", "Barba perfilada", "Mullet moderno"];

export default async function Home({ searchParams }: { searchParams: Promise<{ reprogramar?: string }> }) {
  const repo = getRepo();
  const { reprogramar } = await searchParams;
  const [shop, services, barbers, gallery, appt] = await Promise.all([
    repo.getShop(),
    repo.getServices(),
    repo.getBarbers(),
    repo.listGallery(),
    reprogramar ? repo.getAppointmentByToken(reprogramar) : Promise.resolve(null),
  ]);
  const reschedule = appt && appt.status === "booked" && local(appt.starts_at).date >= local(new Date()).date
    ? { token: appt.manage_token, code: appt.code, serviceId: appt.service_id, barberId: appt.barber_id }
    : undefined;

  return (
    <>
      {repo.mode === "demo" && (
        <div className="note" style={{ borderRadius: 0, textAlign: "center" }}>
          Modo demo: la base de datos todavía no está conectada. Las reservas de prueba se borran al reiniciar.
        </div>
      )}
      <section className="band">
        <div className="wrap">
          <h1>{reschedule ? "Reprogramá tu turno" : "Reservá tu corte"}</h1>
          <p className="lead">Turnos las 24 horas. Elegí servicio, barbero y horario{whatsappReady() ? "; te recordamos por WhatsApp" : ""}.</p>
          <div className="grid2">
            <div className="card">
              <BookingFlow
                shop={shop}
                services={services}
                barbers={barbers.map((b) => ({ id: b.id, name: b.name, days: [...new Set(b.hours.map((h) => h.weekday))].sort() }))}
                reschedule={reschedule}
                remindersOn={whatsappReady()}
              />
            </div>
            <aside className="card info">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo.png" alt={`${shop.name} Barber Shop`} width={700} height={689} className="brand" />
              <h3>{shop.name} barbería</h3>
              <dl>
                {shop.hours_text && <><dt>Horario</dt><dd>{shop.hours_text}</dd></>}
                {shop.address && <><dt>Dirección</dt><dd>{shop.address}</dd></>}
                {shop.instagram && <><dt>Instagram</dt><dd><a href={`https://instagram.com/${shop.instagram}`} target="_blank" rel="noopener">@{shop.instagram}</a></dd></>}
                {shop.whatsapp && <><dt>WhatsApp</dt><dd><a href={`https://wa.me/${shop.whatsapp.replace(/\D/g, "")}`} target="_blank" rel="noopener">{shop.whatsapp}</a></dd></>}
                {shop.email && <><dt>Email</dt><dd>{shop.email}</dd></>}
              </dl>
              <div className="note">
                Juntá {shop.stamps_goal} sellos y ganás: <b>{shop.prize}</b>. <a href="/sellos">Ver mi cartón</a>
                {process.env.MP_ACCESS_TOKEN && shop.deposit_enabled && shop.deposit_amount > 0 && <><br />Seña de {money(shop.deposit_amount)} para asegurar el turno.</>}
              </div>
            </aside>
          </div>
        </div>
      </section>

      <section className="band" style={{ borderTop: "1px solid var(--line)" }}>
        <div className="wrap grid2">
          <div>
            <h2>Cortes de la casa</h2>
            <p className="lead">Algunos trabajos recientes.</p>
            <div className="gal">
              {gallery.length
                ? gallery.map((src) => (
                    <div className="tile" key={src}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={src} alt="Corte realizado en UrbanCuts" loading="lazy" />
                    </div>
                  ))
                : STYLES.map((n) => (
                    <div className="tile" key={n}>
                      <svg viewBox="0 0 100 110" aria-hidden="true">
                        <path d="M20 52c0-28 14-42 30-42s30 14 30 42c0 22-12 46-30 46S20 74 20 52z" fill="#3a3e47" />
                        <path d="M18 50c0-30 14-44 32-44s32 12 32 40c-8-10-20-14-32-14S26 38 18 50z" fill="#d3202e" />
                      </svg>
                      <span>{n}</span>
                    </div>
                  ))}
            </div>
          </div>
          <div>
            <h2>Dónde estamos</h2>
            <p className="lead">{shop.address || "Muy pronto la dirección."}</p>
            <div className="map">
              {shop.address ? (
                <iframe src={mapsEmbed(shop.address)} title="Mapa de UrbanCuts" loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
              ) : (
                <svg viewBox="0 0 400 240" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
                  <g stroke="currentColor" strokeOpacity=".12" strokeWidth="14"><path d="M-10 70H410M-10 170H410M90-10V250M250-10V250M330-10V250" /></g>
                  <path d="M210 150c-18-22-24-30-24-40a24 24 0 0148 0c0 10-6 18-24 40z" fill="#d3202e" />
                  <circle cx="210" cy="110" r="8" fill="#fff" />
                </svg>
              )}
            </div>
            <div className="btns" style={{ marginTop: 12 }}>
              <a className="btn dark" href={mapsUrl(shop)} target="_blank" rel="noopener">Cómo llegar</a>
              <a className="btn alt" href={shop.review_url || mapsUrl(shop)} target="_blank" rel="noopener">Dejar reseña en Google</a>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
