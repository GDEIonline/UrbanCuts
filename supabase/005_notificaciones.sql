-- UrbanCuts · notificaciones en el celular (app instalada) para el dueño y los barberos
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar todo → Run. Se puede correr más de una vez.

-- Claves internas de la página (por ejemplo, la clave para firmar las notificaciones).
-- La página las genera sola la primera vez. Nadie del público puede leerlas.
create table if not exists app_secrets (
  key text primary key,
  value text not null,
  created_at timestamptz not null default now()
);
alter table app_secrets enable row level security;
revoke all on app_secrets from anon, authenticated;

-- Cada celular o computadora que activó las notificaciones.
create table if not exists push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  endpoint text not null unique,          -- dirección del servicio de avisos de ese navegador
  p256dh text not null,
  auth text not null,
  role text not null check (role in ('admin', 'barber')),
  barber_id uuid references barbers(id) on delete cascade,
  device text,
  created_at timestamptz not null default now(),
  last_sent_at timestamptz,
  check (role = 'admin' or barber_id is not null)
);
create index if not exists push_subscriptions_barber on push_subscriptions (barber_id);
alter table push_subscriptions enable row level security;
revoke all on push_subscriptions from anon, authenticated;
