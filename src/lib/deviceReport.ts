// Laporan Kondisi Perangkat: uptime dari riwayat status, ringkasan per gedung, perangkat bermasalah,
// perawatan & garansi. Murni fungsi (tanpa akses database) agar mudah diuji.
import { reminders, todayIso, type Reminder } from './maintenance'
import { deviceIssues } from './dataQuality'
import type { Band } from './channel-utils'

export interface RDevice {
  id: string
  name: string
  type: string
  status: string
  brand: string | null
  model: string | null
  ip_address: unknown
  ap_model_id: string | null
  network_model_id: string | null
  warranty_until: string | null
  eol_date: string | null
  install_date: string | null
  building: string | null
  floor: string | null
  ap_radios?: { id: string; band: Band; channel: number; channel_width: number; tx_power_dbm: number | null }[]
}
export interface RMonitor { device_id: string; enabled: boolean; online: boolean | null; last_seen_at: string | null }
export interface REvent { device_id: string; online: boolean; at: string }
export interface RLog { device_id: string; performed_at: string; next_due: string | null; kind: string; cost: number | null; downtime_minutes: number | null }

export interface Uptime {
  /** persen 0–100; null = tidak dipantau / tidak ada data */
  pct: number | null
  downMinutes: number
  /** berapa kali berubah dari online ke offline dalam periode */
  drops: number
}

/**
 * Uptime dalam [start, end]. Status awal = kebalikan dari event pertama di periode (event hanya dicatat saat berubah);
 * bila tidak ada event, status dianggap tetap seperti status pantauan saat ini.
 */
export function uptimeFor(events: REvent[], currentOnline: boolean | null, start: Date, end: Date): Uptime {
  const ev = events.filter((e) => +new Date(e.at) >= +start && +new Date(e.at) <= +end).sort((a, b) => +new Date(a.at) - +new Date(b.at))
  let state: boolean | null = ev.length ? !ev[0].online : currentOnline
  if (state == null) return { pct: null, downMinutes: 0, drops: 0 }
  let t = +start
  let down = 0
  let drops = 0
  for (const e of ev) {
    const at = +new Date(e.at)
    if (!state) down += at - t
    if (state && !e.online) drops++
    state = e.online
    t = at
  }
  if (!state) down += +end - t
  const total = +end - +start
  return { pct: total > 0 ? Math.round((1 - down / total) * 1000) / 10 : null, downMinutes: Math.round(down / 60000), drops }
}

export interface BuildingRow {
  building: string
  total: number
  active: number
  broken: number
  maintenance: number
  inactive: number
  monitored: number
  offlineNow: number
  avgUptime: number | null
}

export interface DeviceRow extends Uptime {
  id: string
  name: string
  type: string
  status: string
  location: string
  model: string
  monitored: boolean
  onlineNow: boolean | null
  lastSeen: string | null
  maintCount: number
  maintCost: number
  issues: string[]
  ageYears: number | null
}

export interface DeviceReport {
  start: string
  end: string
  totals: { devices: number; byStatus: Record<string, number>; monitored: number; onlineNow: number; offlineNow: number; avgUptime: number | null; downMinutes: number; drops: number }
  maintenance: { count: number; cost: number; downtimeMinutes: number; byKind: Record<string, number> }
  buildings: BuildingRow[]
  devices: DeviceRow[]
  /** perangkat bermasalah: uptime terendah / paling sering putus / offline / rusak */
  problems: DeviceRow[]
  reminders: Reminder[]
  dataIssues: number
}

const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null)

export function buildDeviceReport(
  devices: RDevice[],
  monitor: RMonitor[],
  events: REvent[],
  logs: RLog[],
  start: Date,
  end: Date,
  today = todayIso(),
): DeviceReport {
  const mon = new Map(monitor.filter((m) => m.enabled).map((m) => [m.device_id, m]))
  const evBy = new Map<string, REvent[]>()
  for (const e of events) evBy.set(e.device_id, [...(evBy.get(e.device_id) ?? []), e])
  // tanggal lokal (bukan UTC) agar pekerjaan tgl 30 Nov tidak masuk laporan Desember di zona WIB/WITA;
  // akhir periode eksklusif (mis. 1 Jan 00:00 untuk laporan Desember)
  const from = todayIso(start)
  const to = todayIso(new Date(+end - 1))
  const inPeriod = (d: string) => d.slice(0, 10) >= from && d.slice(0, 10) <= to
  const periodLogs = logs.filter((l) => inPeriod(l.performed_at))
  const issuesBy = new Map(deviceIssues(devices).map((x) => [x.id, x.issues.map((i) => i.text)]))

  const rows: DeviceRow[] = devices.map((d) => {
    const m = mon.get(d.id)
    const up = m ? uptimeFor(evBy.get(d.id) ?? [], m.online, start, end) : { pct: null, downMinutes: 0, drops: 0 }
    const dl = periodLogs.filter((l) => l.device_id === d.id)
    const age = d.install_date ? Math.round(((+end - +new Date(d.install_date)) / (365.25 * 86400000)) * 10) / 10 : null
    return {
      ...up,
      id: d.id,
      name: d.name,
      type: d.type,
      status: d.status,
      location: [d.building, d.floor].filter(Boolean).join(' · ') || 'Belum ditempatkan',
      model: [d.brand, d.model].filter(Boolean).join(' '),
      monitored: !!m,
      onlineNow: m ? m.online : null,
      lastSeen: m?.last_seen_at ?? null,
      maintCount: dl.length,
      maintCost: dl.reduce((s, l) => s + Number(l.cost ?? 0), 0),
      issues: issuesBy.get(d.id) ?? [],
      ageYears: age,
    }
  })

  const byStatus: Record<string, number> = {}
  for (const d of devices) byStatus[d.status] = (byStatus[d.status] ?? 0) + 1

  const bmap = new Map<string, DeviceRow[]>()
  devices.forEach((d, i) => {
    const k = d.building ?? 'Belum ditempatkan'
    bmap.set(k, [...(bmap.get(k) ?? []), rows[i]])
  })
  const buildings: BuildingRow[] = [...bmap].map(([building, rs]) => ({
    building,
    total: rs.length,
    active: rs.filter((r) => r.status === 'active').length,
    broken: rs.filter((r) => r.status === 'broken').length,
    maintenance: rs.filter((r) => r.status === 'maintenance').length,
    inactive: rs.filter((r) => r.status === 'inactive').length,
    monitored: rs.filter((r) => r.monitored).length,
    offlineNow: rs.filter((r) => r.onlineNow === false).length,
    avgUptime: avg(rs.flatMap((r) => (r.pct == null ? [] : [r.pct]))),
  })).sort((a, b) => (a.building === 'Belum ditempatkan' ? 1 : b.building === 'Belum ditempatkan' ? -1 : a.building.localeCompare(b.building)))

  const score = (r: DeviceRow) => (r.status === 'broken' ? 1000 : 0) + (r.onlineNow === false ? 500 : 0) + (r.pct == null ? 0 : 100 - r.pct) * 5 + r.drops * 3
  const problems = rows.filter((r) => r.status === 'broken' || r.onlineNow === false || (r.pct != null && r.pct < 99) || r.drops > 0)
    .sort((a, b) => score(b) - score(a))
    .slice(0, 10)

  const byKind: Record<string, number> = {}
  for (const l of periodLogs) byKind[l.kind] = (byKind[l.kind] ?? 0) + 1

  return {
    start: start.toISOString(),
    end: end.toISOString(),
    totals: {
      devices: devices.length,
      byStatus,
      monitored: rows.filter((r) => r.monitored).length,
      onlineNow: rows.filter((r) => r.onlineNow === true).length,
      offlineNow: rows.filter((r) => r.onlineNow === false).length,
      avgUptime: avg(rows.flatMap((r) => (r.pct == null ? [] : [r.pct]))),
      downMinutes: rows.reduce((s, r) => s + r.downMinutes, 0),
      drops: rows.reduce((s, r) => s + r.drops, 0),
    },
    maintenance: {
      count: periodLogs.length,
      cost: periodLogs.reduce((s, l) => s + Number(l.cost ?? 0), 0),
      downtimeMinutes: periodLogs.reduce((s, l) => s + Number(l.downtime_minutes ?? 0), 0),
      byKind,
    },
    buildings,
    devices: rows,
    problems,
    reminders: reminders(
      devices.map((d) => ({ id: d.id, name: d.name, status: d.status, warranty_until: d.warranty_until, eol_date: d.eol_date })),
      logs,
      today,
    ),
    dataIssues: [...issuesBy.values()].filter((x) => x.length).length,
  }
}

/** "2 j 15 m" / "45 m" / "3 h 4 j" */
export function formatDuration(min: number) {
  if (min < 60) return `${min} m`
  const h = Math.floor(min / 60)
  if (h < 24) return `${h} j ${min % 60} m`
  return `${Math.floor(h / 24)} h ${h % 24} j`
}
