-- =====================================================================
-- NetPlant — data contoh
-- Organisasi demo memakai kode gabung: DEMO2026
-- (user pertama yang daftar dengan kode ini otomatis jadi admin)
-- =====================================================================

insert into public.organizations (id, name, join_code) values
  ('00000000-0000-4000-a000-000000000001', 'Demo Kampus Pustik', 'DEMO2026')
on conflict (id) do nothing;

insert into public.buildings (id, organization_id, name, address, notes) values
  ('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-a000-000000000001',
   'Gedung A — Rektorat', 'Jl. Contoh No. 1', 'Gedung contoh untuk demo')
on conflict (id) do nothing;

-- Skala 20 px/m: 40 m x 25 m = 800 x 500 px
insert into public.floors (id, building_id, name, level, width_m, height_m, scale_px_per_m) values
  ('00000000-0000-4000-c000-000000000001', '00000000-0000-4000-b000-000000000001', 'Lantai 1', 1, 40, 25, 20),
  ('00000000-0000-4000-c000-000000000002', '00000000-0000-4000-b000-000000000001', 'Lantai 2', 2, 40, 25, 20)
on conflict (id) do nothing;

insert into public.rooms (id, floor_id, name, type, polygon, color) values
  ('00000000-0000-4000-d000-000000000001', '00000000-0000-4000-c000-000000000001', 'Ruang Server', 'ruang_server',
   '[{"x":20,"y":20},{"x":180,"y":20},{"x":180,"y":160},{"x":20,"y":160}]', '#fde68a'),
  ('00000000-0000-4000-d000-000000000002', '00000000-0000-4000-c000-000000000001', 'Lobi', 'aula',
   '[{"x":200,"y":20},{"x":560,"y":20},{"x":560,"y":260},{"x":200,"y":260}]', '#bfdbfe'),
  ('00000000-0000-4000-d000-000000000003', '00000000-0000-4000-c000-000000000001', 'Kantor Administrasi', 'kantor',
   '[{"x":580,"y":20},{"x":780,"y":20},{"x":780,"y":260},{"x":580,"y":260}]', '#bbf7d0'),
  ('00000000-0000-4000-d000-000000000004', '00000000-0000-4000-c000-000000000001', 'Koridor', 'koridor',
   '[{"x":20,"y":280},{"x":780,"y":280},{"x":780,"y":340},{"x":20,"y":340}]', '#e5e7eb'),
  ('00000000-0000-4000-d000-000000000005', '00000000-0000-4000-c000-000000000002', 'Ruang Rapat Utama', 'ruang_rapat',
   '[{"x":20,"y":20},{"x":380,"y":20},{"x":380,"y":260},{"x":20,"y":260}]', '#fbcfe8'),
  ('00000000-0000-4000-d000-000000000006', '00000000-0000-4000-c000-000000000002', 'Ruang Dosen', 'kantor',
   '[{"x":400,"y":20},{"x":780,"y":20},{"x":780,"y":260},{"x":400,"y":260}]', '#bbf7d0')
on conflict (id) do nothing;

insert into public.devices (id, floor_id, room_id, type, name, brand, model, serial_number, mac_address, ip_address, pos_x, pos_y, mount, status, install_date) values
  ('00000000-0000-4000-e000-000000000001', '00000000-0000-4000-c000-000000000001', '00000000-0000-4000-d000-000000000001', 'switch', 'SW-CORE-01', 'MikroTik', 'CRS326-24G-2S+', 'SN-CRS-0001', '48:8F:5A:00:00:01', '10.10.0.2', 60, 60, 'rack', 'active', '2025-01-10'),
  ('00000000-0000-4000-e000-000000000002', '00000000-0000-4000-c000-000000000002', '00000000-0000-4000-d000-000000000005', 'switch', 'SW-L2-01', 'TP-Link', 'TL-SG3428', 'SN-TPL-0002', '48:8F:5A:00:00:02', '10.10.0.3', 200, 140, 'wall', 'active', '2025-01-12'),
  ('00000000-0000-4000-e000-000000000011', '00000000-0000-4000-c000-000000000001', '00000000-0000-4000-d000-000000000002', 'access_point', 'AP-L1-LOBI-1', 'Ubiquiti', 'U6 Pro', 'SN-U6P-0011', 'F4:92:BF:00:00:11', '10.10.1.11', 300, 140, 'ceiling', 'active', '2025-02-01'),
  ('00000000-0000-4000-e000-000000000012', '00000000-0000-4000-c000-000000000001', '00000000-0000-4000-d000-000000000002', 'access_point', 'AP-L1-LOBI-2', 'Ubiquiti', 'U6 Pro', 'SN-U6P-0012', 'F4:92:BF:00:00:12', '10.10.1.12', 470, 140, 'ceiling', 'active', '2025-02-01'),
  ('00000000-0000-4000-e000-000000000013', '00000000-0000-4000-c000-000000000001', '00000000-0000-4000-d000-000000000003', 'access_point', 'AP-L1-ADM', 'Ubiquiti', 'U6 Lite', 'SN-U6L-0013', 'F4:92:BF:00:00:13', '10.10.1.13', 680, 140, 'ceiling', 'maintenance', '2025-02-03'),
  ('00000000-0000-4000-e000-000000000014', '00000000-0000-4000-c000-000000000001', '00000000-0000-4000-d000-000000000004', 'access_point', 'AP-L1-KORIDOR', 'Ruijie', 'RG-RAP2200', 'SN-RJ-0014', 'F4:92:BF:00:00:14', '10.10.1.14', 400, 310, 'ceiling', 'active', '2025-02-05'),
  ('00000000-0000-4000-e000-000000000021', '00000000-0000-4000-c000-000000000002', '00000000-0000-4000-d000-000000000005', 'access_point', 'AP-L2-RAPAT', 'Aruba', 'AP-515', 'SN-ARB-0021', 'F4:92:BF:00:00:21', '10.10.2.21', 200, 60, 'ceiling', 'active', '2025-03-01'),
  ('00000000-0000-4000-e000-000000000022', '00000000-0000-4000-c000-000000000002', '00000000-0000-4000-d000-000000000006', 'access_point', 'AP-L2-DOSEN', 'Aruba', 'AP-505', 'SN-ARB-0022', 'F4:92:BF:00:00:22', '10.10.2.22', 590, 140, 'ceiling', 'active', '2025-03-01')
on conflict (id) do nothing;

-- AP-L1-LOBI-1 & AP-L1-KORIDOR sengaja sama-sama channel 6 (contoh bentrok)
insert into public.ap_radios (device_id, band, channel, channel_width, tx_power_dbm, ssid_list, max_clients) values
  ('00000000-0000-4000-e000-000000000011', '2.4GHz', 1, 20, 17, '{PUSTIK-STAFF,PUSTIK-GUEST}', 100),
  ('00000000-0000-4000-e000-000000000011', '5GHz', 36, 80, 20, '{PUSTIK-STAFF,PUSTIK-GUEST}', 200),
  ('00000000-0000-4000-e000-000000000012', '2.4GHz', 11, 20, 17, '{PUSTIK-STAFF,PUSTIK-GUEST}', 100),
  ('00000000-0000-4000-e000-000000000012', '5GHz', 149, 80, 20, '{PUSTIK-STAFF,PUSTIK-GUEST}', 200),
  ('00000000-0000-4000-e000-000000000013', '2.4GHz', 6, 20, 15, '{PUSTIK-STAFF}', 60),
  ('00000000-0000-4000-e000-000000000013', '5GHz', 52, 40, 18, '{PUSTIK-STAFF}', 120),
  ('00000000-0000-4000-e000-000000000014', '2.4GHz', 6, 20, 17, '{PUSTIK-GUEST}', 80),
  ('00000000-0000-4000-e000-000000000014', '5GHz', 36, 40, 18, '{PUSTIK-GUEST}', 150),
  ('00000000-0000-4000-e000-000000000021', '2.4GHz', 1, 20, 17, '{PUSTIK-STAFF}', 100),
  ('00000000-0000-4000-e000-000000000021', '5GHz', 100, 80, 21, '{PUSTIK-STAFF}', 250),
  ('00000000-0000-4000-e000-000000000022', '2.4GHz', 3, 20, 17, '{PUSTIK-STAFF}', 100),
  ('00000000-0000-4000-e000-000000000022', '5GHz', 157, 80, 21, '{PUSTIK-STAFF}', 200);

insert into public.cables (floor_id, from_device_id, to_device_id, cable_type, path, from_port, to_port, label, color) values
  ('00000000-0000-4000-c000-000000000001', '00000000-0000-4000-e000-000000000001', '00000000-0000-4000-e000-000000000011', 'Cat6',
   '[{"x":60,"y":60},{"x":190,"y":60},{"x":190,"y":140},{"x":300,"y":140}]', 'ether2', 'eth0', 'L1-01', '#2563eb'),
  ('00000000-0000-4000-c000-000000000001', '00000000-0000-4000-e000-000000000001', '00000000-0000-4000-e000-000000000012', 'Cat6',
   '[{"x":60,"y":60},{"x":190,"y":60},{"x":190,"y":270},{"x":470,"y":270},{"x":470,"y":140}]', 'ether3', 'eth0', 'L1-02', '#2563eb'),
  ('00000000-0000-4000-c000-000000000001', '00000000-0000-4000-e000-000000000001', '00000000-0000-4000-e000-000000000013', 'Cat6A',
   '[{"x":60,"y":60},{"x":190,"y":60},{"x":190,"y":270},{"x":680,"y":270},{"x":680,"y":140}]', 'ether4', 'eth0', 'L1-03', '#7c3aed'),
  ('00000000-0000-4000-c000-000000000001', '00000000-0000-4000-e000-000000000001', '00000000-0000-4000-e000-000000000014', 'Cat5e',
   '[{"x":60,"y":60},{"x":60,"y":310},{"x":400,"y":310}]', 'ether5', 'eth0', 'L1-04', '#64748b'),
  ('00000000-0000-4000-c000-000000000002', '00000000-0000-4000-e000-000000000002', '00000000-0000-4000-e000-000000000021', 'Cat6',
   '[{"x":200,"y":140},{"x":200,"y":60}]', 'port1', 'eth0', 'L2-01', '#2563eb'),
  ('00000000-0000-4000-c000-000000000002', '00000000-0000-4000-e000-000000000002', '00000000-0000-4000-e000-000000000022', 'Cat6',
   '[{"x":200,"y":140},{"x":200,"y":270},{"x":590,"y":270},{"x":590,"y":140}]', 'port2', 'eth0', 'L2-02', '#2563eb');

-- Hubungkan AP contoh ke katalog model bawaan (dibuat oleh migrasi ap_models_coverage)
update public.devices d set ap_model_id = m.id
from public.ap_models m
where d.type = 'access_point' and d.ap_model_id is null and m.organization_id is null
  and lower(d.brand) = lower(m.brand) and lower(d.model) = lower(m.model);

-- Hubungkan switch/router contoh ke katalog network_models (dibuat oleh migrasi network_models_catalog)
update public.devices d set network_model_id = m.id
from public.network_models m
where d.type in ('switch', 'router') and d.network_model_id is null and m.organization_id is null
  and m.device_type = d.type and lower(d.brand) = lower(m.brand)
  and (lower(d.model) = lower(m.model)
       or lower(m.model) = 'tl-' || lower(d.model) or lower(d.model) = 'tl-' || lower(m.model)
       or (length(d.model) >= 8 and lower(m.model) like lower(d.model) || '%'));
