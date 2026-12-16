-- =====================================================================
-- NetPlant — skema inti
-- =====================================================================

create extension if not exists pgcrypto;
create schema if not exists private;

-- ---------- Enum ----------
create type public.user_role as enum ('admin', 'teknisi', 'viewer');
create type public.device_type as enum ('access_point', 'switch', 'router', 'rack', 'patch_panel', 'lan_port', 'other');
create type public.device_status as enum ('active', 'inactive', 'maintenance', 'broken');
create type public.mount_type as enum ('ceiling', 'wall', 'rack', 'desk');
create type public.wifi_band as enum ('2.4GHz', '5GHz', '6GHz');
create type public.cable_type as enum ('Cat5e', 'Cat6', 'Cat6A', 'Fiber SM', 'Fiber MM');
create type public.room_type as enum ('kantor', 'ruang_server', 'aula', 'ruang_rapat', 'koridor', 'gudang', 'lainnya');

-- ---------- Helper umum ----------
create or replace function private.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Validasi channel Wi-Fi per band
create or replace function private.is_valid_channel(p_band public.wifi_band, p_channel int)
returns boolean language sql immutable set search_path = '' as $$
  select case p_band
    when '2.4GHz' then p_channel between 1 and 13
    when '5GHz' then p_channel = any (array[36,40,44,48,52,56,60,64,100,104,108,112,116,120,124,128,132,136,140,144,149,153,157,161,165,169,173,177])
    when '6GHz' then p_channel = 2 or (p_channel between 1 and 233 and p_channel % 4 = 1)
  end
$$;

create or replace function private.is_valid_width(p_band public.wifi_band, p_width int)
returns boolean language sql immutable set search_path = '' as $$
  select case p_band
    when '2.4GHz' then p_width in (20, 40)
    when '5GHz' then p_width in (20, 40, 80, 160)
    when '6GHz' then p_width in (20, 40, 80, 160, 320)
  end
$$;

-- ---------- Tabel ----------
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  join_code text not null unique default upper(substr(md5(gen_random_uuid()::text), 1, 8)),
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  organization_id uuid references public.organizations (id) on delete set null,
  full_name text,
  email text,
  role public.user_role not null default 'viewer',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index profiles_org_idx on public.profiles (organization_id);

create table public.buildings (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  address text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index buildings_org_idx on public.buildings (organization_id);

create table public.floors (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  building_id uuid not null references public.buildings (id) on delete cascade,
  name text not null,
  level int not null default 1,
  floorplan_path text,             -- path di bucket "floorplans"
  width_m numeric(8,2) not null default 40 check (width_m > 0),
  height_m numeric(8,2) not null default 25 check (height_m > 0),
  scale_px_per_m numeric(10,4) not null default 20 check (scale_px_per_m > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index floors_building_idx on public.floors (building_id);
create index floors_org_idx on public.floors (organization_id);

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  floor_id uuid not null references public.floors (id) on delete cascade,
  name text not null,
  type public.room_type not null default 'kantor',
  polygon jsonb not null default '[]'::jsonb check (jsonb_typeof(polygon) = 'array'),
  color text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index rooms_floor_idx on public.rooms (floor_id);
create index rooms_org_idx on public.rooms (organization_id);

create table public.devices (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  floor_id uuid references public.floors (id) on delete set null,
  room_id uuid references public.rooms (id) on delete set null,
  type public.device_type not null,
  name text not null check (char_length(name) between 1 and 120),
  brand text,
  model text,
  serial_number text,
  mac_address text check (mac_address is null or mac_address ~ '^([0-9A-F]{2}:){5}[0-9A-F]{2}$'),
  ip_address inet,
  firmware text,
  pos_x numeric(10,2),
  pos_y numeric(10,2),
  coverage_radius_m numeric(6,2) not null default 12 check (coverage_radius_m > 0),
  mount public.mount_type,
  status public.device_status not null default 'active',
  install_date date,
  notes text,
  photo_path text,                 -- path di bucket "device-photos"
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index devices_org_idx on public.devices (organization_id);
create index devices_floor_idx on public.devices (floor_id);
create index devices_room_idx on public.devices (room_id);
create index devices_type_idx on public.devices (organization_id, type);
create unique index devices_mac_uniq on public.devices (organization_id, mac_address) where mac_address is not null;
create unique index devices_serial_uniq on public.devices (organization_id, serial_number) where serial_number is not null;
create unique index devices_ip_uniq on public.devices (organization_id, ip_address) where ip_address is not null;

create table public.ap_radios (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  device_id uuid not null references public.devices (id) on delete cascade,
  band public.wifi_band not null,
  channel int not null,
  channel_width int not null default 20,
  tx_power_dbm numeric(4,1) check (tx_power_dbm is null or tx_power_dbm between 0 and 36),
  ssid_list text[] not null default '{}',
  max_clients int check (max_clients is null or max_clients > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ap_radios_channel_valid check (private.is_valid_channel(band, channel)),
  constraint ap_radios_width_valid check (private.is_valid_width(band, channel_width))
);
create index ap_radios_device_idx on public.ap_radios (device_id);
create index ap_radios_org_idx on public.ap_radios (organization_id);

create table public.cables (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  floor_id uuid not null references public.floors (id) on delete cascade,
  from_device_id uuid references public.devices (id) on delete set null,
  to_device_id uuid references public.devices (id) on delete set null,
  cable_type public.cable_type not null default 'Cat6',
  path jsonb not null default '[]'::jsonb check (jsonb_typeof(path) = 'array'),
  length_m numeric(8,2),
  from_port text,
  to_port text,
  label text,
  color text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index cables_floor_idx on public.cables (floor_id);
create index cables_org_idx on public.cables (organization_id);
create index cables_from_idx on public.cables (from_device_id);
create index cables_to_idx on public.cables (to_device_id);

create table public.change_logs (
  id bigint generated always as identity primary key,
  organization_id uuid references public.organizations (id) on delete cascade,
  table_name text not null,
  record_id uuid not null,
  action text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  changed_by uuid references auth.users (id) on delete set null,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);
create index change_logs_org_idx on public.change_logs (organization_id, created_at desc);
create index change_logs_record_idx on public.change_logs (record_id);
create index change_logs_user_idx on public.change_logs (changed_by);

-- ---------- updated_at ----------
create trigger trg_profiles_updated before update on public.profiles for each row execute function private.set_updated_at();
create trigger trg_buildings_updated before update on public.buildings for each row execute function private.set_updated_at();
create trigger trg_floors_updated before update on public.floors for each row execute function private.set_updated_at();
create trigger trg_rooms_updated before update on public.rooms for each row execute function private.set_updated_at();
create trigger trg_devices_updated before update on public.devices for each row execute function private.set_updated_at();
create trigger trg_ap_radios_updated before update on public.ap_radios for each row execute function private.set_updated_at();
create trigger trg_cables_updated before update on public.cables for each row execute function private.set_updated_at();
