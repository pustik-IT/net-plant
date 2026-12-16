/**
 * Pengingat perawatan: garansi habis/akan habis, akhir dukungan vendor (EoL),
 * dan jadwal perawatan berikutnya yang terlewat/mendekat.
 */
export type MaintenanceKind = 'perbaikan' | 'penggantian' | 'upgrade_firmware' | 'inspeksi' | 'pembersihan' | 'konfigurasi' | 'lainnya'

export const KIND_LABEL: Record<MaintenanceKind, string> = {
  perbaikan: 'Perbaikan',
  penggantian: 'Penggantian',
  upgrade_firmware: 'Upgrade firmware',
  inspeksi: 'Inspeksi',
  pembersihan: 'Pembersihan',
  konfigurasi: 'Konfigurasi',
  lainnya: 'Lainnya',
}

export type ReminderKind = 'garansi' | 'eol' | 'jadwal'
export type Reminder = {
  deviceId: string
  deviceName: string
  kind: ReminderKind
  date: string
  /** hari dari hari ini; negatif = sudah lewat */
  days: number
  overdue: boolean
  text: string
}

const DAY = 86_400_000
/** Selisih hari kalender (tanggal ISO 'YYYY-MM-DD'), bebas zona waktu */
export function daysBetween(fromIso: string, toIso: string): number {
  const a = Date.UTC(+fromIso.slice(0, 4), +fromIso.slice(5, 7) - 1, +fromIso.slice(8, 10))
  const b = Date.UTC(+toIso.slice(0, 4), +toIso.slice(5, 7) - 1, +toIso.slice(8, 10))
  return Math.round((b - a) / DAY)
}

export const todayIso = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

type Dev = { id: string; name: string; warranty_until: string | null; eol_date: string | null; status: string }
type Log = { device_id: string; performed_at: string; next_due: string | null }

export const WINDOW = { garansi: 90, eol: 180, jadwal: 30 }

export function reminders(devices: Dev[], logs: Log[], today = todayIso()): Reminder[] {
  const out: Reminder[] = []
  const rel = (days: number) => (days < 0 ? `${-days} hari lalu` : days === 0 ? 'hari ini' : `${days} hari lagi`)
  for (const d of devices) {
    if (d.status === 'inactive') continue
    if (d.warranty_until) {
      const days = daysBetween(today, d.warranty_until)
      if (days <= WINDOW.garansi)
        out.push({ deviceId: d.id, deviceName: d.name, kind: 'garansi', date: d.warranty_until, days, overdue: days < 0, text: days < 0 ? `Garansi habis ${rel(days)}` : `Garansi berakhir ${rel(days)}` })
    }
    if (d.eol_date) {
      const days = daysBetween(today, d.eol_date)
      if (days <= WINDOW.eol)
        out.push({ deviceId: d.id, deviceName: d.name, kind: 'eol', date: d.eol_date, days, overdue: days < 0, text: days < 0 ? 'Sudah tidak didukung vendor (EoL) — rencanakan penggantian' : `Akhir dukungan vendor ${rel(days)}` })
    }
  }
  // jadwal berikutnya: ambil dari log TERBARU tiap perangkat saja
  const latest = new Map<string, Log>()
  for (const l of logs) {
    const p = latest.get(l.device_id)
    if (!p || l.performed_at > p.performed_at) latest.set(l.device_id, l)
  }
  const byId = new Map(devices.map((d) => [d.id, d]))
  for (const l of latest.values()) {
    const d = byId.get(l.device_id)
    if (!d || !l.next_due || d.status === 'inactive') continue
    const days = daysBetween(today, l.next_due)
    if (days <= WINDOW.jadwal) out.push({ deviceId: d.id, deviceName: d.name, kind: 'jadwal', date: l.next_due, days, overdue: days < 0, text: days < 0 ? `Perawatan terjadwal terlewat ${-days} hari` : `Perawatan terjadwal ${rel(days)}` })
  }
  return out.sort((a, b) => a.days - b.days)
}

/** Status garansi untuk badge */
export function warrantyStatus(until: string | null, today = todayIso()): 'none' | 'active' | 'soon' | 'expired' {
  if (!until) return 'none'
  const days = daysBetween(today, until)
  return days < 0 ? 'expired' : days <= WINDOW.garansi ? 'soon' : 'active'
}
