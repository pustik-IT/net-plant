-- =====================================================================
-- Katalog model switch & router (Ruijie + merek populer di Indonesia)
-- =====================================================================
create table public.network_models (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations (id) on delete cascade,
  device_type public.device_type not null check (device_type in ('switch', 'router')),
  brand text not null,
  series text,
  model text not null,
  layer text,                                   -- Unmanaged / Smart L2 / L2+ / L3 / Router ...
  ports_rj45 int check (ports_rj45 is null or ports_rj45 >= 0),
  rj45_speed text,                              -- 100M / 1G / 2.5G / 10G (kecepatan dominan)
  ports_sfp int check (ports_sfp is null or ports_sfp >= 0),            -- SFP 1G
  ports_sfp_plus int check (ports_sfp_plus is null or ports_sfp_plus >= 0), -- SFP+ 10G
  ports_hs int check (ports_hs is null or ports_hs >= 0),              -- SFP28 / QSFP+ (25G+)
  poe_ports int check (poe_ports is null or poe_ports >= 0),
  poe_budget_w numeric(6,1) check (poe_budget_w is null or poe_budget_w >= 0),
  switching_capacity_gbps numeric(7,1) check (switching_capacity_gbps is null or switching_capacity_gbps > 0),
  form_factor text check (form_factor is null or form_factor in ('desktop', 'rack', 'wall', 'outdoor')),
  max_users int check (max_users is null or max_users > 0),
  datasheet_url text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index network_models_unique on public.network_models (coalesce(organization_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(brand), lower(model));
create index network_models_org_idx on public.network_models (organization_id);
create trigger trg_network_models_updated before update on public.network_models for each row execute function private.set_updated_at();
create trigger trg_network_models_org before insert on public.network_models for each row execute function private.fill_org_ap_model();

alter table public.network_models enable row level security;
create policy "network_models: lihat bawaan & milik org" on public.network_models for select to authenticated
  using (organization_id is null or organization_id = (select private.current_org_id()));
create policy "network_models: tambah" on public.network_models for insert to authenticated
  with check (organization_id = (select private.current_org_id()) and (select private.can_write()));
create policy "network_models: ubah" on public.network_models for update to authenticated
  using (organization_id = (select private.current_org_id()) and (select private.can_write()))
  with check (organization_id = (select private.current_org_id()));
create policy "network_models: hapus" on public.network_models for delete to authenticated
  using (organization_id = (select private.current_org_id()) and (select private.is_admin()));
revoke all on public.network_models from anon;

alter table public.devices add column network_model_id uuid references public.network_models (id) on delete set null;
create index devices_network_model_idx on public.devices (network_model_id);

-- Katalog bawaan. NULL = tidak dipublikasikan / belum terverifikasi.
insert into public.network_models (organization_id, device_type, brand, series, model, layer, ports_rj45, rj45_speed, ports_sfp, ports_sfp_plus, ports_hs, poe_ports, poe_budget_w, switching_capacity_gbps, form_factor, max_users, datasheet_url, notes) values
  (null, 'switch', 'Ruijie', 'Reyee ES', 'RG-ES205GC', 'Smart L2 (cloud)', 5, '1G', 0, 0, 0, 0, null, null, 'desktop', null, null, null),
  (null, 'switch', 'Ruijie', 'Reyee ES', 'RG-ES208GC', 'Smart L2 (cloud)', 8, '1G', 0, 0, 0, 0, null, null, 'desktop', null, null, null),
  (null, 'switch', 'Ruijie', 'Reyee ES', 'RG-ES205GC-P', 'Smart L2 (cloud)', 5, '1G', 0, 0, 0, 4, 54, null, 'desktop', null, null, '4 port PoE/PoE+'),
  (null, 'switch', 'Ruijie', 'Reyee ES', 'RG-ES209GC-P', 'Smart L2 (cloud)', 9, '1G', 0, 0, 0, 8, 120, null, 'desktop', null, 'https://reyee.ruijie.com/en-global/products/reyee-switch/smart-cctv-switch/es209gc-p/', null),
  (null, 'switch', 'Ruijie', 'Reyee ES', 'RG-ES210GC-LP', 'Smart L2 (cloud)', 10, '1G', 0, 0, 0, 8, 70, 20, 'desktop', null, null, null),
  (null, 'switch', 'Ruijie', 'Reyee ES', 'RG-ES218GC-P', 'Smart L2 (cloud)', 16, '1G', 2, 0, 0, 16, 240, 36, 'rack', null, 'https://reyee.ruijie.com/en-global/products/reyee-switch/smart-cctv-switch/es218gc-p', null),
  (null, 'switch', 'Ruijie', 'Reyee ES', 'RG-ES224GC', 'Smart L2 (cloud)', 24, '1G', 0, 0, 0, 0, null, null, 'rack', null, null, null),
  (null, 'switch', 'Ruijie', 'Reyee ES', 'RG-ES226GC-P', 'Smart L2 (cloud)', 24, '1G', 2, 0, 0, 24, 370, 52, 'rack', null, 'https://reyee.ruijie.com/en-global/products/reyee-switch/smart-cctv-switch/es226gc-p', null),
  (null, 'switch', 'Ruijie', 'Reyee ES', 'RG-ES209MG-P', 'Smart L2 (cloud)', 8, '2.5G', 0, 1, 0, 8, 130, null, 'desktop', null, 'https://reyee.ruijie.com/en-global/products/reyee-switch/smart-cctv-switch/rg-es209mg-p/', '8× 2.5G PoE+'),
  (null, 'switch', 'Ruijie', 'Reyee NBS', 'RG-NBS3100-8GT2SFP', 'L2 managed (cloud)', 8, '1G', 2, 0, 0, 0, null, null, 'desktop', null, null, null),
  (null, 'switch', 'Ruijie', 'Reyee NBS', 'RG-NBS3100-8GT2SFP-P', 'L2 managed (cloud)', 8, '1G', 2, 0, 0, 8, 125, null, 'desktop', null, null, null),
  (null, 'switch', 'Ruijie', 'Reyee NBS', 'RG-NBS3100-24GT4SFP', 'L2 managed (cloud)', 24, '1G', 4, 0, 0, 0, null, null, 'rack', null, null, null),
  (null, 'switch', 'Ruijie', 'Reyee NBS', 'RG-NBS3100-24GT4SFP-P', 'L2 managed (cloud)', 24, '1G', 4, 0, 0, 24, 370, null, 'rack', null, 'https://reyee.ruijie.com/en-global/products/reyee-switch/l2-managed-switch/310024gt4sfppv1', null),
  (null, 'switch', 'Ruijie', 'Reyee NBS', 'RG-NBS3100-48GT4SFP-P', 'L2 managed (cloud)', 48, '1G', 4, 0, 0, 48, 370, null, 'rack', null, null, null),
  (null, 'switch', 'Ruijie', 'Reyee NBS', 'RG-NBS3200-24GT4XS', 'L2+ managed (cloud)', 24, '1G', 0, 4, 0, 0, null, 128, 'rack', null, null, null),
  (null, 'switch', 'Ruijie', 'Reyee NBS', 'RG-NBS3200-24GT4XS-P', 'L2+ managed (cloud)', 24, '1G', 0, 4, 0, 24, 370, 128, 'rack', null, 'https://reyee.ruijie.com/en-global/products/reyee-switch/l2-managed-switch/rg-nbs3200-24gt4xs-p/', null),
  (null, 'switch', 'Ruijie', 'Reyee NBS', 'RG-NBS3200-48GT4XS', 'L2+ managed (cloud)', 48, '1G', 0, 4, 0, 0, null, null, 'rack', null, null, null),
  (null, 'switch', 'Ruijie', 'Reyee NBS', 'RG-NBS3200-24SFP/8GT4XS', 'L2+ managed (cloud)', 8, '1G', 24, 4, 0, 0, null, null, 'rack', null, 'https://reyee.ruijie.com/en-global/products/reyee-switch/l2-managed-switch/rg-nbs3200-24sfp-8gt4xs', '8 RJ45 adalah port combo dengan SFP'),
  (null, 'switch', 'Ruijie', 'Reyee NBS', 'RG-NBS5100-24GT4SFP', 'L3 managed (cloud)', 24, '1G', 4, 0, 0, 0, null, 56, 'rack', null, null, null),
  (null, 'switch', 'Ruijie', 'Reyee NBS', 'RG-NBS5200-24GT4XS', 'L3 managed (cloud)', 24, '1G', 0, 4, 0, 0, null, 128, 'rack', null, null, null),
  (null, 'switch', 'Ruijie', 'Reyee NBS', 'RG-NBS5200-48GT4XS', 'L3 managed (cloud)', 48, '1G', 0, 4, 0, 0, null, 216, 'rack', null, 'https://reyee.ruijie.com/en-global/products/reyee-switch/reyee-campus-switches/10g-fixed-switches/rg-nbs5200-48gt4xs', null),
  (null, 'switch', 'Ruijie', 'Reyee NBS', 'RG-NBS5200-24GT4XS-P', 'L3 managed (cloud)', 24, '1G', 0, 4, 0, 24, null, 128, 'rack', null, 'https://reyee.ruijie.com/en-global/products/reyee-switch/l3-managed-switch/rg-nbs5200-24gt4xs-p/', 'PoE budget belum terverifikasi'),
  (null, 'switch', 'Ruijie', 'Reyee NBS', 'RG-NBS5200-24SFP/8GT4XS', 'L3 managed (cloud)', 8, '1G', 24, 4, 0, 0, null, 128, 'rack', null, 'https://reyee.ruijie.com/en-global/products/reyee-switch/l3-managed-switch/rg-nbs5200-24sfp-8gt4xs/', '8 RJ45 adalah port combo dengan SFP'),
  (null, 'router', 'Ruijie', 'Reyee EG', 'RG-EG105G V2', 'Router (cloud)', 5, '1G', 0, 0, 0, 0, null, null, 'desktop', 100, null, '1 WAN tetap, hingga 2 WAN'),
  (null, 'router', 'Ruijie', 'Reyee EG', 'RG-EG105G-P V2', 'Router (cloud)', 5, '1G', 0, 0, 0, 4, 54, null, 'desktop', 100, 'https://reyee.ruijie.com/en-global/products/reyee-router/eg-series/rg-eg105g-p-v2/', '1 WAN tetap, 3 LAN tetap; 4 PoE+ out'),
  (null, 'router', 'Ruijie', 'Reyee EG', 'RG-EG210G-E', 'Router (cloud)', 10, '1G', 0, 0, 0, 0, null, null, 'rack', 200, null, 'Hingga 4 WAN'),
  (null, 'router', 'Ruijie', 'Reyee EG', 'RG-EG210G-P V3', 'Router (cloud)', 10, '1G', 0, 0, 0, 8, 110, null, 'desktop', 200, null, '8 PoE+ out'),
  (null, 'router', 'Ruijie', 'Reyee EG', 'RG-EG305GH-P-E', 'Router (cloud)', 5, '1G', 0, 0, 0, 4, null, null, 'desktop', 350, null, 'Throughput ±1.5 Gbps; PoE budget belum terverifikasi'),
  (null, 'router', 'Ruijie', 'Reyee EG', 'RG-EG310GH-E', 'Router (cloud)', 10, '1G', 0, 0, 0, 0, null, null, 'rack', 350, 'https://reyee.ruijie.com/en-global/products/reyee-router/eg-series/rg-eg310gh-e/', '6 LAN tetap; throughput ±1.5 Gbps'),
  (null, 'router', 'Ruijie', 'Reyee EG', 'RG-EG310GH-P-E', 'Router (cloud)', 10, '1G', 0, 0, 0, 8, null, null, 'rack', 350, 'https://reyee.ruijie.com/en-global/products/reyee-router/eg-series/rg-eg310gh-p-e/', '8 PoE out; PoE budget belum terverifikasi'),
  (null, 'router', 'Ruijie', 'Reyee EG', 'RG-EG1510XS', 'Router (cloud)', null, null, null, null, null, 0, null, null, 'rack', 1500, null, 'Gateway 10G; throughput ±4 Gbps; rincian port belum terverifikasi'),
  (null, 'switch', 'Ruijie', 'Enterprise S2910', 'RG-S2910-24GT4XS-E', 'L2+ managed', 24, '1G', 0, 4, 0, 0, null, null, 'rack', null, null, null),
  (null, 'switch', 'Ruijie', 'Enterprise S2910', 'RG-S2910-48GT4XS-E', 'L2+ managed', 48, '1G', 0, 4, 0, 0, null, null, 'rack', null, null, null),
  (null, 'switch', 'Ruijie', 'Enterprise S2910', 'RG-S2910-24GT4SFP-UP-H', 'L2+ managed', 24, '1G', 4, 0, 0, 24, 370, 256, 'rack', null, null, 'Port 1–4 HPoE hingga 60 W'),
  (null, 'switch', 'Ruijie', 'Enterprise S2910', 'RG-S2910-24GT4XS-UP-H', 'L2+ managed', 24, '1G', 0, 4, 0, 24, 370, 256, 'rack', null, null, 'Port 1–4 HPoE hingga 60 W'),
  (null, 'switch', 'Ruijie', 'Enterprise CS83', 'RG-CS83-24GT4XS', 'L3 managed (cloud)', 24, '1G', 0, 4, 0, 0, null, null, 'rack', null, 'https://www.ruijie.com/en-global/products/switches/campus-switches/rg-cs83-24gt4xs', null),
  (null, 'switch', 'Ruijie', 'Enterprise CS83', 'RG-CS83-48GT4XS', 'L3 managed (cloud)', 48, '1G', 0, 4, 0, 0, null, null, 'rack', null, null, null),
  (null, 'switch', 'Ruijie', 'Enterprise CS83', 'RG-CS83-12GT4XS-P', 'L3 managed (cloud)', 12, '1G', 0, 4, 0, 12, 370, null, 'rack', null, null, null),
  (null, 'switch', 'Ruijie', 'Enterprise CS83', 'RG-CS83-24GT4XS-P', 'L3 managed (cloud)', 24, '1G', 0, 4, 0, 24, 370, null, 'rack', null, null, null),
  (null, 'switch', 'Ruijie', 'Enterprise S5310', 'RG-S5310-24GT4XS-E', 'L3 managed', 24, '1G', 0, 4, 0, 0, null, null, 'rack', null, null, null),
  (null, 'switch', 'Ruijie', 'Enterprise S5310', 'RG-S5310-48GT4XS-E', 'L3 managed', 48, '1G', 0, 4, 0, 0, null, null, 'rack', null, null, null),
  (null, 'switch', 'Ruijie', 'Enterprise S5310', 'RG-S5310-24GT4XS-P-E', 'L3 managed', 24, '1G', 0, 4, 0, 24, null, null, 'rack', null, null, 'PoE budget belum terverifikasi'),
  (null, 'router', 'MikroTik', 'hEX', 'hEX (RB750Gr3)', 'Router (RouterOS)', 5, '1G', 0, 0, 0, 0, null, null, 'desktop', null, null, null),
  (null, 'router', 'MikroTik', 'hEX', 'hEX S (RB760iGS)', 'Router (RouterOS)', 5, '1G', 1, 0, 0, 1, null, null, 'desktop', null, null, 'PoE passive out di ether5'),
  (null, 'router', 'MikroTik', 'hEX', 'hEX PoE (RB960PGS)', 'Router (RouterOS)', 5, '1G', 1, 0, 0, 4, 102, null, 'desktop', null, null, 'PoE out 802.3af/at & passive'),
  (null, 'router', 'MikroTik', 'RB', 'RB3011UiAS-RM', 'Router (RouterOS)', 10, '1G', 1, 0, 0, 1, null, null, 'rack', null, null, 'PoE passive out di ether10'),
  (null, 'router', 'MikroTik', 'RB', 'RB4011iGS+RM', 'Router (RouterOS)', 10, '1G', 0, 1, 0, 1, null, null, 'rack', null, null, 'PoE passive out di ether10'),
  (null, 'router', 'MikroTik', 'RB', 'RB5009UG+S+IN', 'Router (RouterOS)', 8, '1G', 0, 1, 0, 0, null, null, 'desktop', null, null, '7× 1G + 1× 2.5G'),
  (null, 'router', 'MikroTik', 'RB', 'RB5009UPr+S+IN', 'Router (RouterOS)', 8, '1G', 0, 1, 0, 8, 130, null, 'desktop', null, null, '7× 1G + 1× 2.5G, semua PoE out'),
  (null, 'router', 'MikroTik', 'L009', 'L009UiGS-RM', 'Router (RouterOS)', 8, '1G', 1, 0, 0, 1, null, null, 'rack', null, null, 'SFP mendukung 2.5G; PoE out di ether8'),
  (null, 'router', 'MikroTik', 'RB1100', 'RB1100AHx4', 'Router (RouterOS)', 13, '1G', 0, 0, 0, 0, null, null, 'rack', null, null, null),
  (null, 'router', 'MikroTik', 'CCR2004', 'CCR2004-16G-2S+', 'Router (RouterOS)', 16, '1G', 0, 2, 0, 0, null, null, 'rack', null, null, null),
  (null, 'router', 'MikroTik', 'CCR2004', 'CCR2004-1G-12S+2XS', 'Router (RouterOS)', 1, '1G', 0, 12, 2, 0, null, null, 'rack', null, null, '2× SFP28 25G'),
  (null, 'router', 'MikroTik', 'CCR2116', 'CCR2116-12G-4S+', 'Router (RouterOS)', 13, '1G', 0, 4, 0, 0, null, null, 'rack', null, null, 'Termasuk 1 port manajemen'),
  (null, 'switch', 'MikroTik', 'CSS', 'CSS106-5G-1S (RB260GS)', 'Smart L2 (SwOS)', 5, '1G', 1, 0, 0, 0, null, null, 'desktop', null, null, null),
  (null, 'switch', 'MikroTik', 'CSS', 'CSS610-8G-2S+IN', 'Smart L2 (SwOS Lite)', 8, '1G', 0, 2, 0, 0, null, null, 'desktop', null, null, null),
  (null, 'switch', 'MikroTik', 'CSS', 'CSS610-8P-2S+IN', 'Smart L2 (SwOS Lite)', 8, '1G', 0, 2, 0, 8, 140, null, 'desktop', null, null, null),
  (null, 'switch', 'MikroTik', 'CSS', 'CSS326-24G-2S+RM', 'Smart L2 (SwOS)', 24, '1G', 0, 2, 0, 0, null, null, 'rack', null, null, null),
  (null, 'switch', 'MikroTik', 'CRS', 'CRS112-8P-4S-IN', 'L3 (RouterOS)', 8, '1G', 4, 0, 0, 8, 150, null, 'desktop', null, 'https://mikrotik.com/product/crs112_8p_4s_in', null),
  (null, 'switch', 'MikroTik', 'CRS', 'CRS305-1G-4S+IN', 'L3 (RouterOS/SwOS)', 1, '1G', 0, 4, 0, 0, null, null, 'desktop', null, null, null),
  (null, 'switch', 'MikroTik', 'CRS', 'CRS309-1G-8S+IN', 'L3 (RouterOS/SwOS)', 1, '1G', 0, 8, 0, 0, null, null, 'desktop', null, null, null),
  (null, 'switch', 'MikroTik', 'CRS', 'CRS310-8G+2S+IN', 'L3 (RouterOS)', 8, '2.5G', 0, 2, 0, 0, null, null, 'desktop', null, null, null),
  (null, 'switch', 'MikroTik', 'CRS', 'CRS317-1G-16S+RM', 'L3 (RouterOS/SwOS)', 1, '1G', 0, 16, 0, 0, null, null, 'rack', null, null, null),
  (null, 'switch', 'MikroTik', 'CRS', 'CRS326-24G-2S+RM', 'L3 (RouterOS/SwOS)', 24, '1G', 0, 2, 0, 0, null, null, 'rack', null, null, null),
  (null, 'switch', 'MikroTik', 'CRS', 'CRS328-24P-4S+RM', 'L3 (RouterOS/SwOS)', 24, '1G', 0, 4, 0, 24, 450, null, 'rack', null, 'https://mikrotik.com/product/crs328_24p_4s_rm', '3 grup PoE @150 W'),
  (null, 'switch', 'MikroTik', 'CRS', 'CRS354-48G-4S+2Q+RM', 'L3 (RouterOS)', 48, '1G', 0, 4, 2, 0, null, null, 'rack', null, null, '2× QSFP+ 40G'),
  (null, 'switch', 'MikroTik', 'CRS', 'CRS354-48P-4S+2Q+RM', 'L3 (RouterOS)', 48, '1G', 0, 4, 2, 48, 700, null, 'rack', null, null, '2× QSFP+ 40G'),
  (null, 'switch', 'TP-Link', 'Unmanaged', 'TL-SG1005D', 'Unmanaged', 5, '1G', 0, 0, 0, 0, null, null, 'desktop', null, null, null),
  (null, 'switch', 'TP-Link', 'Unmanaged', 'TL-SG1008D', 'Unmanaged', 8, '1G', 0, 0, 0, 0, null, null, 'desktop', null, null, null),
  (null, 'switch', 'TP-Link', 'Unmanaged', 'TL-SG1016D', 'Unmanaged', 16, '1G', 0, 0, 0, 0, null, null, 'rack', null, null, null),
  (null, 'switch', 'TP-Link', 'Unmanaged', 'TL-SG1024D', 'Unmanaged', 24, '1G', 0, 0, 0, 0, null, null, 'rack', null, null, null),
  (null, 'switch', 'TP-Link', 'Unmanaged', 'TL-SF1008D', 'Unmanaged', 8, '100M', 0, 0, 0, 0, null, null, 'desktop', null, null, null),
  (null, 'switch', 'TP-Link', 'Unmanaged', 'TL-SG1005P', 'Unmanaged', 5, '1G', 0, 0, 0, 4, null, null, 'desktop', null, null, 'PoE budget berbeda per versi hardware'),
  (null, 'switch', 'TP-Link', 'Easy Smart', 'TL-SG108E', 'Smart L2', 8, '1G', 0, 0, 0, 0, null, null, 'desktop', null, null, null),
  (null, 'switch', 'TP-Link', 'Easy Smart', 'TL-SG108PE', 'Smart L2', 8, '1G', 0, 0, 0, 4, 64, null, 'desktop', null, null, null),
  (null, 'switch', 'TP-Link', 'Omada', 'SG2008P', 'Smart L2 (Omada)', 8, '1G', 0, 0, 0, 4, 62, null, 'desktop', null, null, null),
  (null, 'switch', 'TP-Link', 'Omada', 'SG2210P', 'Smart L2 (Omada)', 8, '1G', 2, 0, 0, 8, 58, null, 'desktop', null, null, null),
  (null, 'switch', 'TP-Link', 'Omada', 'SG2210MP', 'Smart L2 (Omada)', 8, '1G', 2, 0, 0, 8, 150, null, 'desktop', null, null, null),
  (null, 'switch', 'TP-Link', 'Omada', 'SG2218P', 'Smart L2 (Omada)', 16, '1G', 2, 0, 0, 16, null, null, 'rack', null, null, 'PoE budget belum terverifikasi'),
  (null, 'switch', 'TP-Link', 'Omada', 'SG2428P', 'Smart L2 (Omada)', 24, '1G', 4, 0, 0, 24, 250, null, 'rack', null, null, null),
  (null, 'switch', 'TP-Link', 'Omada', 'SG3428', 'L2+ managed (Omada)', 24, '1G', 4, 0, 0, 0, null, null, 'rack', null, null, null),
  (null, 'switch', 'TP-Link', 'Omada', 'SG3428X', 'L2+ managed (Omada)', 24, '1G', 0, 4, 0, 0, null, null, 'rack', null, null, null),
  (null, 'switch', 'TP-Link', 'Omada', 'SG3428MP', 'L2+ managed (Omada)', 24, '1G', 4, 0, 0, 24, 384, null, 'rack', null, null, null),
  (null, 'switch', 'TP-Link', 'Omada', 'SG3428XMPP', 'L2+ managed (Omada)', 24, '1G', 0, 4, 0, 24, 500, null, 'rack', null, null, '8× PoE++ (90 W) + 16× PoE+'),
  (null, 'switch', 'TP-Link', 'Omada', 'SG3452', 'L2+ managed (Omada)', 48, '1G', 4, 0, 0, 0, null, null, 'rack', null, null, null),
  (null, 'switch', 'TP-Link', 'Omada', 'SG3452P', 'L2+ managed (Omada)', 48, '1G', 4, 0, 0, 48, null, null, 'rack', null, null, 'PoE budget belum terverifikasi'),
  (null, 'router', 'TP-Link', 'Omada', 'ER605', 'Router (Omada)', 5, '1G', 0, 0, 0, 0, null, null, 'desktop', null, null, '1 WAN, 3 WAN/LAN, 1 LAN'),
  (null, 'router', 'TP-Link', 'Omada', 'ER7206', 'Router (Omada)', 5, '1G', 1, 0, 0, 0, null, null, 'desktop', null, 'https://www.tp-link.com/ph/products/details/ER7206.html', 'V2: 1 SFP WAN/LAN, 1 WAN, 4 WAN/LAN (V1: 1 SFP WAN, 1 WAN, 2 WAN/LAN, 2 LAN)'),
  (null, 'router', 'TP-Link', 'Omada', 'ER8411', 'Router (Omada)', 8, '1G', 1, 2, 0, 0, null, null, 'rack', null, 'https://tp-link.com/en/products/details/ER8411.html', 'Hingga 10 WAN; 2× 10G SFP+'),
  (null, 'switch', 'Ubiquiti', 'UniFi', 'USW-Flex-Mini', 'Smart L2 (UniFi)', 5, '1G', 0, 0, 0, 0, null, null, 'desktop', null, null, 'Ditenagai PoE-in atau USB-C'),
  (null, 'switch', 'Ubiquiti', 'UniFi', 'USW-Lite-8-PoE', 'L2 managed (UniFi)', 8, '1G', 0, 0, 0, 4, 52, null, 'desktop', null, null, null),
  (null, 'switch', 'Ubiquiti', 'UniFi', 'USW-Lite-16-PoE', 'L2 managed (UniFi)', 16, '1G', 0, 0, 0, 8, 45, 32, 'desktop', null, 'https://techspecs.ui.com/unifi/switching/usw-lite-16-poe', null),
  (null, 'switch', 'Ubiquiti', 'UniFi', 'USW-24-PoE', 'L2 managed (UniFi)', 24, '1G', 2, 0, 0, 16, 95, 52, 'rack', null, 'https://techspecs.ui.com/unifi/switching/usw-24-poe', null),
  (null, 'switch', 'Ubiquiti', 'UniFi', 'USW-48-PoE', 'L2 managed (UniFi)', 48, '1G', 4, 0, 0, 32, 195, null, 'rack', null, null, null),
  (null, 'switch', 'Ubiquiti', 'UniFi', 'USW-Pro-24-PoE', 'L3 managed (UniFi)', 24, '1G', 0, 2, 0, 24, 400, null, 'rack', null, 'https://techspecs.ui.com/unifi/switching/usw-pro-24-poe', '16× PoE+ + 8× PoE++'),
  (null, 'switch', 'Ubiquiti', 'UniFi', 'USW-Pro-Max-24-PoE', 'L3 managed (UniFi)', 24, '1G', 0, 2, 0, 24, 400, null, 'rack', null, 'https://techspecs.ui.com/unifi/switching/usw-pro-max-24-poe', '16× 1G + 8× 2.5G (PoE++)'),
  (null, 'switch', 'Ubiquiti', 'UniFi', 'USW-Pro-48-PoE', 'L3 managed (UniFi)', 48, '1G', 0, 4, 0, 48, 600, null, 'rack', null, null, null),
  (null, 'router', 'Ubiquiti', 'UniFi', 'UDM-Pro', 'Gateway (UniFi)', 9, '1G', 0, 2, 0, 0, null, null, 'rack', null, null, '8 LAN + 1 WAN RJ45; 1 SFP+ WAN + 1 SFP+ LAN'),
  (null, 'router', 'Ubiquiti', 'UniFi', 'UDM-SE', 'Gateway (UniFi)', 9, '1G', 0, 2, 0, 8, 180, null, 'rack', null, null, '8 LAN (2 PoE++, 6 PoE+) + WAN 2.5G'),
  (null, 'router', 'Ubiquiti', 'UniFi', 'UCG-Ultra', 'Gateway (UniFi)', 5, '1G', 0, 0, 0, 0, null, null, 'desktop', null, null, '4 LAN 1G + 1 WAN 2.5G'),
  (null, 'router', 'Ubiquiti', 'UniFi', 'UCG-Max', 'Gateway (UniFi)', 5, '2.5G', 0, 0, 0, 0, null, null, 'desktop', null, null, null),
  (null, 'router', 'Ubiquiti', 'EdgeMAX', 'EdgeRouter X (ER-X)', 'Router (EdgeOS)', 5, '1G', 0, 0, 0, 0, null, null, 'desktop', null, null, 'PoE passive passthrough di eth4'),
  (null, 'switch', 'Cisco', 'Business 110', 'CBS110-8T-D', 'Unmanaged', 8, '1G', 0, 0, 0, 0, null, null, 'desktop', null, null, null),
  (null, 'switch', 'Cisco', 'Business 250', 'CBS250-24T-4G', 'Smart L2', 24, '1G', 4, 0, 0, 0, null, null, 'rack', null, null, null),
  (null, 'switch', 'Cisco', 'Business 250', 'CBS250-24P-4G', 'Smart L2', 24, '1G', 4, 0, 0, 24, 195, null, 'rack', null, null, null),
  (null, 'switch', 'Cisco', 'Business 350', 'CBS350-24T-4G', 'L3 managed', 24, '1G', 4, 0, 0, 0, null, null, 'rack', null, null, null),
  (null, 'switch', 'Cisco', 'Business 350', 'CBS350-24P-4G', 'L3 managed', 24, '1G', 4, 0, 0, 24, 195, null, 'rack', null, null, null),
  (null, 'switch', 'Cisco', 'Catalyst 1000', 'C1000-24T-4G-L', 'L2 managed', 24, '1G', 4, 0, 0, 0, null, null, 'rack', null, null, null),
  (null, 'switch', 'Cisco', 'Catalyst 1000', 'C1000-24P-4G-L', 'L2 managed', 24, '1G', 4, 0, 0, 24, 195, null, 'rack', null, null, null),
  (null, 'switch', 'Cisco', 'Catalyst 1000', 'C1000-48T-4G-L', 'L2 managed', 48, '1G', 4, 0, 0, 0, null, null, 'rack', null, null, null),
  (null, 'switch', 'Cisco', 'Catalyst 9200L', 'C9200L-24P-4G', 'L3 managed', 24, '1G', 4, 0, 0, 24, 370, null, 'rack', null, null, null),
  (null, 'router', 'Cisco', 'ISR 1100', 'C1111-4P', 'Router (IOS XE)', 6, '1G', 1, 0, 0, 0, null, null, 'desktop', null, null, '2 WAN (1 combo SFP) + 4 LAN'),
  (null, 'switch', 'D-Link', 'Unmanaged', 'DGS-1008A', 'Unmanaged', 8, '1G', 0, 0, 0, 0, null, null, 'desktop', null, null, null),
  (null, 'switch', 'D-Link', 'Unmanaged', 'DGS-1016C', 'Unmanaged', 16, '1G', 0, 0, 0, 0, null, null, 'rack', null, null, null),
  (null, 'switch', 'D-Link', 'Unmanaged', 'DGS-1024C', 'Unmanaged', 24, '1G', 0, 0, 0, 0, null, null, 'rack', null, null, null),
  (null, 'switch', 'D-Link', 'Smart', 'DGS-1210-28', 'Smart L2', 24, '1G', 4, 0, 0, 0, null, null, 'rack', null, null, null),
  (null, 'switch', 'D-Link', 'Smart', 'DGS-1210-28P', 'Smart L2', 24, '1G', 4, 0, 0, 24, 193, null, 'rack', null, null, null);

-- Hubungkan perangkat yang sudah ada berdasarkan merek + model
update public.devices d set network_model_id = m.id
from public.network_models m
where d.type in ('switch', 'router') and d.network_model_id is null and m.organization_id is null
  and m.device_type = d.type and lower(d.brand) = lower(m.brand)
  and (lower(d.model) = lower(m.model)
       or lower(m.model) = 'tl-' || lower(d.model) or lower(d.model) = 'tl-' || lower(m.model)
       or (length(d.model) >= 8 and lower(m.model) like lower(d.model) || '%'));
