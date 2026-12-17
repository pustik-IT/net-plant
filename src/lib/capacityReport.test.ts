import { describe, expect, it } from 'vitest'
import { buildCapacityReport, level, type CDevice } from './capacityReport'
import type { PoeBudget } from './poe'

const dev = (id: string, o: Partial<CDevice> = {}): CDevice => ({
  id, name: id, type: 'access_point', floor_id: 'f1', building: 'Rektorat', floor: 'Lantai 1', brand: 'Ruijie', model: 'X',
  network_model_id: null, ip_address: null, pos_x: null, pos_y: null, ap_radios: [], ...o,
})
const cable = (id: string, from: string, to: string, fromPort: string | null = null) =>
  ({ id, label: null, from_device_id: from, to_device_id: to, from_port_id: fromPort, to_port_id: null, from_port: null, to_port: null })

describe('capacityReport', () => {
  it('ambang level', () => {
    expect([level(null), level(0.5), level(0.75), level(0.9), level(1)]).toEqual(['unknown', 'ok', 'warn', 'full', 'full'])
  })

  it('port dari data port, estimasi dari katalog bila port belum dibuat, PoE, VLAN, lantai, rekomendasi', () => {
    const sw = dev('sw', { type: 'switch' })
    const sw2 = dev('sw2', { type: 'switch', network_model_id: 'm8' })
    // 10 port; 9 terhubung -> 90% (penuh)
    const ports = Array.from({ length: 10 }, (_, i) => ({ id: `p${i}`, device_id: 'sw', poe: true }))
    const aps = [
      dev('a1', { pos_x: 0, pos_y: 0, ip_address: '10.0.1.10', ap_radios: [{ id: 'r1', band: '2.4GHz', channel: 6, channel_width: 20 }] }),
      dev('a2', { pos_x: 100, pos_y: 0, ip_address: '10.0.1.11', ap_radios: [{ id: 'r2', band: '2.4GHz', channel: 6, channel_width: 20 }] }),
      dev('a3', { pos_x: 0, pos_y: 0, ip_address: '192.168.9.9' }),
    ]
    const cables = [
      ...Array.from({ length: 9 }, (_, i) => cable(`c${i}`, 'sw', `x${i}`, `p${i}`)),
      cable('u1', 'sw2', 'a1'), cable('u2', 'sw2', 'a2'),
    ]
    const poe = [{ pse: { id: 'sw', name: 'sw', type: 'switch' }, budgetW: 100, usedW: 82, loads: [], poePortsTotal: 10, ratio: 0.82, level: 'warn', hasEstimate: false }] as unknown as PoeBudget[]
    const r = buildCapacityReport({
      devices: [sw, sw2, ...aps],
      ports,
      cables,
      netModels: [{ id: 'm8', ports_rj45: 8, ports_sfp: 0, ports_sfp_plus: 0, ports_hs: 0 }],
      poe,
      // /28 = 14 host, DHCP .5–.14 (10) -> 4 statis; 2 AP + gateway = 3 -> 75% (waspada)
      vlans: [{ id: 'v', vlan_id: 10, name: 'AP', subnet: '10.0.1.0/28', gateway: '10.0.1.1', dhcp_start: '10.0.1.5', dhcp_end: '10.0.1.14' }],
      floors: [{ id: 'f1', name: 'Lantai 1', building: 'Rektorat', scale_px_per_m: 20, width_m: 40, height_m: 25 }],
    })
    expect(r.switches[0]).toMatchObject({ id: 'sw', portsTotal: 10, portsUsed: 9, portsFree: 1, portLevel: 'full', portsEstimated: false, poeLevel: 'warn', poeUsedW: 82 })
    expect(r.switches[1]).toMatchObject({ id: 'sw2', portsTotal: 8, portsUsed: 2, portsEstimated: true, portLevel: 'ok', poeLevel: 'unknown' })
    expect(r.vlans[0]).toMatchObject({ pool: 4, used: 3, free: 1, level: 'warn' })
    expect(r.floors[0]).toMatchObject({ aps: 3, areaM2: 1000, m2PerAp: 333, conflicts24: 1, conflicts5: 0, ch24: { 6: 2 } })
    expect(r.summary).toMatchObject({ switches: 2, freePorts: 7, portsFull: 1, poeWarn: 1, vlansWarn: 1, floorsWithConflicts: 1, outsideSubnet: 1 })
    expect(r.recommendations[0].level).toBe('full')
    expect(r.recommendations[0].text).toMatch(/^sw: tersisa 1 dari 10 port/)
    expect(r.recommendations.map((x) => x.text).join('\n')).toMatch(/belum punya data port/)
  })
})
