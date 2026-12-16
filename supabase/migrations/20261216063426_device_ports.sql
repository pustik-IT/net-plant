-- =====================================================================
-- Peta port: port fisik per perangkat + kabel terhubung ke port
-- =====================================================================
create table public.device_ports (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  device_id uuid not null references public.devices (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  position int not null default 0,
  kind text not null default 'rj45' check (kind in ('rj45', 'sfp', 'sfp_plus', 'hs', 'console', 'other')),
  speed text,
  poe boolean not null default false,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index device_ports_name_uniq on public.device_ports (device_id, lower(name));
create index device_ports_device_idx on public.device_ports (device_id, position);
create index device_ports_org_idx on public.device_ports (organization_id);

create or replace function private.fill_org_from_device()
returns trigger language plpgsql set search_path = '' as $$
begin
  select d.organization_id into new.organization_id from public.devices d where d.id = new.device_id;
  if new.organization_id is null then
    raise exception 'Perangkat tidak ditemukan';
  end if;
  return new;
end $$;

create trigger trg_device_ports_org before insert or update of device_id, organization_id on public.device_ports
  for each row execute function private.fill_org_from_device();
create trigger trg_device_ports_updated before update on public.device_ports
  for each row execute function private.set_updated_at();
create trigger trg_audit_device_ports after insert or update or delete on public.device_ports
  for each row execute function private.audit_change();

alter table public.device_ports enable row level security;
create policy "device_ports: lihat" on public.device_ports for select to authenticated
  using (organization_id = (select private.current_org_id()));
create policy "device_ports: tambah" on public.device_ports for insert to authenticated
  with check (organization_id = (select private.current_org_id()) and (select private.can_write()));
create policy "device_ports: ubah" on public.device_ports for update to authenticated
  using (organization_id = (select private.current_org_id()) and (select private.can_write()))
  with check (organization_id = (select private.current_org_id()));
-- Teknisi boleh menghapus port (dibuat ulang dari katalog); kabel yang memakainya kembali ke teks port
create policy "device_ports: hapus" on public.device_ports for delete to authenticated
  using (organization_id = (select private.current_org_id()) and (select private.can_write()));
revoke all on public.device_ports from anon;

-- Kabel → port
alter table public.cables
  add column from_port_id uuid references public.device_ports (id) on delete set null,
  add column to_port_id uuid references public.device_ports (id) on delete set null;
create index cables_from_port_idx on public.cables (from_port_id);
create index cables_to_port_idx on public.cables (to_port_id);

-- Validasi: port milik perangkat ujung kabel, satu port hanya untuk satu kabel; nama port disalin ke kolom teks
create or replace function private.validate_cable_ports()
returns trigger language plpgsql set search_path = '' as $$
declare v_dev uuid; v_name text;
begin
  if new.from_port_id is not null and new.to_port_id is not null and new.from_port_id = new.to_port_id then
    raise exception 'Port asal dan tujuan tidak boleh sama';
  end if;

  if new.from_port_id is not null then
    select device_id, name into v_dev, v_name from public.device_ports where id = new.from_port_id;
    if v_dev is distinct from new.from_device_id then
      raise exception 'Port asal bukan milik perangkat asal';
    end if;
    if exists (select 1 from public.cables c where c.id <> new.id
               and (c.from_port_id = new.from_port_id or c.to_port_id = new.from_port_id)) then
      raise exception 'Port % sudah dipakai kabel lain', v_name;
    end if;
    new.from_port := v_name;
  end if;

  if new.to_port_id is not null then
    select device_id, name into v_dev, v_name from public.device_ports where id = new.to_port_id;
    if v_dev is distinct from new.to_device_id then
      raise exception 'Port tujuan bukan milik perangkat tujuan';
    end if;
    if exists (select 1 from public.cables c where c.id <> new.id
               and (c.from_port_id = new.to_port_id or c.to_port_id = new.to_port_id)) then
      raise exception 'Port % sudah dipakai kabel lain', v_name;
    end if;
    new.to_port := v_name;
  end if;
  return new;
end $$;

create trigger trg_cables_ports before insert or update of from_port_id, to_port_id, from_device_id, to_device_id on public.cables
  for each row execute function private.validate_cable_ports();

-- Ganti nama port → teks port di kabel ikut berubah
create or replace function private.sync_port_name()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.name is distinct from old.name then
    update public.cables set from_port = new.name where from_port_id = new.id;
    update public.cables set to_port = new.name where to_port_id = new.id;
  end if;
  return new;
end $$;
create trigger trg_device_ports_sync after update of name on public.device_ports
  for each row execute function private.sync_port_name();

alter publication supabase_realtime add table public.device_ports;
