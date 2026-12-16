-- =====================================================================
-- Pemantauan status perangkat lewat agen di jaringan lokal
-- =====================================================================
-- Token agen (yang disimpan hanya hash SHA-256; token asli ditampilkan sekali saat dibuat)
create table public.agent_tokens (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  token_hint text,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
create index agent_tokens_org_idx on public.agent_tokens (organization_id);
create index agent_tokens_user_idx on public.agent_tokens (created_by);
create trigger trg_agent_tokens_org before insert on public.agent_tokens for each row execute function private.fill_org_current();
-- (tidak diaudit ke change_logs agar hash token tidak ikut tersalin ke log yang bisa dibaca anggota)

alter table public.agent_tokens enable row level security;
create policy "agent_tokens: admin lihat" on public.agent_tokens for select to authenticated using (organization_id = (select private.current_org_id()) and (select private.is_admin()));
create policy "agent_tokens: admin tambah" on public.agent_tokens for insert to authenticated with check (organization_id = (select private.current_org_id()) and (select private.is_admin()));
create policy "agent_tokens: admin ubah" on public.agent_tokens for update to authenticated using (organization_id = (select private.current_org_id()) and (select private.is_admin())) with check (organization_id = (select private.current_org_id()));
create policy "agent_tokens: admin hapus" on public.agent_tokens for delete to authenticated using (organization_id = (select private.current_org_id()) and (select private.is_admin()));
revoke all on public.agent_tokens from anon;
-- hash tidak boleh dibaca kembali oleh klien: hak SELECT per kolom (tanpa token_hash)
revoke select on public.agent_tokens from authenticated;
grant select (id, organization_id, name, token_hint, created_by, created_at, last_used_at, revoked_at) on public.agent_tokens to authenticated;

-- Status pemantauan terkini per perangkat (dipisah dari tabel devices agar laporan berkala
-- tidak memenuhi log audit dan tidak mengganggu form yang sedang diedit)
create table public.device_monitor (
  device_id uuid primary key references public.devices (id) on delete cascade,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  enabled boolean not null default true,
  online boolean,
  rtt_ms numeric(8,2),
  last_check_at timestamptz,
  last_seen_at timestamptz,
  agent_id uuid references public.agent_tokens (id) on delete set null
);
create index device_monitor_org_idx on public.device_monitor (organization_id);
create index device_monitor_agent_idx on public.device_monitor (agent_id);
create trigger trg_device_monitor_org before insert or update of device_id, organization_id on public.device_monitor
  for each row execute function private.fill_org_from_device();

-- Riwayat perubahan online/offline (hanya saat status berubah)
create table public.device_status_events (
  id bigint generated always as identity primary key,
  organization_id uuid not null references public.organizations (id) on delete cascade,
  device_id uuid not null references public.devices (id) on delete cascade,
  online boolean not null,
  at timestamptz not null default now()
);
create index device_status_events_dev_idx on public.device_status_events (device_id, at desc);
create index device_status_events_org_idx on public.device_status_events (organization_id, at desc);

create or replace function private.record_status_change()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.online is not null and (tg_op = 'INSERT' or new.online is distinct from old.online) then
    insert into public.device_status_events (organization_id, device_id, online) values (new.organization_id, new.device_id, new.online);
  end if;
  return new;
end $$;
create trigger trg_device_monitor_events after insert or update of online on public.device_monitor
  for each row execute function private.record_status_change();

alter table public.device_monitor enable row level security;
create policy "device_monitor: lihat" on public.device_monitor for select to authenticated using (organization_id = (select private.current_org_id()));
create policy "device_monitor: tambah" on public.device_monitor for insert to authenticated with check (organization_id = (select private.current_org_id()) and (select private.can_write()));
create policy "device_monitor: ubah" on public.device_monitor for update to authenticated using (organization_id = (select private.current_org_id()) and (select private.can_write())) with check (organization_id = (select private.current_org_id()));
revoke all on public.device_monitor from anon;
-- pengguna hanya boleh mengatur on/off pemantauan; status online hanya ditulis agen (service role)
revoke insert, update on public.device_monitor from authenticated;
grant insert (device_id, enabled), update (enabled) on public.device_monitor to authenticated;

alter table public.device_status_events enable row level security;
create policy "device_status_events: lihat" on public.device_status_events for select to authenticated using (organization_id = (select private.current_org_id()));
revoke all on public.device_status_events from anon;
revoke insert, update, delete on public.device_status_events from authenticated;

alter publication supabase_realtime add table public.device_monitor;
