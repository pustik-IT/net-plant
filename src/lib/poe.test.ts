import { describe, expect, it } from 'vitest'
import { buildContext, devicePower, poeBudgets, poeLevel, tracePse } from './poe'

const dev = (id: string, type: string, extra: Record<string, unknown> = {}) =>
  ({ id, name: id.toUpperCase(), type, network_model_id: null, ap_model_id: null, power_draw_w: null, ...extra }) as never

const cable = (id: string, a: string, b: string, ap: string | null = null, bp: string | null = null) =>
  ({ id, from_device_id: a, to_device_id: b, from_port_id: ap, to_port_id: bp, from_port: ap?.split('-')[1] ?? null, to_port: bp?.split('-')[1] ?? null }) as never

describe('devicePower', () => {
  it('urutan sumber: perangkat → katalog → estimasi', () => {
    expect(devicePower(dev('a', 'access_point', { power_draw_w: 9 }))).toEqual({ watts: 9, source: 'perangkat' })
    expect(devicePower(dev('a', 'access_point'), { id: 'm', power_max_w: 13.5, wifi_standard: 'Wi-Fi 6' })).toEqual({ watts: 13.5, source: 'katalog' })
    expect(devicePower(dev('a', 'access_point'), { id: 'm', power_max_w: null, wifi_standard: 'Wi-Fi 7' })).toEqual({ watts: 25.5, source: 'estimasi' })
    expect(devicePower(dev('cam', 'other'))).toBeNull()
  })
})

describe('tracePse', () => {
  const devices = [
    dev('sw', 'switch', { network_model_id: 'nm' }),
    dev('pp', 'patch_panel'),
    dev('ap1', 'access_point'),
    dev('ap2', 'access_point'),
    dev('ap3', 'access_point'),
    dev('sw2', 'switch'),
  ]
  const ports = [
    { id: 'sw-1', device_id: 'sw', name: '1', poe: true },
    { id: 'sw-2', device_id: 'sw', name: '2', poe: false },
    { id: 'pp-5', device_id: 'pp', name: '5', poe: false },
  ]
  const cables = [
    cable('c1', 'sw', 'pp', 'sw-1', 'pp-5'), // switch port 1 → patch panel 5 (belakang)
    cable('c2', 'pp', 'ap1', 'pp-5', null), // patch panel 5 (depan) → AP1
    cable('c3', 'sw', 'ap2', 'sw-2', null), // port non-PoE
    cable('c4', 'sw', 'ap3', null, null), // port belum dipetakan, katalog punya PoE
    cable('c5', 'sw2', 'ap2', null, null), // switch tanpa katalog → tidak dianggap PoE
  ]
  const ctx = buildContext(devices, ports, cables, [{ id: 'nm', poe_ports: 24, poe_budget_w: 30 }])

  it('menembus patch panel lewat port yang sama', () => {
    expect(tracePse('ap1', ctx)).toMatchObject({ pseId: 'sw', portName: '1', via: ['PP:5'], confirmed: true })
  })
  it('port non-PoE & switch tanpa katalog bukan sumber daya', () => {
    expect(tracePse('ap2', ctx)).toBeNull()
  })
  it('port belum dipetakan → belum pasti', () => {
    expect(tracePse('ap3', ctx)).toMatchObject({ pseId: 'sw', confirmed: false })
  })
  it('rekap budget & status', () => {
    const [b] = poeBudgets(ctx, new Map())
    expect(b.pse.id).toBe('sw')
    expect(b.loads).toHaveLength(2)
    expect(b.usedW).toBe(36) // 2 × estimasi 18 W
    expect(b.level).toBe('over') // budget 30 W
    expect(b.hasEstimate).toBe(true)
    expect(poeLevel(24, 30)).toBe('warn')
    expect(poeLevel(10, null)).toBe('unknown')
  })
})
