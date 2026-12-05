-- UrbanCuts · deshacer "Atendido", borrar turnos y borrar clientes
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar todo → Run. Se puede correr más de una vez.

-- Sellos: suma al marcar Atendido y ahora también RESTA si se deshace.
create or replace function add_stamp_on_done() returns trigger language plpgsql as $$
begin
  if new.status = 'done' and old.status is distinct from 'done' then
    update clients set stamps = stamps + 1 where id = new.client_id;
    new.done_at := now();
  elsif old.status = 'done' and new.status <> 'done' then
    update clients set stamps = greatest(stamps - 1, 0) where id = new.client_id;
    new.done_at := null;
  end if;
  if new.status = 'cancelled' and old.status is distinct from 'cancelled' then
    new.cancelled_at := now();
  elsif new.status <> 'cancelled' then
    new.cancelled_at := null;
  end if;
  return new;
end $$;

-- Al borrar un turno que estaba atendido, se descuenta su sello.
create or replace function remove_stamp_on_delete() returns trigger language plpgsql as $$
begin
  if old.status = 'done' then
    update clients set stamps = greatest(stamps - 1, 0) where id = old.client_id;
  end if;
  return old;
end $$;
drop trigger if exists appointments_delete on appointments;
create trigger appointments_delete after delete on appointments
  for each row execute function remove_stamp_on_delete();

-- Borra un cliente con todo lo suyo (turnos, lista de espera), en un solo paso.
create or replace function delete_client(p_id uuid) returns void
language sql security definer set search_path = public as $$
  update raffles set winner_client_id = null where winner_client_id = p_id;
  delete from waitlist where phone = (select phone from clients where id = p_id);
  delete from appointments where client_id = p_id;
  delete from clients where id = p_id;
$$;
-- Sólo el servidor de la página puede usarla, nunca el público.
revoke execute on function delete_client(uuid) from public, anon, authenticated;
