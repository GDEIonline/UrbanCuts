-- UrbanCuts · acceso por barbero y avisos por WhatsApp
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar todo → Run. Se corre una sola vez.

-- Contraseña de cada barbero (se guarda sólo el hash, nunca la contraseña).
alter table barbers add column if not exists access_hash text;
-- Si el barbero quiere recibir avisos por WhatsApp (su número va en la columna phone).
alter table barbers add column if not exists notify_whatsapp boolean not null default true;

-- La lectura pública de barberos no debe exponer teléfono ni hash:
-- la página sólo lee id y nombre desde el servidor, y el público no tiene acceso a estas columnas.
revoke select on barbers from anon, authenticated;
grant select (id, name, active, sort) on barbers to anon, authenticated;

-- Registro de cada WhatsApp enviado (o que falló), para revisar si algo no llega.
create table if not exists whatsapp_log (
  id uuid primary key default gen_random_uuid(),
  to_phone text not null,
  template text not null,
  status text not null check (status in ('sent', 'error', 'skipped')),
  error text,
  created_at timestamptz not null default now()
);
alter table whatsapp_log enable row level security;
