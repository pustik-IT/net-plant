-- =====================================================================
-- Katalog lengkap access point Ruijie (Reyee + Enterprise/Cloud)
-- Sumber: datasheet resmi Ruijie (eo-sgp-cos.ruijie.com, 2026-03-11) & halaman produk ruijie.com.
-- TX = daya terkonduksi maksimum gabungan (combined) per band; gain dalam dBi.
-- NULL = tidak dipublikasikan pada sumber resmi yang ditemukan → isi manual bila perlu.
-- =====================================================================
insert into public.ap_models (organization_id, brand, model, wifi_standard, max_tx_24, max_tx_5, max_tx_6, gain_24, gain_5, gain_6, max_clients, coverage_area_m2, datasheet_url, notes) values
  (null, 'Ruijie', 'RG-RAP73HD', 'Wi-Fi 7', 31, 31, 29, 3, 4, 5, 1024, 190, 'https://eo-sgp-cos.ruijie.com/Document/pdf/2026/3/11/RG-RAP73HD_Datasheet_Official_2026-03-11.pdf', 'Reyee · plafon · tri-band'),
  (null, 'Ruijie', 'RG-RAP73Pro', 'Wi-Fi 7', 25, 25.7, 22.7, 3.6, 5.9, 5.2, 600, 145, 'https://eo-sgp-cos.ruijie.com/Document/pdf/2026/3/11/RG-RAP73Pro_Datasheet_Official_2026-03-11.pdf', 'Reyee SME · plafon · tri-band'),
  (null, 'Ruijie', 'RG-RAP72Pro', 'Wi-Fi 7', 27, 29.7, null, 3, 4, null, 511, 145, 'https://s3.amazonaws.com/zcom-media/sites/a0iE000000L4djCIAR/media/mediamanager/RG-RAP72Pro_Datasheet_Official_2025-10-20.pdf', 'Reyee · plafon'),
  (null, 'Ruijie', 'RG-RAP72', 'Wi-Fi 7', 25, 25.7, null, 3.23, 4.44, null, 511, 140, 'https://www.gam-service.it/images/pdf/RGRAP72.pdf', 'Reyee · plafon'),
  (null, 'Ruijie', 'RG-RAP72-Wall', 'Wi-Fi 7', 20, 21.7, null, 2.84, 4.56, null, null, null, 'https://puretechsecurity.co.uk/mwdownloads/download/link/id/8048/', 'Reyee SME · dinding'),
  (null, 'Ruijie', 'RG-RAP72Pro-OD', 'Wi-Fi 7', 26, 27.7, null, 3.62, 6.28, null, 511, null, 'https://eo-sgp-cos.ruijie.com/Document/pdf/2026/3/11/RG-RAP72Pro-OD_Datasheet_Official_2026-03-11.pdf', 'Reyee · outdoor/indoor'),
  (null, 'Ruijie', 'RG-RAP62', 'Wi-Fi 6', 24, 25.7, null, 3.13, 4.58, null, 256, 125, 'https://eo-sgp-cos.ruijie.com/Document/pdf/2026/3/11/RG-RAP62_Datasheet_Official_2026-03-11.pdf', 'Reyee · plafon'),
  (null, 'Ruijie', 'RG-RAP2266', 'Wi-Fi 6', 28, 29.7, null, 3.53, 5.15, null, 512, 145, 'https://eo-sgp-cos.ruijie.com/Document/pdf/2026/3/11/RG-RAP2266_Datasheet_Official_2026-03-11.pdf', 'Reyee · plafon'),
  (null, 'Ruijie', 'RG-RAP2260(H)', 'Wi-Fi 6', 32, 32, null, 3, 4, null, null, 190, 'https://s3.amazonaws.com/zcom-media/sites/a0iE000000L4djCIAR/media/mediamanager/RG-RAP2260_H__Datasheet_Official_2025-10-20.pdf', 'Reyee · plafon'),
  (null, 'Ruijie', 'RG-RAP2260(G)', 'Wi-Fi 6', 26, 26, null, 3, 3, null, 256, 120, 'https://eo-sgp-cos.ruijie.com/Document/pdf/2026/3/11/RG-RAP2260(G)_Datasheet_Official_2026-03-11.pdf', 'Reyee · plafon'),
  (null, 'Ruijie', 'RG-RAP2260(E)', 'Wi-Fi 6', 29, 29, null, 3, 3, null, 256, 190, 'https://eo-sgp-cos.ruijie.com/Document/pdf/2026/3/11/RG-RAP2260(E)_Datasheet_Official_2026-03-11.pdf', 'Reyee · plafon'),
  (null, 'Ruijie', 'RG-RAP2260', 'Wi-Fi 6', 28, 29.7, null, 3, 3, null, 512, 145, 'https://eo-sgp-cos.ruijie.com/Document/pdf/2026/3/11/RG-RAP2260_Datasheet_Official_2026-03-11.pdf', 'Reyee · plafon · Multi-G'),
  (null, 'Ruijie', 'RG-RAP1261', 'Wi-Fi 6', 21, 21, null, 3, 3, null, 256, 45, 'https://eo-sgp-cos.ruijie.com/Document/pdf/2026/3/11/RG-RAP1261_Datasheet_Official_2026-03-11.pdf', 'Reyee · wall plate'),
  (null, 'Ruijie', 'RG-RAP1260', 'Wi-Fi 6', 21, 21, null, 3, 3, null, null, null, 'https://www.securitywholesalers.com.au/wp-content/uploads/2026/11/RG-RAP1260-Datasheet.pdf', 'Reyee · wall plate'),
  (null, 'Ruijie', 'RG-RAP62-Wall', 'Wi-Fi 6', 21, 21, null, 4.08, 5.4, null, 256, 55, 'https://eo-sgp-cos.ruijie.com/Document/pdf/2026/3/11/RG-RAP62-Wall_Datasheet_Official_2026-03-11.pdf', 'Reyee SME · wall plate'),
  (null, 'Ruijie', 'RG-RAP62-Wall-Lite', 'Wi-Fi 6', 21, 21, null, 3.07, 4.42, null, 256, null, 'https://www.securitywholesalers.com.au/wp-content/uploads/2026/11/RG-RAP62-WALL-LITE-Datasheet.pdf', 'Reyee SME · wall plate'),
  (null, 'Ruijie', 'RG-RAP62-OD', 'Wi-Fi 6', 26, 27.7, null, 4, 6.5, null, 512, null, 'https://eo-sgp-cos.ruijie.com/Document/pdf/2026/3/11/RG-RAP62-OD_Datasheet_Official_2026-03-11.pdf', 'Reyee · outdoor/indoor'),
  (null, 'Ruijie', 'RG-RAP6262', 'Wi-Fi 6', 29, 30.7, null, 3, 4, null, 512, null, 'https://eo-sgp-cos.ruijie.com/Document/pdf/2026/3/11/RG-RAP6262_Datasheet_Official_2026-03-11.pdf', 'Reyee · outdoor omni'),
  (null, 'Ruijie', 'RG-RAP6262(G)', 'Wi-Fi 6', 29, 28, null, 3, 3, null, 256, null, 'https://eo-sgp-cos.ruijie.com/Document/pdf/2026/3/11/RG-RAP6262(G)_Datasheet_Official_2026-03-11.pdf', 'Reyee · outdoor omni'),
  (null, 'Ruijie', 'RG-RAP6260(H)', 'Wi-Fi 6', 32, 32, null, 3, 4, null, 512, null, 'https://eo-sgp-cos.ruijie.com/Document/pdf/2026/3/11/RG-RAP6260(H)_Datasheet_Official_2026-03-11.pdf', 'Reyee · outdoor omni'),
  (null, 'Ruijie', 'RG-RAP6260(H)-D', 'Wi-Fi 6', 32, 32, null, 10, 9, null, 512, null, 'https://eo-sgp-cos.ruijie.com/Document/pdf/2026/3/11/RG-RAP6260(H)-D_Datasheet_Official_2026-03-11.pdf', 'Reyee · outdoor DIREKSIONAL (50°/60°) — estimasi coverage lingkaran tidak berlaku'),
  (null, 'Ruijie', 'RG-RAP6260(G)', 'Wi-Fi 6', 29, 28, null, 4, 6, null, 256, null, 'https://eo-sgp-cos.ruijie.com/Document/pdf/2026/3/11/RG-RAP6260(G)_Datasheet_Official_2026-03-11.pdf', 'Reyee · outdoor omni'),
  (null, 'Ruijie', 'RG-RAP2200(F)', 'Wi-Fi 5', 18, 18, null, 2, 2, null, 110, null, 'https://reyee.ruijie.com/en-global/products/reyee-wireless/reyee-indoor-ap/rg-rap2200e/', 'Reyee · plafon · TX dari EIRP ≤20 dBm − gain 2 dBi'),
  (null, 'Ruijie', 'RG-RAP1200(F)', 'Wi-Fi 5', 22, 21, null, 2, 2, null, 110, 30, 'https://storage.googleapis.com/subpreecha/2026/01/RG-RAP1200F_Datasheet.pdf', 'Reyee · wall plate'),
  (null, 'Ruijie', 'RG-RAP1200(P)', 'Wi-Fi 5', 20, 20, null, 2, 2, null, 110, null, 'https://aacgroup.com.my/uploads/product_pdf/RG-RAP1201 Reyee Wi-Fi 5 1267 Mbps Wall-mounted Access Point - 20230725(1).pdf', 'Reyee · wall plate · TX dari EIRP ≤21.8/22.1 dBm − gain 2 dBi'),
  (null, 'Ruijie', 'RG-RAP1201', 'Wi-Fi 5', 20, 20, null, 2, 2, null, 110, null, 'https://aacgroup.com.my/uploads/product_pdf/RG-RAP1201 Reyee Wi-Fi 5 1267 Mbps Wall-mounted Access Point - 20230725(1).pdf', 'Reyee · wall plate · TX dari EIRP ≤21.8/22.1 dBm − gain 2 dBi'),
  (null, 'Ruijie', 'RG-RAP6202(G)', 'Wi-Fi 5', 23, 23, null, 3, 4, null, 110, null, 'https://scoop.co.za/download/reyee/RG-RAP6202G.pdf', 'Reyee · outdoor omni · TX dari EIRP ≤26/27 dBm − gain'),
  (null, 'Ruijie', 'RG-RAP52-OD', 'Wi-Fi 5', 25, 24, null, 3, 4, null, null, null, 'https://www.dicomp.com.br/downloads/materiais_apoio/datasheet/34721-1.pdf', 'Reyee · outdoor/indoor'),
  (null, 'Ruijie', 'RG-APF1250', 'Wi-Fi 5', null, null, null, null, null, null, null, null, 'https://reyee.ruijie.com/en-global/products/e-lighten/rg-apf1250', 'Reyee e-Lighten · dinding · TX/gain belum tersedia, isi manual dari datasheet'),
  (null, 'Ruijie', 'RG-APF1260(MG-P)', 'Wi-Fi 6', null, null, null, null, null, null, null, null, 'https://reyee.ruijie.com/en-global/products/e-lighten/e-lighten-ap/wall-mount-ap/rg-apf1260mg-p/', 'Reyee e-Lighten · dinding · TX/gain belum tersedia, isi manual dari datasheet'),
  (null, 'Ruijie', 'RG-APF2260(MG)', 'Wi-Fi 6', null, null, null, null, null, null, null, null, 'https://reyee.ruijie.com/en-global/products/e-lighten/e-lighten-ap/ceiling-ap/rg-apf2260mg/', 'Reyee e-Lighten · plafon · TX/gain belum tersedia, isi manual dari datasheet'),
  (null, 'Ruijie', 'RG-AP880-L', 'Wi-Fi 6E', 27, 26, 26, 5, 5, 5, 1536, null, 'https://www.ruijie.com/products/wireless/indoor-access-points/rg-ap880-l', 'Enterprise cloud · indoor · tri-band'),
  (null, 'Ruijie', 'RG-AP880-E', 'Wi-Fi 6E', 27, 30, 26, 5.4, 5.2, 5.4, 1536, null, 'https://www.ruijie.com/ko-kr/products/wireless/indoor-access-points/rg-ap880-e', 'Enterprise · indoor · tri-band'),
  (null, 'Ruijie', 'RG-AP840-L', 'Wi-Fi 6', 27, 30, null, 5, 6, null, 1024, null, 'https://www.ruijie.com/products/wireless/indoor-access-points/rg-ap840-l', 'Enterprise cloud · indoor'),
  (null, 'Ruijie', 'RG-AP820-L(V3)', 'Wi-Fi 6', 26, 26, null, 2.8, 3.6, null, 512, null, 'https://th.ruijienetworks.com/products/wireless/cloud-managed-ap/RG-AP820-L-v3', 'Enterprise cloud · indoor'),
  (null, 'Ruijie', 'RG-AP820-L(V2)', 'Wi-Fi 6', 20, 20, null, 5, 5, null, null, null, 'https://www.ruijie.com/id-id/products/wireless/indoor-access-points/rg-ap820-l-v2', 'Enterprise cloud · indoor'),
  (null, 'Ruijie', 'RG-AP810-L', 'Wi-Fi 6', 26, 26, null, 2, 4, null, 256, null, 'https://pl.ruijienetworks.com/products/wireless/indoor-access-points/rg-ap810-l', 'Enterprise cloud · indoor'),
  (null, 'Ruijie', 'RG-AP720-L', 'Wi-Fi 5', null, null, null, 3, 3, null, null, null, 'https://www.ruijienetworks.com/products/wireless/cloud-managed-ap/RG-AP720L', 'Enterprise cloud · indoor · TX belum tersedia'),
  (null, 'Ruijie', 'RG-AP180P-L', 'Wi-Fi 6', 20, 20, null, 5, 5, null, null, null, 'https://www.ruijienetworks.com/products/wireless/cloud-managed-ap/RG-AP180P-L', 'Enterprise cloud · wall plate'),
  (null, 'Ruijie', 'RG-AP180', 'Wi-Fi 6', 20, 20, null, 2.5, 5.5, null, null, null, 'https://ruijie.com/ru-kz/products/wireless/wall-plate-access-points/rg-ap180', 'Enterprise · wall plate'),
  (null, 'Ruijie', 'RG-AP180(V3)', 'Wi-Fi 6', 21, 21, null, null, 2, null, 128, null, 'https://www.ruijie.com/ko-kr/products/wireless/wall-plate-access-points/rg-ap180-v3', 'Enterprise · wall plate · gain 2.4 GHz belum tersedia'),
  (null, 'Ruijie', 'RG-AP180-I', 'Wi-Fi 6', null, null, null, 5.2, 6, null, null, null, 'https://www.ruijie.com/es-es/products/wireless/wall-plate-access-points/rg-ap180-i', 'Enterprise · wall plate · TX belum tersedia'),
  (null, 'Ruijie', 'RG-AP1920', 'Wi-Fi 7', null, null, null, null, null, null, null, null, 'https://www.ruijie.com/ko-kr/products/wireless/wall-plate-access-points/rg-ap1920', 'Enterprise · wall plate · TX/gain belum tersedia'),
  (null, 'Ruijie', 'RG-AP9861-R', 'Wi-Fi 7', null, null, null, 3, 3, 3, null, null, 'https://www.ruijie.com/products/wireless/indoor-access-points/rg-ap9861-r', 'Enterprise · indoor · 5 radio · TX belum tersedia'),
  (null, 'Ruijie', 'RG-AP9220', 'Wi-Fi 7', null, null, null, 3, 3, null, null, null, 'https://ru.ruijienetworks.com/products/wireless/indoor-access-points/rg-ap9220', 'Enterprise · indoor · TX belum tersedia'),
  (null, 'Ruijie', 'RG-AP880-AR', 'Wi-Fi 6', null, null, null, 5.5, 7, null, null, null, 'https://www.ruijie.com/ko-kr/products/wireless/indoor-access-points/rg-ap880-ar', 'Enterprise · indoor high-density · TX belum tersedia'),
  (null, 'Ruijie', 'RG-AP850-AR(V3)', 'Wi-Fi 6', 27, 26, null, null, null, null, 1552, null, 'https://br.ruijienetworks.com/products/wireless/indoor-access-points/ap850arv3', 'Enterprise · indoor high-density · gain belum tersedia'),
  (null, 'Ruijie', 'RG-AP820-AR(V3)', 'Wi-Fi 6', 27, 26, null, 5.4, 5.2, null, null, null, 'https://www.ruijie.com/th-th/products/wireless/indoor-access-points/rg-ap820-ar-v3', 'Enterprise · indoor · TX dari datasheet distributor'),
  (null, 'Ruijie', 'RG-AP820-I', 'Wi-Fi 6', null, null, null, 5, 5.7, null, null, null, 'https://www.ruijie.com/ko-kr/products/wireless/indoor-access-points/rg-ap820-i', 'Enterprise · indoor · TX belum tersedia'),
  (null, 'Ruijie', 'RG-AP810-I', 'Wi-Fi 6', null, null, null, 2.8, 4.8, null, null, null, 'https://www.ruijie.com/th-th/products/wireless/indoor-access-points/rg-ap810-i', 'Enterprise · indoor · TX belum tersedia'),
  (null, 'Ruijie', 'RG-AP840-I(V2)', 'Wi-Fi 6', null, null, null, 5.9, null, null, null, null, 'https://es.ruijienetworks.com/products/wireless/indoor-access-points/RG-AP840-IV2', 'Enterprise · indoor · TX & gain 5 GHz belum tersedia'),
  (null, 'Ruijie', 'RG-AP680(CD)', 'Wi-Fi 6', 28, 28, null, 9, 9, null, 1024, null, 'https://th.ruijienetworks.com/products/wireless/cloud-managed-ap/ap680cd', 'Enterprise · outdoor DIREKSIONAL — estimasi coverage lingkaran tidak berlaku'),
  (null, 'Ruijie', 'RG-AP680-O(V3)', 'Wi-Fi 6', 28, 28, null, 4, 6, null, null, null, 'https://www.ruijie.com/ko-kr/products/wireless/outdoor-access-points/rg-ap680-o-v3', 'Enterprise · outdoor omni'),
  (null, 'Ruijie', 'RG-AP680P-L', 'Wi-Fi 6', 30, null, null, 5, 5.5, null, null, null, 'https://fr.ruijienetworks.com/products/wireless/cloud-managed-wireless//ap680pl', 'Enterprise cloud · outdoor omni · TX 5 GHz belum tersedia'),
  (null, 'Ruijie', 'RG-AP6920-D', 'Wi-Fi 7', null, null, null, 9, 15, null, null, null, 'https://www.ruijie.com/ko-kr/products/wireless/outdoor-access-points/rg-ap6920-d', 'Enterprise · outdoor DIREKSIONAL · TX belum tersedia')
on conflict (coalesce(organization_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(brand), lower(model)) do update set
  wifi_standard = excluded.wifi_standard, max_tx_24 = excluded.max_tx_24, max_tx_5 = excluded.max_tx_5, max_tx_6 = excluded.max_tx_6,
  gain_24 = excluded.gain_24, gain_5 = excluded.gain_5, gain_6 = excluded.gain_6, max_clients = excluded.max_clients,
  coverage_area_m2 = excluded.coverage_area_m2, datasheet_url = excluded.datasheet_url, notes = excluded.notes;

-- Entri lama RG-RAP2200 (= RG-RAP2200(E)) diberi catatan sumber
update public.ap_models set notes = 'Reyee · plafon · RG-RAP2200(E) · TX dari EIRP ≤20 dBm − gain 2 dBi', max_clients = 110
where organization_id is null and brand = 'Ruijie' and model = 'RG-RAP2200';
