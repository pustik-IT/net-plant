import { describe, expect, it } from 'vitest'
import { defaultPortsFor, portLinks, portUsage, portsFromModel, simplePorts } from './ports'

const model = { brand: 'Ruijie', device_type: 'switch' as const, ports_rj45: 24, rj45_speed: '1G', ports_sfp: 0, ports_sfp_plus: 4, ports_hs: 0, poe_ports: 24 }

describe('portsFromModel', () => {
  it('switch 24 PoE + 4 SFP+', () => {
    const p = portsFromModel(model)
    expect(p).toHaveLength(28)
    expect(p[0]).toEqual({ name: '1', position: 1, kind: 'rj45', speed: '1G', poe: true })
    expect(p[27]).toMatchObject({ name: 'SFP+4', kind: 'sfp_plus', speed: '10G', poe: false })
  })
  it('penamaan MikroTik & PoE sebagian', () => {
    const p = portsFromModel({ ...model, brand: 'MikroTik', ports_rj45: 10, ports_sfp: 0, ports_sfp_plus: 1, poe_ports: 1 })
    expect(p.map((x) => x.name)).toEqual([...Array.from({ length: 10 }, (_, i) => `ether${i + 1}`), 'sfp-sfpplus1'])
    expect(p.filter((x) => x.poe).map((x) => x.name)).toEqual(['ether1'])
  })
  it('nilai null aman', () => {
    expect(portsFromModel({ ...model, ports_rj45: null, ports_sfp_plus: null, poe_ports: null })).toEqual([])
  })
})

describe('simplePorts & default', () => {
  it('patch panel 24 port', () => {
    const p = simplePorts({ rj45: 24 })
    expect(p).toHaveLength(24)
    expect(p[23].name).toBe('24')
  })
  it('AP punya satu port uplink', () => {
    expect(defaultPortsFor('access_point')).toHaveLength(1)
    expect(defaultPortsFor('rack')).toHaveLength(0)
  })
})

describe('portLinks', () => {
  it('memetakan dua ujung kabel', () => {
    const links = portLinks([
      { id: 'c1', label: 'L1', from_device_id: 'sw', to_device_id: 'ap', from_port_id: 'p1', to_port_id: 'p9', from_port: '1', to_port: 'LAN/PoE' },
    ])
    expect(links.get('p1')?.[0]).toMatchObject({ peerDeviceId: 'ap', peerPortName: 'LAN/PoE' })
    expect(links.get('p9')?.[0]).toMatchObject({ peerDeviceId: 'sw', peerPortName: '1' })
    expect(portUsage([{ id: 'p1', poe: true }, { id: 'p2', poe: false }], links)).toEqual({ total: 2, used: 1, free: 1, poeTotal: 1 })
  })
})
