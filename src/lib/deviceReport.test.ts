import { describe, expect, it } from 'vitest'
import { buildDeviceReport, formatDuration, uptimeFor, type RDevice } from './deviceReport'

const start = new Date('2026-12-01T00:00:00Z')
const end = new Date('2026-12-02T00:00:00Z') // 24 jam

describe('uptimeFor', () => {
  it('tanpa event: mengikuti status sekarang', () => {
    expect(uptimeFor([], true, start, end)).toEqual({ pct: 100, downMinutes: 0, drops: 0 })
    expect(uptimeFor([], false, start, end)).toEqual({ pct: 0, downMinutes: 1440, drops: 0 })
    expect(uptimeFor([], null, start, end).pct).toBeNull()
  })
  it('mati 6 jam lalu hidup lagi', () => {
    const ev = [
      { device_id: 'a', online: false, at: '2026-12-01T06:00:00Z' },
      { device_id: 'a', online: true, at: '2026-12-01T12:00:00Z' },
    ]
    expect(uptimeFor(ev, true, start, end)).toEqual({ pct: 75, downMinutes: 360, drops: 1 })
  })
  it('awal periode offline (event pertama = online), event di luar periode diabaikan', () => {
    const ev = [
      { device_id: 'a', online: false, at: '2026-11-30T20:00:00Z' },
      { device_id: 'a', online: true, at: '2026-12-01T02:24:00Z' },
    ]
    expect(uptimeFor(ev, true, start, end)).toEqual({ pct: 90, downMinutes: 144, drops: 0 })
  })
})

const dev = (id: string, o: Partial<RDevice> = {}): RDevice => ({
  id, name: id, type: 'access_point', status: 'active', brand: 'Ruijie', model: 'RG-AP720-L', ip_address: '10.0.0.1',
  ap_model_id: 'm', network_model_id: null, warranty_until: null, eol_date: null, install_date: '2024-12-01',
  building: 'Rektorat', floor: 'Lantai 1', ap_radios: [], ...o,
})

describe('buildDeviceReport', () => {
  it('ringkasan, per gedung, bermasalah, perawatan', () => {
    const r = buildDeviceReport(
      [dev('a'), dev('b'), dev('c', { status: 'broken', building: 'Aula' }), dev('d', { building: null, floor: null, ip_address: null })],
      [
        { device_id: 'a', enabled: true, online: true, last_seen_at: null },
        { device_id: 'b', enabled: true, online: false, last_seen_at: '2026-12-01T21:00:00Z' },
        { device_id: 'd', enabled: false, online: true, last_seen_at: null },
      ],
      [{ device_id: 'b', online: false, at: '2026-12-01T21:00:00Z' }],
      [
        { device_id: 'a', performed_at: '2026-12-01', next_due: '2026-11-25', kind: 'inspeksi', cost: 50000, downtime_minutes: 10 },
        { device_id: 'a', performed_at: '2026-10-01', next_due: null, kind: 'perbaikan', cost: 900000, downtime_minutes: 60 },
      ],
      start, end, '2026-12-02',
    )
    expect(r.totals).toMatchObject({ devices: 4, monitored: 2, onlineNow: 1, offlineNow: 1, avgUptime: 93.8, downMinutes: 180, drops: 1 })
    expect(r.totals.byStatus).toEqual({ active: 3, broken: 1 })
    expect(r.maintenance).toEqual({ count: 1, cost: 50000, downtimeMinutes: 10, byKind: { inspeksi: 1 } })
    expect(r.buildings.map((b) => b.building)).toEqual(['Aula', 'Rektorat', 'Belum ditempatkan'])
    expect(r.buildings[1]).toMatchObject({ total: 2, monitored: 2, offlineNow: 1, avgUptime: 93.8 })
    expect(r.problems.map((p) => p.id)).toEqual(['c', 'b'])
    expect(r.devices.find((x) => x.id === 'd')).toMatchObject({ monitored: false, pct: null, location: 'Belum ditempatkan', ageYears: 2 })
    expect(r.reminders.map((x) => x.kind)).toEqual(['jadwal'])
    expect(r.dataIssues).toBe(1)
  })
  it('format durasi', () => {
    expect(formatDuration(45)).toBe('45 m')
    expect(formatDuration(135)).toBe('2 j 15 m')
    expect(formatDuration(1500)).toBe('1 h 1 j')
  })
})

describe('periode memakai tanggal lokal', () => {
  it('akhir periode eksklusif: pekerjaan tgl 1 bulan berikutnya tidak ikut', () => {
    const s = new Date(2026, 11, 1) // 1 Des lokal
    const e = new Date(2027, 0, 1) // 1 Jan lokal (eksklusif)
    const r = buildDeviceReport([dev('a')], [], [], [
      { device_id: 'a', performed_at: '2026-11-30', next_due: null, kind: 'inspeksi', cost: 1, downtime_minutes: 0 },
      { device_id: 'a', performed_at: '2026-12-01', next_due: null, kind: 'inspeksi', cost: 10, downtime_minutes: 0 },
      { device_id: 'a', performed_at: '2026-12-31', next_due: null, kind: 'inspeksi', cost: 100, downtime_minutes: 0 },
      { device_id: 'a', performed_at: '2027-01-01', next_due: null, kind: 'inspeksi', cost: 1000, downtime_minutes: 0 },
    ], s, e, '2027-01-02')
    expect(r.maintenance.cost).toBe(110)
  })
})
