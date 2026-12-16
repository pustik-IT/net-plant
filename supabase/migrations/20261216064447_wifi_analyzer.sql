-- =====================================================================
-- WiFi Analyzer: SSID milik organisasi + hasil scan lapangan
-- =====================================================================
create or replace function private.fill_org_current()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.organization_id is null then
    new.organization_id := private.current_org_id();
  end if;
  return new;
end $$;

-- SSID yang dipancarkan AP organisasi (dipakai untuk mengenali jaringan sendiri saat scan)
create table public.ssids (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 32),
  security text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index ssids_name_uniq on public.ssids (organization_id, name);
create trigger trg_ssids_org before insert on public.ssids for each row execute function private.fill_org_current();
create trigger trg_ssids_updated before update on public.ssids for each row execute function private.set_updated_at();
create trigger trg_audit_ssids after insert or update or delete on public.ssids for each row execute function private.audit_change();

-- Satu sesi scan di satu titik/lokasi
create table public.wifi_scans (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  floor_id uuid references public.floors (id) on delete set null,
  pos_x numeric(10,2),
  pos_y numeric(10,2),
  location text check (location is null or char_length(location) <= 120),
  source text not null default 'manual' check (source in ('wifianalyzer', 'netsh', 'nmcli', 'csv', 'agent', 'manual')),
  scanned_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  notes text,
  created_at timestamptz not null default now()
);
create index wifi_scans_org_idx on public.wifi_scans (organization_id, scanned_at desc);
create index wifi_scans_floor_idx on public.wifi_scans (floor_id);
create index wifi_scans_user_idx on public.wifi_scans (created_by);
create trigger trg_wifi_scans_org before insert or update of floor_id, organization_id on public.wifi_scans
  for each row execute function private.fill_org_from_floor();
create trigger trg_audit_wifi_scans after insert or update or delete on public.wifi_scans for each row execute function private.audit_change();

-- Jaringan yang terlihat pada satu scan
create table public.wifi_scan_results (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  scan_id uuid not null references public.wifi_scans (id) on delete cascade,
  ssid text not null default '',
  bssid text not null,
  band public.wifi_band not null,
  channel int not null check (channel between 1 and 233),
  width int not null default 20 check (width in (20, 40, 80, 160, 320)),
  freq_start int,
  freq_end int,
  rssi int not null check (rssi between -120 and 0),
  security text,
  standard text
);
create index wifi_scan_results_scan_idx on public.wifi_scan_results (scan_id);
create index wifi_scan_results_org_idx on public.wifi_scan_results (organization_id);

create or replace function private.fill_org_from_scan()
returns trigger language plpgsql set search_path = '' as $$
begin
  select s.organization_id into new.organization_id from public.wifi_scans s where s.id = new.scan_id;
  if new.organization_id is null then raise exception 'Sesi scan tidak ditemukan'; end if;
  return new;
end $$;
create trigger trg_wifi_scan_results_org before insert or update of scan_id, organization_id on public.wifi_scan_results
  for each row execute function private.fill_org_from_scan();

-- RLS: semua anggota bisa melihat; admin & teknisi bisa menambah/menghapus
do $$
declare t text;
begin
  foreach t in array array['ssids', 'wifi_scans', 'wifi_scan_results'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "%1$s: lihat" on public.%1$I for select to authenticated using (organization_id = (select private.current_org_id()))', t);
    execute format('create policy "%1$s: tambah" on public.%1$I for insert to authenticated with check (organization_id = (select private.current_org_id()) and (select private.can_write()))', t);
    execute format('create policy "%1$s: ubah" on public.%1$I for update to authenticated using (organization_id = (select private.current_org_id()) and (select private.can_write())) with check (organization_id = (select private.current_org_id()))', t);
    execute format('create policy "%1$s: hapus" on public.%1$I for delete to authenticated using (organization_id = (select private.current_org_id()) and (select private.can_write()))', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

