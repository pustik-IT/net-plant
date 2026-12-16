/**
 * Perhitungan beban PoE per switch/router.
 *  - Konsumsi tiap perangkat: isian perangkat → katalog AP (power_max_w) → estimasi per standar Wi-Fi.
 *  - Sumber daya (PSE) ditelusuri lewat kabel; perangkat pasif (patch panel, LAN port) dilewati
 *    dengan mengikuti kabel di port yang sama (sisi depan ↔ belakang).
 *  - Port PoE dipastikan dari data port; bila port belum dipetakan, dianggap PoE jika katalog
 *    switch punya port PoE (ditandai "belum pasti").
 */
import type { Tables } from '@/types/database.types'

type Device = Pick<Tables<'devices'>, 'id' | 'name' | 'type' | 'network_model_id' | 'ap_model_id' | 'power_draw_w'>
type Port = Pick<Tables<'device_ports'>, 'id' | 'device_id' | 'name' | 'poe'>
type Cable = Pick<Tables<'cables'>, 'id' | 'from_device_id' | 'to_device_id' | 'from_port_id' | 'to_port_id' | 'from_port' | 'to_port'>
type NetModel = Pick<Tables<'network_models'>, 'id' | 'poe_ports' | 'poe_budget_w'>
type ApModel = Pick<Tables<'ap_models'>, 'id' | 'power_max_w' | 'wifi_standard'>

/** Estimasi konsumsi AP bila datasheet belum diisi (kelas PoE tipikal per generasi). */
export const DEFAULT_AP_POWER: Record<string, number> = {
  'Wi-Fi 5': 12.95, // 802.3af
  'Wi-Fi 6': 18,
  'Wi-Fi 6E': 25.5, // 802.3at
  'Wi-Fi 7': 25.5,
}
export const FALLBACK_AP_POWER = 18

export type PowerSource = 'perangkat' | 'katalog' | 'estimasi'

export function devicePower(d: Device, apModel?: ApModel | null): { watts: number; source: PowerSource } | null {
  if (d.power_draw_w != null) return { watts: Number(d.power_draw_w), source: 'perangkat' }
  if (d.type !== 'access_point') return null
  if (apModel?.power_max_w != null) return { watts: Number(apModel.power_max_w), source: 'katalog' }
  return { watts: DEFAULT_AP_POWER[apModel?.wifi_standard ?? ''] ?? FALLBACK_AP_POWER, source: 'estimasi' }
}

const PASSIVE = new Set(['patch_panel', 'lan_port'])
const PSE = new Set(['switch', 'router'])

export type PseHit = { pseId: string; portId: string | null; portName: string | null; via: string[]; confirmed: boolean }

export type PoeContext = {
  devices: Map<string, Device>
  ports: Map<string, Port>
  cables: Cable[]
  netModels: Map<string, NetModel>
}

export function buildContext(devices: Device[], ports: Port[], cables: Cable[], netModels: NetModel[]): PoeContext {
  return {
    devices: new Map(devices.map((d) => [d.id, d])),
    ports: new Map(ports.map((p) => [p.id, p])),
    cables,
    netModels: new Map(netModels.map((m) => [m.id, m])),
  }
}

/** Ujung lain sebuah kabel dilihat dari perangkat `from` */
function otherEnd(c: Cable, from: string) {
  return c.from_device_id === from
    ? { device: c.to_device_id, portId: c.to_port_id, portName: c.to_port }
    : { device: c.from_device_id, portId: c.from_port_id, portName: c.from_port }
}

/** Telusuri sumber PoE sebuah perangkat. null = tidak ditemukan switch/router PoE. */
export function tracePse(deviceId: string, ctx: PoeContext, maxHops = 6): PseHit | null {
  const visited = new Set<string>([deviceId])
  // antrian: perangkat saat ini + kabel yang dipakai untuk sampai ke sini
  let frontier: { cable: Cable; from: string; via: string[] }[] = ctx.cables
    .filter((c) => c.from_device_id === deviceId || c.to_device_id === deviceId)
    .map((cable) => ({ cable, from: deviceId, via: [] }))

  for (let hop = 0; hop < maxHops && frontier.length; hop++) {
    const next: typeof frontier = []
    for (const { cable, from, via } of frontier) {
      const end = otherEnd(cable, from)
      if (!end.device || visited.has(`${end.device}|${cable.id}`)) continue
      visited.add(`${end.device}|${cable.id}`)
      const dev = ctx.devices.get(end.device)
      if (!dev) continue

      if (PSE.has(dev.type)) {
        const port = end.portId ? ctx.ports.get(end.portId) : undefined
        const model = dev.network_model_id ? ctx.netModels.get(dev.network_model_id) : undefined
        if (port) {
          if (port.poe) return { pseId: dev.id, portId: port.id, portName: port.name, via, confirmed: true }
          continue // port pasti bukan PoE → bukan sumber daya lewat jalur ini
        }
        if ((model?.poe_ports ?? 0) > 0) return { pseId: dev.id, portId: null, portName: end.portName, via, confirmed: false }
        continue
      }

      if (PASSIVE.has(dev.type)) {
        // lanjut lewat kabel lain di port yang sama; bila port tak diketahui & perangkat hanya punya 2 kabel, lewati juga
        const others = ctx.cables.filter((c) => c.id !== cable.id && (c.from_device_id === dev.id || c.to_device_id === dev.id))
        const samePort = end.portId ? others.filter((c) => (c.from_device_id === dev.id ? c.from_port_id : c.to_port_id) === end.portId) : []
        const pass = samePort.length ? samePort : !end.portId && others.length === 1 ? others : []
        pass.forEach((c) => next.push({ cable: c, from: dev.id, via: [...via, dev.name + (end.portName ? `:${end.portName}` : '')] }))
      }
    }
    frontier = next
  }
  return null
}

export type PoeLoad = { device: Device; watts: number; source: PowerSource; hit: PseHit }
export type PoeLevel = 'ok' | 'warn' | 'over' | 'unknown'
export type PoeBudget = {
  pse: Device
  budgetW: number | null
  usedW: number
  loads: PoeLoad[]
  poePortsTotal: number | null
  ratio: number | null
  level: PoeLevel
  hasEstimate: boolean
}

export function poeLevel(used: number, budget: number | null): PoeLevel {
  if (!budget) return 'unknown'
  const r = used / budget
  return r > 1 ? 'over' : r >= 0.8 ? 'warn' : 'ok'
}

/** Rekap beban PoE semua switch/router yang menyalurkan daya. */
export function poeBudgets(ctx: PoeContext, apModels: Map<string, ApModel>): PoeBudget[] {
  const byPse = new Map<string, PoeLoad[]>()
  for (const d of ctx.devices.values()) {
    if (PSE.has(d.type) || PASSIVE.has(d.type)) continue
    const p = devicePower(d, d.ap_model_id ? apModels.get(d.ap_model_id) : null)
    if (!p) continue
    const hit = tracePse(d.id, ctx)
    if (!hit) continue
    byPse.set(hit.pseId, [...(byPse.get(hit.pseId) ?? []), { device: d, ...p, hit }])
  }
  const out: PoeBudget[] = []
  for (const [pseId, loads] of byPse) {
    const pse = ctx.devices.get(pseId)!
    const model = pse.network_model_id ? ctx.netModels.get(pse.network_model_id) : undefined
    const budgetW = model?.poe_budget_w != null ? Number(model.poe_budget_w) : null
    const usedW = Math.round(loads.reduce((s, l) => s + l.watts, 0) * 10) / 10
    out.push({
      pse, budgetW, usedW, loads: loads.sort((a, b) => b.watts - a.watts),
      poePortsTotal: model?.poe_ports ?? null,
      ratio: budgetW ? usedW / budgetW : null,
      level: poeLevel(usedW, budgetW),
      hasEstimate: loads.some((l) => l.source === 'estimasi' || !l.hit.confirmed),
    })
  }
  const rank: Record<PoeLevel, number> = { over: 0, warn: 1, unknown: 2, ok: 3 }
  return out.sort((a, b) => rank[a.level] - rank[b.level] || (b.ratio ?? 0) - (a.ratio ?? 0))
}
