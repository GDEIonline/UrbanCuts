# UrbanCuts · página de reservas

Página real de reservas de UrbanCuts: Next.js + Supabase.

## Qué tiene (paso 1)
- Reserva 24 h: servicio → barbero → día → horario → datos. Nunca hay doble turno: la base de datos lo bloquea.
- Link privado por turno para reprogramar o cancelar (`/turno/...`), y búsqueda por teléfono + código (`/mi-turno`).
- Lista de espera cuando el día está lleno; al liberarse un horario queda un aviso para el negocio.
- Cartón de sellos (`/sellos`): se suma un sello automáticamente al marcar un turno como atendido.
- Galería (fotos desde Supabase Storage, bucket `galeria`), mapa de Google, botón de reseña, Google Calendar.

## Correrla en una compu
```
npm install
npm run dev        # http://localhost:3000
```
Sin claves arranca en **modo demo** (datos en memoria). Para usar la base real, copiá `.env.example` a `.env.local` y completalo.

## Base de datos
Supabase → SQL Editor → pegar y correr, en orden:
1. `supabase/schema.sql`
2. `supabase/002_panel.sql`
3. `supabase/003_barberos.sql`
4. `supabase/004_deshacer_y_borrar.sql`
5. `supabase/005_notificaciones.sql`

## Panel del negocio
Cada barbero puede tener su propia contraseña (la asigna el dueño en Ajustes): ve su agenda, marca Atendido y edita sus horarios y días libres.
Avisos por WhatsApp al barbero: ver `docs/whatsapp.md` (apagado hasta configurarlo).

**Notificaciones en el celular (app instalada):** en el panel, botón "Activar avisos". El barbero recibe las reservas, cancelaciones y reprogramaciones de sus turnos; el dueño recibe todo; nadie recibe aviso de lo que hizo él mismo. Web Push estándar (aes128gcm + VAPID), sin servicios pagos. La clave VAPID se genera sola y se guarda en la tabla `app_secrets`. En iPhone hace falta instalar la app (iOS 16.4+).

`/panel` — entra con la contraseña del secret `ADMIN_PASSWORD` (en Cloudflare). En modo demo la contraseña es `demo`.
Agenda por barbero, Atendido / No vino / Cancelar, turnos a mano, lista de espera, avisos, clientes, caja y ajustes (local, servicios, barberos y horarios, días libres, fotos).

## Próximos pasos
5. Seña con Mercado Pago · 6. Recordatorios WhatsApp/email · 7. Campañas, sorteos y reportes.
