import { describe, expect, it } from 'vitest'
import { buildBom, deviceKey, RJ45_KEY, withSlack } from './bom'

const devices = [
  { type: 'access_point' as const, brand: 'Ruijie', model: 'RG-RAP2200(F)' },
  { type: 'access_point' as const, brand: 'ruijie ', model: 'RG-RAP2200(F)' },
  { type: 'switch' as const, brand: 'Ruijie', model: 'RG-NBS3100-24GT4SFP-P' },
  { type: 'lan_port' as const, brand: null, model: null },
]
const cables = [
  { cable_type: 'Cat6' as const, length_m: 20 },
  { cable_type: 'Cat6' as const, length_m: 25.5 },
  { cable_type: 'Fiber SM' as const, length_m: 100 },
  { cable_type: 'Cat6' as const, length_m: null },
]

describe('bom', () => {
  it('mengelompokkan perangkat per model tanpa peduli huruf/spasi', () => {
    const r = buildBom(devices, [], [])
    const ap = r.lines.find((l) => l.key === deviceKey(devices[0]))!
    expect(ap.qty).toBe(2)
    expect(r.lines.filter((l) => l.category === 'device')).toHaveLength(3)
    // switch diurutkan sebelum AP
    expect(r.lines[0].detail).toBe('Switch')
    expect(r.lines.find((l) => l.key.startsWith('dev:lan_port'))!.label).toMatch(/model belum diisi/)
  })

  it('menjumlah kabel per tipe dengan cadangan & menghitung konektor', () => {
    const r = buildBom([], cables, [], { slackPct: 10 })
    expect(r.lines.find((l) => l.key === 'cable:Cat6')!.qty).toBe(Math.ceil(45.5 * 1.1))
    expect(r.lines.find((l) => l.key === 'cable:Fiber SM')!.qty).toBe(110)
    expect(r.lines.find((l) => l.key === RJ45_KEY)!.qty).toBe(withSlack(6, 10))
    expect(r.lines.find((l) => l.key === 'acc:fiber-connector')!.qty).toBe(3)
    expect(r.missingLength).toBe(1)
  })

  it('menerapkan harga, item tambahan, dan pajak', () => {
    const prices = [
      { item_key: deviceKey(devices[0]), label: '', unit: 'unit', unit_price: 1_500_000, quantity: null },
      { item_key: 'cable:Cat6', label: '', unit: 'm', unit_price: 8000, quantity: null },
      { item_key: 'extra:jasa', label: 'Jasa instalasi', unit: 'titik', unit_price: 150_000, quantity: 4 },
      { item_key: 'extra:draft', label: 'Tanpa jumlah', unit: 'unit', unit_price: 1, quantity: null },
    ]
    const r = buildBom(devices, cables, prices, { slackPct: 0, taxPct: 11 })
    expect(r.byCategory.device).toBe(3_000_000)
    expect(r.byCategory.cable).toBe(46 * 8000)
    expect(r.byCategory.extra).toBe(600_000)
    expect(r.lines.some((l) => l.key === 'extra:draft')).toBe(false)
    expect(r.subtotal).toBe(3_000_000 + 368_000 + 600_000)
    expect(r.tax).toBe(Math.round(r.subtotal * 0.11))
    expect(r.total).toBe(r.subtotal + r.tax)
    expect(r.missingPrice).toBeGreaterThan(0)
  })

  it('withSlack tidak membulatkan berlebih karena floating point', () => {
    expect(withSlack(100, 10)).toBe(110)
    expect(withSlack(0, 10)).toBe(0)
  })
})
