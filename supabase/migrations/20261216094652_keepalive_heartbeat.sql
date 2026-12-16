-- Heartbeat agar proyek Free tidak di-pause karena tidak ada aktivitas database.
-- Dipanggil terjadwal oleh GitHub Actions (.github/workflows/keepalive.yml).
create table private.keepalive (
  id smallint primary key default 1 check (id = 1),
  last_ping timestamptz not null default now(),
  ping_count bigint not null default 0,
  source text
);
alter table private.keepalive enable row level security;

create or replace function public.keepalive(p_source text default null)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  insert into private.keepalive as k (id, last_ping, ping_count, source)
  values (1, now(), 1, left(p_source, 40))
  on conflict (id) do update
    set last_ping = now(), ping_count = k.ping_count + 1, source = left(excluded.source, 40)
  returning jsonb_build_object('ok', true, 'last_ping', last_ping, 'ping_count', ping_count);
$$;

comment on function public.keepalive(text) is 'Heartbeat keep-alive: hanya memperbarui satu baris di private.keepalive.';
revoke all on function public.keepalive(text) from public;
grant execute on function public.keepalive(text) to anon, authenticated;
