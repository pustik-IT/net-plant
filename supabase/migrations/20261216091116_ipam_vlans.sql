-- =====================================================================
-- IPAM: VLAN & subnet, SSID ↔ VLAN, VLAN per port
-- =====================================================================
create table public.vlans (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  vlan_id int not null check (vlan_id between 1 and 4094),
  name text not null check (char_length(name) between 1 and 60),
  subnet cidr,
  gateway inet,
  dhcp_start inet,
  dhcp_end inet,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint vlans_gateway_in_subnet check (gateway is null or subnet is null or gateway << subnet),
  constraint vlans_dhcp_in_subnet check (
    (dhcp_start is null or subnet is null or dhcp_start << subnet) and
    (dhcp_end is null or subnet is null or dhcp_end << subnet) and
    (dhcp_start is null or dhcp_end is null or dhcp_start <= dhcp_end))
);
create unique index vlans_org_vid_uniq on public.vlans (organization_id, vlan_id);
create index vlans_org_idx on public.vlans (organization_id);
create trigger trg_vlans_org before insert on public.vlans for each row execute function private.fill_org_current();
create trigger trg_vlans_updated before update on public.vlans for each row execute function private.set_updated_at();
create trigger trg_audit_vlans after insert or update or delete on public.vlans for each row execute function private.audit_change();

alter table public.vlans enable row level security;
create policy "vlans: lihat" on public.vlans for select to authenticated using (organization_id = (select private.current_org_id()));
create policy "vlans: tambah" on public.vlans for insert to authenticated with check (organization_id = (select private.current_org_id()) and (select private.can_write()));
create policy "vlans: ubah" on public.vlans for update to authenticated using (organization_id = (select private.current_org_id()) and (select private.can_write())) with check (organization_id = (select private.current_org_id()));
create policy "vlans: hapus" on public.vlans for delete to authenticated using (organization_id = (select private.current_org_id()) and (select private.is_admin()));
revoke all on public.vlans from anon;

-- SSID → VLAN, band, tersembunyi
alter table public.ssids
  add column vlan_id uuid references public.vlans (id) on delete set null,
  add column bands public.wifi_band[] not null default '{}',
  add column hidden boolean not null default false;
create index ssids_vlan_idx on public.ssids (vlan_id);

-- VLAN per port switch
alter table public.device_ports
  add column vlan_mode text check (vlan_mode is null or vlan_mode in ('access', 'trunk')),
  add column pvid int check (pvid is null or pvid between 1 and 4094),
  add column tagged_vlans text check (tagged_vlans is null or tagged_vlans ~ '^\s*(all|\d{1,4}(\s*-\s*\d{1,4})?(\s*,\s*\d{1,4}(\s*-\s*\d{1,4})?)*)\s*$');
