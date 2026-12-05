-- UrbanCuts · paso 4: panel del negocio
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar todo → Run. Se corre una sola vez.

-- Resumen por cliente: cantidad de visitas atendidas, última visita y próximo turno.
create or replace view client_stats with (security_invoker = true) as
select
  c.*,
  coalesce(v.visits, 0)::int as visits,
  v.last_visit,
  n.next_visit
from clients c
left join (
  select client_id, count(*) as visits, max(starts_at) as last_visit
  from appointments where status = 'done' group by client_id
) v on v.client_id = c.id
left join (
  select client_id, min(starts_at) as next_visit
  from appointments where status = 'booked' and starts_at > now() group by client_id
) n on n.client_id = c.id;

-- La vista respeta los permisos de la tabla clients (bloqueada al público).
revoke all on client_stats from anon, authenticated;
