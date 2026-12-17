# NetPlant — Layout Jaringan Gedung

Aplikasi web untuk memetakan **jalur kabel internet**, **tata letak access point (AP)**, dan **inventaris perangkat jaringan** di atas denah gedung, lengkap dengan pencatatan **data channel Wi-Fi** tiap AP dan deteksi bentrok channel.

Dibangun dengan React + TypeScript + Konva, dengan backend Supabase (Postgres, Auth, Storage, Realtime, Row Level Security).

![Editor denah](docs/editor.png)

| Dashboard | Channel Planner |
| --- | --- |
| ![Dashboard](docs/dashboard.png) | ![Channel planner](docs/channel-planner.png) |

## Fitur

- **Gedung & lantai**: CRUD gedung/lantai, unggah gambar denah (PNG/JPG/WEBP/SVG), dan kalibrasi skala dengan dua titik.
- **Editor denah (kanvas)**
  - Zoom (scroll), geser, snap ke grid (0,25–2 m), serta layer Ruangan/Perangkat/Kabel/Label/Coverage yang bisa ditampilkan atau disembunyikan.
  - Tambah perangkat dengan klik atau drag & drop dari panel. Perangkat inventaris yang belum ditempatkan bisa diseret langsung ke denah.
  - Gambar jalur kabel (polyline) dari perangkat A ke B. Panjang kabel dihitung otomatis dari skala, warna mengikuti jenis kabel (Cat5e/Cat6/Cat6A/Fiber), dan titik belok bisa diedit.
  - Gambar ruangan (poligon). Perangkat otomatis terhubung ke ruangan tempatnya berada.
  - Ukur jarak, lingkaran coverage AP, dan mode **warna per channel** untuk melihat interferensi.
  - Undo/redo, autosave dengan indikator "tersimpan", dan sinkronisasi realtime antar teknisi.
  - Ekspor **PNG** dan **PDF** (denah, legenda, daftar perangkat, daftar kabel).
  - Shortcut: `V` pilih, `C` kabel, `R` ruangan, `M` ukur, `K` kalibrasi, `A` tambah AP, `0` fit, `Esc` batal, `Del` lepas/hapus, `Ctrl+Z`/`Ctrl+Y`.
- **Coverage sinyal dari spesifikasi AP**: katalog model AP (TX maksimum & gain antena per band, diisi dari datasheet vendor; bisa ditambah atau disalin per organisasi). Radius dihitung otomatis dari TX radio + gain antena (EIRP), band/channel, dan lingkungan lantai (terbuka/kantor/padat) memakai model redaman indoor ITU-R P.1238. Hasilnya tampil sebagai heatmap sinyal kuat (≥ −60 dBm), baik (≥ −67 dBm), dan batas (≥ −75 dBm). Mode radius manual tetap tersedia per AP.
- **Katalog bawaan**: Ubiquiti U6 series, Aruba AP-505/515, dan **56 model Ruijie** (Reyee Wi-Fi 7/6/5 plafon, wall plate, outdoor, e-Lighten; serta Enterprise RG-AP seri 180/810/820/840/850/880/9xxx/680/6920). Halaman katalog punya pencarian dan filter merek/standar. Nilai yang tidak dipublikasikan vendor dibiarkan kosong dan diberi catatan; model direksional (mis. RG-RAP6260(H)-D, RG-AP680(CD)) ditandai karena estimasi coverage berbentuk lingkaran tidak mewakili sektor antenanya.
- **Peta port**: daftar port tiap perangkat (dibuat otomatis dari katalog atau manual, mis. patch panel 24 port), kabel terhubung ke port tertentu, satu port hanya untuk satu kabel, tampilan panel depan berwarna (terpakai/kosong/PoE).
- **Dinding & material**: alat "Gambar dinding" (W) di editor denah dengan 6 material (gipsum, kaca, kayu, bata plester, beton, logam/lift) dan redaman tipikal per band. Heatmap coverage mengurangi sinyal untuk setiap dinding yang ditembus; lingkungan lantai "Dinding digambar" memakai redaman jarak ≈ ruang bebas agar dinding tidak dihitung dua kali. Heatmap dihitung sekali ke kanvas tersembunyi sehingga zoom/geser tetap ringan.
- **Pemakaian PoE**: konsumsi daya per AP (isian perangkat → katalog → estimasi per standar Wi-Fi), sumber daya ditelusuri lewat kabel termasuk melewati patch panel (port patch panel bisa dipakai 2 kabel: depan & belakang), rekap beban vs budget PoE switch di Dashboard dan tab Port dengan status aman / hampir penuh (≥ 80%) / melebihi budget.
- **IP, VLAN & SSID** (menu *IP & VLAN*): VLAN dengan subnet CIDR, gateway & rentang DHCP (divalidasi di database), pemakaian IP statis per subnet, IP bebas berikutnya, daftar perangkat yang IP-nya di luar semua subnet, SSID ↔ VLAN/band/keamanan, dan mode VLAN per port (access/trunk, PVID, VLAN tagged). Form perangkat menampilkan VLAN dari IP yang diketik.
- **Perawatan & garansi**: tab *Perawatan* di detail perangkat untuk mencatat perbaikan, penggantian, upgrade firmware (versi firmware perangkat ikut diperbarui otomatis), inspeksi, dll. beserta biaya, downtime, dan jadwal berikutnya. Tanggal garansi & akhir dukungan vendor (EoL) per perangkat. Dashboard menampilkan pengingat: garansi habis/≤ 90 hari, EoL ≤ 180 hari, jadwal perawatan terlewat/≤ 30 hari.
- **Topologi jaringan** (menu *Topologi*): diagram logis otomatis dari data kabel — router di puncak, lalu switch dan AP; patch panel dilipat menjadi tautan langsung ("via PP:5"), tautan cadangan/loop digambar putus-putus, label port di tiap tautan, filter per gedung, klik perangkat untuk detail, ekspor SVG.
- **Status online/offline otomatis**: agen kecil `tools/netplant-agent.py` (Python 3, tanpa dependensi) dijalankan di komputer dalam jaringan lokal; tiap 5 menit melakukan ping ke IP perangkat dan melapor ke Edge Function `agent` memakai token agen (dibuat admin di Pengaturan, hanya hash SHA-256 yang disimpan, bisa dicabut). Opsional `--scan` mengunggah scan WiFi ke WiFi Analyzer. Status tampil di Dashboard (perangkat offline + terakhir terlihat), Inventaris, dan detail perangkat; riwayat online/offline dicatat hanya saat status berubah. Server cloud tidak bisa menjangkau IP lokal, karena itu dipakai agen.
- **Laporan Kondisi Perangkat** (`/reports`): pilih periode (7/30 hari, bulan ini, bulan lalu) & gedung → ringkasan status, uptime & total waktu mati (dari riwayat agen pemantau), per gedung, 10 perangkat paling bermasalah, perawatan dalam periode (jumlah, biaya, downtime), serta pengingat garansi/EoL/jadwal. Ekspor PDF (dengan lampiran daftar perangkat) dan Excel (4 lembar).
- **Laporan Kapasitas Jaringan** (tab kedua di `/reports`): sisa port & pemakaian PoE tiap switch/router, IP statis per VLAN, kepadatan AP (m² per AP) & bentrok channel per lantai, plus daftar rekomendasi (≥ 75% waspada, ≥ 90% penuh). Ekspor PDF & Excel.
- **Katalog di editor denah**: saat memilih Switch, Router, atau Access Point di panel *Tambah perangkat*, muncul daftar model katalog (cari, filter merek, filter PoE untuk switch) beserta ringkasan spesifikasi. Model yang dipilih langsung terisi merek/model/tautan katalog; untuk switch & router **port dibuat otomatis** dari spesifikasi (RJ45, SFP/SFP+, port PoE) sehingga kabel bisa langsung disambung ke port dan pemakaian PoE terhitung.
- **Kualitas data**: Dashboard menampilkan *Data perlu dirapikan* — channel di luar regulasi Indonesia (5 GHz hanya 36–64 & 149–161, termasuk kanal lebar yang melewati batas), TX power tidak lazim untuk AP indoor (> 23 dBm), perangkat jaringan tanpa IP, dan perangkat tanpa model katalog. Form radio memberi peringatan yang sama saat diisi.
- **Cadangan data**: Admin bisa mengunduh seluruh data organisasi sebagai JSON dari **Pengaturan → Cadangan data**; backup database lengkap terenkripsi berjalan mingguan lewat GitHub Actions (lihat Deploy).
- **Estimasi biaya (BOM)** (`/cost`): daftar material otomatis — perangkat per merek/model, kabel per tipe (panjang jalur di denah + cadangan %), konektor RJ45/fiber (2 per jalur), plus item lain/jasa manual. Harga satuan diisi langsung di tabel dan disimpan per organisasi (`price_items`) untuk dipakai ulang; cakupan per gedung/lantai, PPN bisa diatur. Ekspor ke Excel (dengan rumus) dan PDF.
- **Validasi site survey**: alat *Titik survey* (S) di editor denah — klik lokasi pengukuran lalu isi dBm terukur atau impor hasil scan. Titik tampil di denah dengan warna sinyal terukur dan selisih terhadap prediksi heatmap; panel kiri menghitung rata-rata selisih & MAE, memberi saran, dan menyarankan lingkungan lantai yang paling cocok dengan data lapangan (bisa langsung diterapkan).
- **Label QR**: cetak lembar label A4 (3 ukuran: 38×21, 50×30, 70×37 mm) untuk perangkat & kabel dari Inventaris, detail perangkat, atau panel kabel. QR membuka data perangkat (`/inventory?device=…`) atau kabel di denah (`/floors/…?cable=…`); bila belum login, setelah login pengguna langsung diarahkan ke tautan tersebut.
- **Bentrok berbasis sinyal & rencana channel otomatis** (Channel Planner → pilih lantai): sinyal antar-AP diperkirakan dari link budget, lingkungan lantai dan dinding; dua AP bentrok bila frekuensinya bertumpuk dan saling terdengar ≥ −82 dBm. Rencana channel memakai pewarnaan graf greedy dengan memperhitungkan jaringan luar dari scan lantai, patuh regulasi Indonesia, dan bisa diterapkan sekaligus.
- **WiFi Analyzer**: impor hasil scan lapangan dari aplikasi Android *WiFiAnalyzer* (Export), `netsh wlan show networks mode=bssid` (Windows), `nmcli` (Linux) atau CSV. Menampilkan grafik spektrum, status tiap channel (aman/sedang/padat), AP kita yang terganggu, dan rekomendasi channel per AP yang patuh regulasi Indonesia (2.4 GHz ch 1–13; 5 GHz ch 36–64 & 149–161; 6 GHz 5925–6425 MHz indoor). Browser tidak bisa memindai WiFi sendiri, jadi scan dilakukan dengan HP/laptop lalu hasilnya diunggah. Contoh berkas: `docs/contoh-scan/`.
- **Katalog switch & router**: 117 model bawaan dari Ruijie (Reyee ES/NBS/EG, Enterprise S2910/CS83/S5310), MikroTik, TP-Link (unmanaged, Easy Smart, Omada), Ubiquiti UniFi/EdgeRouter, Cisco (CBS, Catalyst 1000/9200L, ISR 1100), dan D-Link. Data per model: jumlah & kecepatan port RJ45, SFP/SFP+/25G+, port & budget PoE, layer, bentuk, switching capacity, kapasitas pengguna (router). Saat menambah switch/router, pilih model dari katalog untuk mengisi merek, model, dan ringkasan port secara otomatis.
- **Inventaris**: filter (gedung, lantai, tipe, status, merek), pencarian (nama/MAC/IP/serial), sorting, dan pagination. Validasi MAC & IP serta cek duplikat. Foto perangkat, riwayat perubahan, dan tombol "Lihat di denah".
- **Data channel AP**: banyak radio per AP (2.4/5/6 GHz), channel, lebar channel, TX power, SSID, dan maksimum klien. Validasi channel dilakukan di frontend **dan** database.
- **Channel Planner**: tabel channel per AP, deteksi bentrok (channel sama/tumpang tindih dalam radius ambang, default 15 m), grafik pemakaian channel, riwayat perubahan, dan laporan PDF.
- **Dashboard**: ringkasan gedung/lantai, AP aktif, total kabel per jenis, jumlah bentrok, perangkat maintenance/rusak, dan aktivitas terbaru.
- **Import/Export**: import CSV/Excel dengan template dan pratinjau validasi, serta export CSV/Excel.
- **Multi-user & multi-organisasi**: role `admin` / `teknisi` / `viewer` yang ditegakkan oleh RLS, undangan memakai kode organisasi, dan mode gelap.

## Teknologi

React 18 · Vite · TypeScript (strict) · Tailwind CSS v4 · react-konva · Zustand · TanStack Query · React Hook Form + Zod · Recharts · jsPDF · Supabase · Vitest · GitHub Actions

## Menjalankan secara lokal

```bash
git clone https://github.com/pustik-IT/net-plant.git
cd net-plant
npm install
cp .env.example .env   # isi VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY
npm run dev            # http://localhost:5173
```

### Menyiapkan database Supabase

1. Buat project di [supabase.com](https://supabase.com).
2. Terapkan migrasi:
   ```bash
   npx supabase login
   npx supabase link --project-ref <project-ref>
   npx supabase db push
   ```
   Alternatifnya, jalankan file di `supabase/migrations/` secara berurutan lewat SQL Editor.
3. (Opsional) Isi data contoh: jalankan `supabase/seed.sql` di SQL Editor. Seed membuat organisasi demo dengan **kode `DEMO2026`**.
4. Di **Authentication → URL Configuration**, isi *Site URL* dan *Redirect URLs* dengan URL aplikasi (mis. `http://localhost:5173` dan URL GitHub Pages/Vercel Anda), agar magic link & konfirmasi email berfungsi.
5. Salin *Project URL* dan *publishable/anon key* (Project Settings → API) ke `.env`.
6. (Untuk pemantauan status) Deploy Edge Function agen — fungsi ini memakai token agennya sendiri, jadi verifikasi JWT dimatikan:
   ```bash
   npx supabase functions deploy agent --no-verify-jwt
   ```
   Lalu di aplikasi: **Pengaturan → Agen pemantau** → buat token, unduh `netplant-agent.py`, jalankan di komputer dalam jaringan lokal.

### Cara kerja estimasi coverage

```
EIRP  = TX radio (dBm) + gain antena (dBi)
L(d)  = 20·log10(f MHz) + N·log10(d m) − 28          (ITU-R P.1238)
RSSI  = EIRP − margin(10 dB) − L(d)
```

`N` bergantung lingkungan: terbuka 22, kantor 30 (2.4 GHz) / 31 (5–6 GHz), padat 35/36. Bila radio tidak punya nilai TX/gain, nilai diambil dari katalog model (lalu default 17–20 dBm / 3 dBi). Ini estimasi perencanaan arah AP → klien, bukan pengganti site survey.

### Akun & role

- Saat **mendaftar tanpa kode**, user membuat organisasi baru dan otomatis menjadi **admin**.
- Saat **mendaftar dengan kode organisasi**, user bergabung sebagai **viewer**. Anggota pertama sebuah organisasi menjadi admin. Contoh: user pertama yang daftar dengan `DEMO2026` menjadi admin organisasi demo.
- Admin mengatur role anggota di menu **Pengaturan**.

| Role | Lihat | Tambah/ubah | Hapus & kelola anggota |
| --- | :---: | :---: | :---: |
| viewer | ✓ | | |
| teknisi | ✓ | ✓ | |
| admin | ✓ | ✓ | ✓ |

## Deploy

### GitHub Pages (otomatis)

1. Di repo GitHub: **Settings → Secrets and variables → Actions**, tambahkan `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`.
2. **Settings → Pages → Source: GitHub Actions**.
3. Push ke `main`. Workflow `deploy.yml` akan build (dengan `BASE_PATH=/<nama-repo>/`) lalu publish ke `https://<user>.github.io/<nama-repo>/`.
4. Tambahkan URL tersebut di Redirect URLs Supabase.

### Vercel

Import repo di Vercel, tambahkan dua environment variable di atas, lalu deploy. `vercel.json` sudah mengatur rewrite SPA.

### Menjaga sistem tetap hidup (keep-alive)

Workflow `.github/workflows/keepalive.yml` berjalan otomatis setiap hari (01:23 UTC = 08:23 WIB):

| Risiko | Aturan penyedia | Penanganan |
|---|---|---|
| Supabase ter-pause | Proyek paket Free di-pause bila aktivitas database terlalu sedikit selama 7 hari | Memanggil RPC `public.keepalive()` yang menulis 1 baris heartbeat di `private.keepalive` (5× retry). |
| Jadwal GitHub mati | Workflow terjadwal di repo publik dimatikan setelah 60 hari tanpa aktivitas repo | Mengaktifkan ulang dirinya lewat API, dan membuat commit kosong `chore: keepalive` bila commit terakhir > 45 hari (commit oleh `GITHUB_TOKEN` tidak memicu deploy). |
| Tidak ada yang tahu saat gagal | — | Bila ping gagal, run berstatus gagal dan GitHub mengirim email ke pemilik repo. Buka dashboard Supabase → **Resume project**. |

Syarat: secrets `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` (sama dengan untuk deploy). Uji manual: **Actions → Keep-alive → Run workflow**. Cek heartbeat terakhir di SQL editor: `select * from private.keepalive;`.

Aplikasi web di GitHub Pages bersifat statis dan tidak ikut "tidur". Satu-satunya jaminan penuh agar database tidak pernah di-pause adalah paket berbayar Supabase (Pro); keep-alive ini adalah cara untuk paket Free.

### Backup mingguan terenkripsi

Workflow `.github/workflows/backup.yml` menjalankan `pg_dump` (Postgres 17) setiap Senin 01:41 WIB, mengenkripsi hasilnya (AES-256, gpg) lalu menyimpannya sebagai artifact selama 90 hari. Enkripsi wajib karena artifact di repo publik bisa diunduh siapa pun yang login GitHub.

1. Supabase Dashboard → **Connect** → salin string **Session pooler** (berisi password database) → simpan sebagai secret `SUPABASE_DB_URL`.
2. Buat kata sandi panjang (≥ 16 karakter) → secret `BACKUP_PASSPHRASE`. **Simpan juga di tempat aman** — tanpa ini backup tidak bisa dibuka.
3. Uji: **Actions → Backup database → Run workflow**.

Memulihkan: `gpg -d netplant-<tanggal>.dump.gpg > netplant.dump` lalu `pg_restore --clean --if-exists --no-owner -d "<URL database>" netplant.dump`.

### Tes situs produksi (E2E)

Workflow `.github/workflows/e2e.yml` login ke situs produksi lalu membuka semua halaman lewat menu dan lewat URL langsung, setelah setiap deploy dan setiap hari. Bila ada layar error/kosong atau error JavaScript, run gagal dan GitHub mengirim email.

1. Daftarkan akun uji (mis. `netplant-test@…`), konfirmasi email, gabung ke organisasi dengan kode — perannya otomatis **Viewer** (hanya baca). Biarkan tetap Viewer.
2. Simpan sebagai secrets `E2E_EMAIL` dan `E2E_PASSWORD`.
3. Lokal: `E2E_EMAIL=… E2E_PASSWORD=… npm run test:e2e` (butuh `npx playwright install chromium`).

Screenshot kegagalan tidak disimpan di CI (bisa memuat data organisasi); jalankan lokal untuk melihatnya.

## Skema database

```mermaid
erDiagram
  organizations ||--o{ profiles : "anggota"
  organizations ||--o{ buildings : ""
  buildings ||--o{ floors : ""
  floors ||--o{ rooms : ""
  floors ||--o{ devices : "ditempatkan"
  rooms ||--o{ devices : ""
  devices ||--o{ ap_radios : "radio AP"
  floors ||--o{ cables : ""
  devices ||--o{ cables : "from/to"
  organizations ||--o{ change_logs : "audit"

  organizations {
    uuid id PK
    text name
    text join_code
  }
  profiles {
    uuid id PK
    uuid organization_id FK
    text full_name
    user_role role
  }
  buildings {
    uuid id PK
    text name
    text address
  }
  floors {
    uuid id PK
    uuid building_id FK
    text name
    int level
    text floorplan_path
    numeric scale_px_per_m
  }
  rooms {
    uuid id PK
    uuid floor_id FK
    text name
    room_type type
    jsonb polygon
  }
  devices {
    uuid id PK
    uuid floor_id FK
    uuid room_id FK
    device_type type
    text name
    text mac_address
    inet ip_address
    numeric pos_x
    numeric pos_y
    device_status status
  }
  ap_radios {
    uuid id PK
    uuid device_id FK
    wifi_band band
    int channel
    int channel_width
    numeric tx_power_dbm
  }
  cables {
    uuid id PK
    uuid floor_id FK
    uuid from_device_id FK
    uuid to_device_id FK
    cable_type cable_type
    jsonb path
    numeric length_m
  }
  change_logs {
    bigint id PK
    text table_name
    uuid record_id
    text action
    jsonb old_data
    jsonb new_data
  }
```

Catatan penting:

- Setiap tabel data memiliki `organization_id`, yang diisi otomatis oleh trigger dari induknya. RLS membatasi akses per organisasi dan role.
- `cables.length_m` dihitung oleh trigger dari `path` dan skala lantai. Panjang dihitung ulang otomatis saat skala dikalibrasi.
- Constraint memvalidasi channel per band (2.4 GHz: 1–13, 5 GHz: daftar channel resmi, 6 GHz: 1,5,…,233) dan lebar channel. MAC, IP, dan serial dibuat unik per organisasi.
- `change_logs` diisi trigger audit untuk gedung, lantai, perangkat, radio, dan kabel.
- Storage bucket privat `floorplans` dan `device-photos` memakai path `<organization_id>/…`.


Tabel tambahan (semuanya berisolasi per organisasi lewat RLS):

| Tabel | Isi |
|---|---|
| `ap_models`, `network_models` | Katalog model AP (spesifikasi radio, daya) dan switch/router (port, PoE budget) |
| `device_ports` | Port per perangkat (RJ45/SFP, PoE, mode VLAN access/trunk); dirujuk `cables.from_port_id/to_port_id` |
| `walls` | Dinding per lantai (polyline + material) untuk redaman di heatmap |
| `vlans`, `ssids` | Subnet/gateway/DHCP per VLAN, SSID per VLAN & band |
| `wifi_scans`, `wifi_scan_results` | Hasil scan WiFi Analyzer dan titik site survey (`pos_x/pos_y`) |
| `maintenance_logs` | Riwayat & jadwal perawatan; upgrade firmware memperbarui `devices.firmware` |
| `agent_tokens`, `device_monitor`, `device_status_events` | Token agen pemantau (hanya hash), status online/offline terakhir, riwayat perubahan status |
| `price_items` | Daftar harga satuan untuk estimasi biaya + item jasa manual |

## Struktur folder

```
├── .github/workflows/   ci.yml (lint, typecheck, test, build) · deploy.yml (GitHub Pages)
├── supabase/
│   ├── migrations/      skema, RLS, storage, realtime, trigger
│   ├── seed.sql         data contoh (kode organisasi DEMO2026)
│   └── config.toml
├── src/
│   ├── components/      ui/, layout/, charts/
│   ├── features/        api.ts (query hooks), auth/, devices/, editor/
│   ├── lib/             geometry, channel-utils, validators, exporters, storage
│   ├── pages/           Dashboard, Buildings, FloorEditor, Inventory, ChannelPlanner, Settings
│   ├── stores/          zustand (editor, theme)
│   └── types/           database.types.ts (hasil supabase gen types)
└── docs/                screenshot
```

## Skrip

| Perintah | Fungsi |
| --- | --- |
| `npm run dev` | server pengembangan |
| `npm run build` | build produksi ke `dist/` |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript |
| `npm test` | unit test (Vitest): panjang kabel, bentrok channel, coverage/link budget, validasi MAC/IP/channel, import, pesan error auth |

Untuk memperbarui tipe database setelah mengubah skema:

```bash
npx supabase gen types typescript --project-id <project-ref> > src/types/database.types.ts
```

## Keamanan

- Jangan commit `.env`. Hanya *publishable/anon key* yang dipakai di frontend. **Service role key tidak boleh** dipakai di aplikasi ini.
- Semua otorisasi ditegakkan di database (RLS + trigger penjaga role), bukan hanya di UI.
- Aktifkan **Leaked password protection** di Supabase Dashboard → Authentication → Providers/Password agar kata sandi yang pernah bocor ditolak.
- `npm audit` melaporkan 4 temuan *moderate* dari `write-excel-file → archiver-node → minimatch`. Kode itu hanya dipakai oleh versi Node.js pustaka tersebut; aplikasi memakai versi browser (`fflate`) dan modul rentan tidak ikut di bundel. Saran `npm audit fix --force` (turun ke versi lama) sengaja tidak diterapkan.

## Kontribusi

1. Fork lalu buat branch fitur: `git checkout -b fitur/nama-fitur`.
2. Pastikan `npm run lint && npm run typecheck && npm test` lulus.
3. Buat pull request dengan deskripsi perubahan.

## Lisensi

[MIT](LICENSE)
