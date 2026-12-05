-- UrbanCuts · esquema de base de datos (Supabase / Postgres)
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar todo → Run.
-- Se puede correr una sola vez en un proyecto nuevo.

create extension if not exists btree_gist;
create extension if not exists pgcrypto;

-- ---------- Datos del negocio (una sola fila) ----------
create table shop_settings (
  id int primary key default 1 check (id = 1),
  name text not null default 'UrbanCuts',
  address text not null default '',
  hours_text text not null default '',
  instagram text not null default '',
  whatsapp text not null default '',
  email text not null default '',
  domain text not null default 'urbancuts.com.ar',
  policy text not null default 'Si cancelás o reprogramás con más de 24 h, la seña queda a favor para tu próximo turno.',
  review_url text not null default '',
  stamps_goal int not null default 8 check (stamps_goal between 2 and 30),
  prize text not null default 'Corte gratis',
  deposit_enabled boolean not null default true,
  deposit_amount int not null default 3000,
  remind_24h boolean not null default true,
  remind_2h boolean not null default true,
  inactive_days int not null default 45,
  raffle_prize text not null default ''
);
insert into shop_settings (id) values (1);

-- ---------- Servicios y barberos ----------
create table services (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  minutes int not null check (minutes between 10 and 240),
  price int not null check (price >= 0),
  active boolean not null default true,
  sort int not null default 0
);

create table barbers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  active boolean not null default true,
  sort int not null default 0
);

-- Horario semanal (0 = domingo … 6 = sábado). Se pueden cargar dos franjas el mismo día.
create table barber_hours (
  barber_id uuid not null references barbers(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  start_time time not null,
  end_time time not null check (end_time > start_time),
  primary key (barber_id, weekday, start_time)
);

-- Días libres y horarios especiales
create table barber_exceptions (
  id uuid primary key default gen_random_uuid(),
  barber_id uuid not null references barbers(id) on delete cascade,
  date date not null,
  kind text not null check (kind in ('off', 'hours')),
  start_time time,
  end_time time,
  check (kind = 'off' or (start_time is not null and end_time > start_time))
);
create index on barber_exceptions (date);

-- ---------- Clientes ----------
create table clients (
  id uuid primary key default gen_random_uuid(),
  phone text not null unique,
  name text not null,
  email text,
  birthday date,
  remind_channel text not null default 'whatsapp' check (remind_channel in ('whatsapp', 'email')),
  stamps int not null default 0,
  notes text,
  created_at timestamptz not null default now()
);

-- ---------- Turnos ----------
create table appointments (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  manage_token uuid not null unique default gen_random_uuid(),
  barber_id uuid not null references barbers(id),
  service_id uuid not null references services(id),
  client_id uuid not null references clients(id),
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  status text not null default 'booked' check (status in ('booked', 'done', 'no_show', 'cancelled')),
  source text not null default 'web' check (source in ('web', 'manual')),
  price int not null default 0,
  deposit_status text not null default 'none' check (deposit_status in ('none', 'pending', 'paid', 'refunded')),
  deposit_amount int not null default 0,
  payment_id text,
  reminded_24h_at timestamptz,
  reminded_2h_at timestamptz,
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  done_at timestamptz,
  -- Regla de oro: un barbero nunca puede tener dos turnos superpuestos.
  constraint no_double_booking exclude using gist (
    barber_id with =,
    tstzrange(starts_at, ends_at) with &&
  ) where (status <> 'cancelled')
);
create index on appointments (starts_at);
create index on appointments (client_id);

-- Sello automático: al marcar un turno como atendido, suma un sello al cliente.
create function add_stamp_on_done() returns trigger language plpgsql as $$
begin
  if new.status = 'done' and old.status is distinct from 'done' then
    update clients set stamps = stamps + 1 where id = new.client_id;
    new.done_at := now();
  end if;
  if new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    new.cancelled_at := now();
  end if;
  return new;
end $$;
create trigger appointments_status before update on appointments
  for each row execute function add_stamp_on_done();

-- ---------- Lista de espera ----------
create table waitlist (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  barber_id uuid references barbers(id) on delete cascade, -- null = cualquiera
  service_id uuid references services(id),
  name text not null,
  phone text not null,
  notified_at timestamptz,
  created_at timestamptz not null default now()
);
create index on waitlist (date);

-- ---------- Caja, campañas, sorteos, avisos ----------
create table expenses (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  description text not null,
  amount int not null check (amount >= 0),
  created_at timestamptz not null default now()
);

create table campaigns (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  segment text not null,
  message text not null,
  created_at timestamptz not null default now()
);

create table raffles (
  id uuid primary key default gen_random_uuid(),
  month text not null,           -- '2026-12'
  prize text not null,
  winner_client_id uuid references clients(id),
  participants int not null default 0,
  created_at timestamptz not null default now()
);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  kind text not null,            -- booking | cancel | reschedule | waitlist | stamps
  text text not null,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------- Seguridad ----------
-- Todo bloqueado por defecto. El público sólo puede LEER lo que se muestra en la página.
-- Las reservas se escriben desde el servidor de la página (clave secreta), nunca desde el navegador.
alter table shop_settings enable row level security;
alter table services enable row level security;
alter table barbers enable row level security;
alter table barber_hours enable row level security;
alter table barber_exceptions enable row level security;
alter table clients enable row level security;
alter table appointments enable row level security;
alter table waitlist enable row level security;
alter table expenses enable row level security;
alter table campaigns enable row level security;
alter table raffles enable row level security;
alter table notifications enable row level security;

create policy "lectura publica" on shop_settings for select using (true);
create policy "lectura publica" on services for select using (active);
create policy "lectura publica" on barbers for select using (active);
create policy "lectura publica" on barber_hours for select using (true);
create policy "lectura publica" on barber_exceptions for select using (true);

-- ---------- Fotos de la galería ----------
-- Bucket público "galeria": subí las fotos desde Supabase → Storage y aparecen en la página.
insert into storage.buckets (id, name, public) values ('galeria', 'galeria', true)
  on conflict (id) do nothing;

-- ---------- Datos iniciales (editalos después) ----------
insert into services (name, minutes, price, sort) values
  ('Corte', 30, 12000, 1),
  ('Corte + barba', 60, 16000, 2),
  ('Barba', 30, 7000, 3),
  ('Corte niño', 30, 10000, 4);

with b as (
  insert into barbers (name, sort) values ('Barbero 1', 1), ('Barbero 2', 2) returning id
)
insert into barber_hours (barber_id, weekday, start_time, end_time)
select b.id, d, '10:00', '20:00' from b, generate_series(2, 6) d;
