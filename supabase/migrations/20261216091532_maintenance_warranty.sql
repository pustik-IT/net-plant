-- =====================================================================
-- Riwayat perawatan, garansi & akhir dukungan (EoL)
-- =====================================================================
alter table public.devices
  add column warranty_until date,
  add column eol_date date;

create table public.maintenance_logs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  device_id uuid not null references public.devices (id) on delete cascade,
  performed_at date not null default current_date,
  kind text not null check (kind in ('perbaikan', 'penggantian', 'upgrade_firmware', 'inspeksi', 'pembersihan', 'konfigurasi', 'lainnya')),
  description text not null check (char_length(description) between 1 and 2000),
  technician text,
  performed_by uuid default auth.uid() references auth.users (id) on delete set null,
  cost numeric(14,2) check (cost is null or cost >= 0),
  downtime_minutes int check (downtime_minutes is null or downtime_minutes >= 0),
  firmware_version text,
  next_due date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index maintenance_logs_device_idx on public.maintenance_logs (device_id, performed_at desc);
create index maintenance_logs_org_idx on public.maintenance_logs (organization_id, performed_at desc);
create index maintenance_logs_user_idx on public.maintenance_logs (performed_by);
create index maintenance_logs_due_idx on public.maintenance_logs (organization_id, next_due) where next_due is not null;

create trigger trg_maintenance_org before insert or update of device_id, organization_id on public.maintenance_logs
  for each row execute function private.fill_org_from_device();
create trigger trg_maintenance_updated before update on public.maintenance_logs for each row execute function private.set_updated_at();
create trigger trg_audit_maintenance after insert or update or delete on public.maintenance_logs for each row execute function private.audit_change();

-- Upgrade firmware tercatat → versi firmware perangkat ikut diperbarui
create or replace function private.apply_firmware_upgrade()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.kind = 'upgrade_firmware' and nullif(trim(new.firmware_version), '') is not null then
    update public.devices set firmware = trim(new.firmware_version) where id = new.device_id;
  end if;
  return new;
end $$;
create trigger trg_maintenance_firmware after insert or update of kind, firmware_version on public.maintenance_logs
  for each row execute function private.apply_firmware_upgrade();

alter table public.maintenance_logs enable row level security;
create policy "maintenance_logs: lihat" on public.maintenance_logs for select to authenticated using (organization_id = (select private.current_org_id()));
create policy "maintenance_logs: tambah" on public.maintenance_logs for insert to authenticated with check (organization_id = (select private.current_org_id()) and (select private.can_write()));
create policy "maintenance_logs: ubah" on public.maintenance_logs for update to authenticated using (organization_id = (select private.current_org_id()) and (select private.can_write())) with check (organization_id = (select private.current_org_id()));
create policy "maintenance_logs: hapus" on public.maintenance_logs for delete to authenticated using (organization_id = (select private.current_org_id()) and (select private.is_admin()));
revoke all on public.maintenance_logs from anon;
