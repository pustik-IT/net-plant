-- =====================================================================
-- Katalog model AP & coverage berbasis spesifikasi
-- =====================================================================

create type public.floor_environment as enum ('open', 'office', 'dense');
create type public.coverage_mode as enum ('auto', 'manual');

-- Katalog model AP. organization_id NULL = katalog bawaan (dibaca semua organisasi).
create table public.ap_models (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations (id) on delete cascade,
  brand text not null,
  model text not null,
  wifi_standard text,
  max_tx_24 numeric(4,1) check (max_tx_24 is null or max_tx_24 between 0 and 36),
  max_tx_5 numeric(4,1) check (max_tx_5 is null or max_tx_5 between 0 and 36),
  max_tx_6 numeric(4,1) check (max_tx_6 is null or max_tx_6 between 0 and 36),
  gain_24 numeric(4,1) check (gain_24 is null or gain_24 between -5 and 20),
  gain_5 numeric(4,1) check (gain_5 is null or gain_5 between -5 and 20),
  gain_6 numeric(4,1) check (gain_6 is null or gain_6 between -5 and 20),
  max_clients int check (max_clients is null or max_clients > 0),
  coverage_area_m2 numeric(8,1) check (coverage_area_m2 is null or coverage_area_m2 > 0),
  datasheet_url text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index ap_models_unique on public.ap_models (coalesce(organization_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(brand), lower(model));
create index ap_models_org_idx on public.ap_models (organization_id);
create trigger trg_ap_models_updated before update on public.ap_models for each row execute function private.set_updated_at();

alter table public.devices
  add column ap_model_id uuid references public.ap_models (id) on delete set null,
  add column coverage_mode public.coverage_mode not null default 'auto';
create index devices_ap_model_idx on public.devices (ap_model_id);

alter table public.floors
  add column environment public.floor_environment not null default 'office';

-- Override gain antena per radio (mis. antena eksternal). NULL = pakai katalog.
alter table public.ap_radios
  add column antenna_gain_dbi numeric(4,1) check (antenna_gain_dbi is null or antenna_gain_dbi between -5 and 20);

-- Model milik organisasi: organization_id diisi otomatis
create or replace function private.fill_org_ap_model()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' and new.organization_id is null and (select auth.uid()) is not null then
    new.organization_id := private.current_org_id();
  end if;
  return new;
end $$;
create trigger trg_ap_models_org before insert on public.ap_models for each row execute function private.fill_org_ap_model();

alter table public.ap_models enable row level security;
create policy "ap_models: lihat bawaan & milik org" on public.ap_models for select to authenticated
  using (organization_id is null or organization_id = (select private.current_org_id()));
create policy "ap_models: tambah" on public.ap_models for insert to authenticated
  with check (organization_id = (select private.current_org_id()) and (select private.can_write()));
create policy "ap_models: ubah" on public.ap_models for update to authenticated
  using (organization_id = (select private.current_org_id()) and (select private.can_write()))
  with check (organization_id = (select private.current_org_id()));
create policy "ap_models: hapus" on public.ap_models for delete to authenticated
  using (organization_id = (select private.current_org_id()) and (select private.is_admin()));
revoke all on public.ap_models from anon;

-- Katalog bawaan (sumber: datasheet resmi vendor; TX = daya terkonduksi maks., gain = dBi)
insert into public.ap_models (organization_id, brand, model, wifi_standard, max_tx_24, max_tx_5, max_tx_6, gain_24, gain_5, gain_6, max_clients, coverage_area_m2, datasheet_url, notes) values
  (null, 'Ubiquiti', 'U6 Pro', 'Wi-Fi 6', 22, 26, null, 4, 6, null, 250, 140, 'https://techspecs.ui.com/unifi/wifi/u6-pro', null),
  (null, 'Ubiquiti', 'U6 Lite', 'Wi-Fi 6', 23, 23, null, 2.8, 3, null, 300, 115, 'https://techspecs.ui.com/unifi/wifi/u6-lite', null),
  (null, 'Ubiquiti', 'U6 Long-Range', 'Wi-Fi 6', 26, 26, null, 4, 5.5, null, 350, 185, 'https://techspecs.ui.com/unifi/wifi/u6-lr', null),
  (null, 'Ubiquiti', 'U6 Enterprise', 'Wi-Fi 6E', 22, 26, 26, 3.2, 5.3, 6, null, null, 'https://techspecs.ui.com/unifi/wifi/u6-enterprise', null),
  (null, 'Aruba', 'AP-515', 'Wi-Fi 6', 21, 24, null, 3.8, 4.6, null, 1024, null, 'https://www.hpe.com/psnow/doc/PSN1011094566MYEN', 'Gain = gain efektif gabungan MIMO (puncak 4.2/7.5 dBi)'),
  (null, 'Aruba', 'AP-505', 'Wi-Fi 6', 21, 21, null, 4.3, 5.6, null, null, null, 'https://www.hpe.com/psnow/doc/PSN1012087565ATEN', 'Gain = gain rata-rata gabungan MIMO (puncak 4.9/5.7 dBi)'),
  (null, 'Ruijie', 'RG-RAP2200', 'Wi-Fi 5', 18, 18, null, 2, 2, null, null, null, 'https://reyee.ruijie.com/en-global/products/reyee-wireless/reyee-indoor-ap/rg-rap2200e/', 'Datasheet: EIRP ≤ 20 dBm, antena 2 dBi');

-- Hubungkan perangkat yang ada ke katalog berdasarkan merek + model
update public.devices d set ap_model_id = m.id
from public.ap_models m
where d.type = 'access_point' and d.ap_model_id is null and m.organization_id is null
  and lower(d.brand) = lower(m.brand)
  and (lower(d.model) = lower(m.model) or lower(replace(d.model, ' ', '')) = lower(replace(m.model, ' ', '')) or lower(m.model) like lower(d.model) || '%');
