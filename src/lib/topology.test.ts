import { describe, expect, it } from 'vitest'
import { buildTopology, collapseLinks } from './topology'

const d = (id: string, type: string) => ({ id, name: id.toUpperCase(), type })
const c = (id: string, a: string, b: string, ap: string | null = null, bp: string | null = null) =>
  ({ id, from_device_id: a, to_device_id: b, from_port: ap, to_port: bp, cable_type: 'Cat6' })

const devices = [d('rt', 'router'), d('core', 'switch'), d('sw1', 'switch'), d('sw2', 'switch'), d('pp', 'patch_panel'), d('ap1', 'access_point'), d('ap2', 'access_point'), d('lonely', 'access_point')]
const cables = [
  c('k1', 'rt', 'core', 'ether1', '1'),
  c('k2', 'core', 'sw1', '2', '25'),
  c('k3', 'core', 'sw2', '3', '25'),
  c('k4', 'sw1', 'pp', '1', '5'), // switch → patch panel port 5
  c('k5', 'pp', 'ap1', '5', 'LAN'), // patch panel port 5 → AP1
  c('k6', 'sw2', 'ap2', '1', 'LAN'),
  c('k7', 'sw1', 'sw2', '26', '26'), // tautan redundan
]

describe('topologi', () => {
  it('melipat patch panel menjadi tautan langsung', () => {
    const e = collapseLinks(devices, cables).find((x) => (x.a === 'sw1' && x.b === 'ap1') || (x.a === 'ap1' && x.b === 'sw1'))
    expect(e).toBeTruthy()
    expect(e!.via).toEqual(['PP:5'])
    expect(collapseLinks(devices, cables).some((x) => x.a === 'pp' || x.b === 'pp')).toBe(false)
  })
  it('router jadi akar, level & tautan redundan', () => {
    const t = buildTopology(devices, cables)
    expect(t.nodes.get('rt')!.depth).toBe(0)
    expect(t.nodes.get('core')!.depth).toBe(1)
    expect(t.nodes.get('sw1')!.depth).toBe(2)
    expect(t.nodes.get('ap1')!.depth).toBe(3)
    expect(t.nodes.get('ap1')!.parent).toBe('sw1')
    expect(t.edges.filter((e) => e.redundant).map((e) => [e.a, e.b].sort().join('-'))).toEqual(['sw1-sw2'])
    expect(t.isolated).toEqual(['lonely'])
    expect(t.nodes.has('pp')).toBe(false)
  })
  it('induk berada di tengah anak-anaknya', () => {
    const t = buildTopology(devices, cables)
    const core = t.nodes.get('core')!
    expect(core.x).toBe((t.nodes.get('sw1')!.x + t.nodes.get('sw2')!.x) / 2)
    expect(t.depth).toBe(3)
  })
  it('tanpa router: switch dengan tautan terbanyak jadi akar', () => {
    const t = buildTopology([d('a', 'switch'), d('b', 'switch'), d('x', 'access_point'), d('y', 'access_point')], [c('1', 'a', 'x'), c('2', 'a', 'y'), c('3', 'a', 'b')])
    expect(t.nodes.get('a')!.depth).toBe(0)
  })
})
