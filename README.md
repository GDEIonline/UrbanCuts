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
Supabase → SQL Editor → pegar `supabase/schema.sql` → Run.

## Próximos pasos
2. Conectar Supabase · 3. Publicar (hosting + urbancuts.com.ar) · 4. Panel del negocio con login ·
5. Seña con Mercado Pago · 6. Recordatorios WhatsApp/email · 7. Campañas, sorteos y reportes.
