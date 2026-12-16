import type { Tables } from '@/types/database.types'

export type PortKind = 'rj45' | 'sfp' | 'sfp_plus' | 'hs' | 'console' | 'other'
export type PortDraft = { name: string; position: number; kind: PortKind; speed: string | null; poe: boolean }

export const PORT_KIND_LABEL: Record<PortKind, string> = {
  rj45: 'RJ45',
  sfp: 'SFP 1G',
  sfp_plus: 'SFP+ 10G',
  hs: 'SFP28/QSFP+',
  console: 'Console',
  other: 'Lainnya',
}

type ModelPorts = Pick<
  Tables<'network_models'>,
  'brand' | 'device_type' | 'ports_rj45' | 'rj45_speed' | 'ports_sfp' | 'ports_sfp_plus' | 'ports_hs' | 'poe_ports'
>

/**
 * Daftar port dari spesifikasi katalog. Penamaan mengikuti kebiasaan vendor:
 * MikroTik "ether1 / sfp1 / sfp-sfpplus1 / qsfpplus1", lainnya "1..n / SFP1 / SFP+1 / QSFP1".
 * Port PoE = port RJ45 pertama sebanyak poe_ports.
 */
export function portsFromModel(m: ModelPorts): PortDraft[] {
  const mt = m.brand.toLowerCase() === 'mikrotik'
  const out: PortDraft[] = []
  let pos = 0
  const add = (count: number | null, kind: PortKind, name: (i: number) => string, speed: string | null, poeCount = 0) => {
    for (let i = 1; i <= (count ?? 0); i++) out.push({ name: name(i), position: ++pos, kind, speed, poe: i <= poeCount })
  }
  add(m.ports_rj45, 'rj45', (i) => (mt ? `ether${i}` : String(i)), m.rj45_speed ?? '1G', m.poe_ports ?? 0)
  add(m.ports_sfp, 'sfp', (i) => (mt ? `sfp${i}` : `SFP${i}`), '1G')
  add(m.ports_sfp_plus, 'sfp_plus', (i) => (mt ? `sfp-sfpplus${i}` : `SFP+${i}`), '10G')
  add(m.ports_hs, 'hs', (i) => (mt ? `qsfpplus${i}` : `QSFP${i}`), '25G+')
  return out
}

/** Port manual: N port RJ45 bernomor (mis. patch panel 24 port) + opsional N port SFP. */
export function simplePorts(opts: { rj45: number; sfp?: number; prefix?: string; speed?: string | null; poe?: number }): PortDraft[] {
  const out: PortDraft[] = []
  const prefix = opts.prefix ?? ''
  for (let i = 1; i <= opts.rj45; i++)
    out.push({ name: `${prefix}${i}`, position: i, kind: 'rj45', speed: opts.speed ?? null, poe: i <= (opts.poe ?? 0) })
  for (let i = 1; i <= (opts.sfp ?? 0); i++)
    out.push({ name: `SFP${i}`, position: opts.rj45 + i, kind: 'sfp', speed: '1G', poe: false })
  return out
}

/** Port bawaan untuk perangkat non-switch: AP punya satu port uplink yang menerima PoE. */
export function defaultPortsFor(type: Tables<'devices'>['type']): PortDraft[] {
  if (type === 'access_point') return [{ name: 'LAN/PoE', position: 1, kind: 'rj45', speed: '1G', poe: false }]
  if (type === 'lan_port') return [{ name: '1', position: 1, kind: 'rj45', speed: null, poe: false }]
  return []
}

type CableLink = Pick<Tables<'cables'>, 'id' | 'label' | 'from_device_id' | 'to_device_id' | 'from_port_id' | 'to_port_id' | 'from_port' | 'to_port'>

export type PortLink = { cable: CableLink; peerDeviceId: string | null; peerPortId: string | null; peerPortName: string | null }

/** Peta port_id → kabel yang terpasang (port perangkat pasif bisa punya 2: depan & belakang). */
export function portLinks(cables: CableLink[]): Map<string, PortLink[]> {
  const map = new Map<string, PortLink[]>()
  const add = (id: string, l: PortLink) => map.set(id, [...(map.get(id) ?? []), l])
  for (const c of cables) {
    if (c.from_port_id) add(c.from_port_id, { cable: c, peerDeviceId: c.to_device_id, peerPortId: c.to_port_id, peerPortName: c.to_port })
    if (c.to_port_id) add(c.to_port_id, { cable: c, peerDeviceId: c.from_device_id, peerPortId: c.from_port_id, peerPortName: c.from_port })
  }
  return map
}

/** Kapasitas kabel per port: perangkat pasif (patch panel, LAN port) 2 sisi, lainnya 1. */
export const portCapacity = (deviceType: Tables<'devices'>['type']) => (deviceType === 'patch_panel' || deviceType === 'lan_port' ? 2 : 1)

/** Ringkasan pemakaian port satu perangkat. */
export function portUsage(ports: { id: string; poe: boolean }[], links: Map<string, PortLink[]>) {
  const used = ports.filter((p) => links.has(p.id)).length
  return { total: ports.length, used, free: ports.length - used, poeTotal: ports.filter((p) => p.poe).length }
}

/** Urutan alami: "ether2" sebelum "ether10". */
export const naturalCompare = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
