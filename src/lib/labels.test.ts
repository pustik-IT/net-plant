import { describe, expect, it } from 'vitest'
import { appUrl, buildLabelsPdf, cableLabel, deviceLabel, labelGrid } from './labels'

describe('label QR', () => {
  it('grid A4 per ukuran', () => {
    expect(labelGrid('small')).toEqual({ cols: 4, rows: 12, perPage: 48 })
    expect(labelGrid('medium')).toEqual({ cols: 3, rows: 8, perPage: 24 })
    expect(labelGrid('large')).toEqual({ cols: 2, rows: 7, perPage: 14 })
  })
  it('URL ikut base path', () => {
    expect(appUrl('/inventory?device=1', 'https://x.github.io', '/net-plant/')).toBe('https://x.github.io/net-plant/inventory?device=1')
    expect(appUrl('/a', 'http://localhost:5173', '/')).toBe('http://localhost:5173/a')
  })
  it('isi label perangkat & kabel', () => {
    const d = deviceLabel({
      id: 'd1', name: 'AP-L1-01', type: 'access_point', brand: 'Ruijie', model: 'RG-RAP2260', ip_address: '10.0.0.5', mac_address: 'AA:BB:CC:00:00:01',
      floors: { id: 'f', name: 'Lantai 1', building_id: 'b', buildings: { id: 'b', name: 'Gedung A' } }, rooms: { id: 'r', name: 'Lab 2' },
    } as never)
    expect(d.title).toBe('AP-L1-01')
    expect(d.lines).toEqual(['Access Point · Ruijie RG-RAP2260', '10.0.0.5', 'AA:BB:CC:00:00:01', 'Gedung A · Lantai 1 · Lab 2'])
    expect(d.qr).toContain('/inventory?device=d1')
    const c = cableLabel({ id: 'c1', floor_id: 'f', label: 'L1-05', from_device_id: 'a', to_device_id: 'b', from_port: '5', to_port: null, cable_type: 'Cat6', length_m: 23.4 } as never, (id) => (id === 'a' ? 'SW-01' : 'AP-05'))
    expect(c.lines).toEqual(['Dari: SW-01:5', 'Ke: AP-05', 'Cat6 · 23.4 m'])
    expect(c.qr).toContain('/floors/f?cable=c1')
  })
  it('PDF dua halaman untuk 50 label kecil', async () => {
    const items = Array.from({ length: 50 }, (_, i) => ({ qr: `https://x/${i}`, title: `AP-${i}`, lines: ['Access Point'] }))
    const doc = await buildLabelsPdf(items, 'small')
    expect(doc.getNumberOfPages()).toBe(2)
  })
})
