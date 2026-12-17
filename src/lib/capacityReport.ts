// Laporan Kapasitas Jaringan: sisa port & PoE tiap switch/router, pemakaian IP per VLAN,
// kepadatan AP & bentrok channel per lantai, ditambah rekomendasi tindakan. Fungsi murni.
import { findConflicts, type Band, type RadioForConflict } from './channel-utils'
import { ipToInt, parseCidr, subnetOf, usableCount } from './ipam'
import { portLinks, type PortLink } from './ports'
import type { PoeBudget } from './poe'

export type Level = 'ok' | 'warn' | 'full' | 'unknown'
/** ≥ 90% = penuh/kritis, ≥ 75% = waspada */
export const level = (ratio: number | null): Level => (ratio == null ? 'unknown' : ratio >= 0.9 ? 'full' : ratio >= 0.75 ? 'warn' : 'ok')

export interface CDevice {
  id: string
  name: string
  type: string
  floor_id: string | null
  building: string | null
  floor: string | null
  brand: string | null
  model: string | null
  network_model_id: string | null
  ip_address: unknown
  pos_x: number | null
  pos_y: number | null
  ap_radios?: { id: string; band: string; channel: number; channel_width: number }[]
}
export interface CPort { id: string; device_id: string; poe: boolean }
export interface CCable { id: string; label: string | null; from_device_id: string | null; to_device_id: string | null; from_port_id: string | null; to_port_id: string | null; from_port: string | null; to_port: string | null }
export interface CNetModel { id: string; ports_rj45: number | null; ports_sfp: number | null; ports_sfp_plus: number | null; ports_hs: number | null }
export interface CVlan { id: string; vlan_id: number; name: string; subnet: string | null; gateway: string | null; dhcp_start: string | null; dhcp_end: string | null }
export interface CFloor { id: string; name: string; building: string | null; scale_px_per_m: number; width_m: number | null; height_m: number | null }

export interface SwitchRow {
  id: string
  name: string
  type: string
  location: string
  model: string
  portsTotal: number
  portsUsed: number
  portsFree: number
  portRatio: number | null
  /** true = port belum dibuat; jumlah dari katalog & dipakai dihitung dari kabel */
  portsEstimated: boolean
  portLevel: Level
  poeBudgetW: number | null
  poeUsedW: number
  poeRatio: number | null
  poeLevel: Level
}
export interface VlanRow {
  id: string
  vlanId: number
  name: string
  subnet: string
  pool: number
  used: number
  free: number
  ratio: number | null
  level: Level
}
export interface FloorRow {
  id: string
  location: string
  aps: number
  areaM2: number | null
  m2PerAp: number | null
  conflicts24: number
  conflicts5: number
  ch24: Record<number, number>
}
export interface CapacityReport {
  switches: SwitchRow[]
  vlans: VlanRow[]
  floors: FloorRow[]
  summary: { switches: number; freePorts: number; portsFull: number; portsWarn: number; poeOver: number; poeWarn: number; vlansFull: number; vlansWarn: number; floorsWithConflicts: number; outsideSubnet: number }
  recommendations: { level: 'full' | 'warn'; text: string }[]
}

const loc = (d: { building: string | null; floor: string | null }) => [d.building, d.floor].filter(Boolean).join(' · ') || 'Belum ditempatkan'

export function buildCapacityReport(input: {
  devices: CDevice[]
  ports: CPort[]
  cables: CCable[]
  netModels: CNetModel[]
  poe: PoeBudget[]
  vlans: CVlan[]
  floors: CFloor[]
  conflictThresholdM?: number
}): CapacityReport {
  const { devices, ports, cables, netModels, poe, vlans, floors } = input
  const links: Map<string, PortLink[]> = portLinks(cables)
  const portsBy = new Map<string, CPort[]>()
  for (const p of ports) portsBy.set(p.device_id, [...(portsBy.get(p.device_id) ?? []), p])
  const model = new Map(netModels.map((m) => [m.id, m]))
  const poeBy = new Map(poe.map((b) => [b.pse.id, b]))
  const cableCount = (id: string) => cables.filter((c) => c.from_device_id === id || c.to_device_id === id).length

  // ---- switch & router ----
  const switches: SwitchRow[] = devices
    .filter((d) => d.type === 'switch' || d.type === 'router')
    .map((d) => {
      const ps = portsBy.get(d.id) ?? []
      let total: number
      let used: number
      const estimated = ps.length === 0
      if (!estimated) {
        total = ps.length
        used = ps.filter((p) => links.has(p.id)).length
      } else {
        const m = d.network_model_id ? model.get(d.network_model_id) : null
        total = m ? (m.ports_rj45 ?? 0) + (m.ports_sfp ?? 0) + (m.ports_sfp_plus ?? 0) + (m.ports_hs ?? 0) : 0
        used = cableCount(d.id)
      }
      const ratio = total ? Math.min(1, used / total) : null
      const b = poeBy.get(d.id)
      const poeRatio = b?.budgetW ? b.usedW / b.budgetW : null
      return {
        id: d.id, name: d.name, type: d.type, location: loc(d), model: [d.brand, d.model].filter(Boolean).join(' '),
        portsTotal: total, portsUsed: used, portsFree: Math.max(0, total - used), portRatio: ratio, portsEstimated: estimated,
        portLevel: level(ratio),
        poeBudgetW: b?.budgetW ?? null, poeUsedW: Math.round((b?.usedW ?? 0) * 10) / 10, poeRatio,
        poeLevel: b ? (poeRatio == null ? 'unknown' : poeRatio > 1 ? 'full' : level(poeRatio)) : 'unknown',
      }
    })
    .sort((a, b) => (b.portRatio ?? -1) - (a.portRatio ?? -1) || a.name.localeCompare(b.name))

  // ---- VLAN / IP ----
  const withIp = devices.filter((d) => d.ip_address)
  const vlanRows: VlanRow[] = vlans.flatMap((v) => {
    const s = parseCidr(v.subnet)
    if (!s) return []
    const ips = withIp.filter((d) => subnetOf(String(d.ip_address), vlans)?.id === v.id).map((d) => String(d.ip_address))
    const used = ips.length + (v.gateway && !ips.includes(v.gateway) ? 1 : 0)
    const dhcp = v.dhcp_start && v.dhcp_end ? (ipToInt(v.dhcp_end) ?? 0) - (ipToInt(v.dhcp_start) ?? 0) + 1 : 0
    const pool = Math.max(1, usableCount(s) - Math.max(0, dhcp))
    const ratio = Math.min(1, used / pool)
    return [{ id: v.id, vlanId: v.vlan_id, name: v.name, subnet: s.cidr, pool, used, free: Math.max(0, pool - used), ratio, level: level(ratio) }]
  }).sort((a, b) => (b.ratio ?? 0) - (a.ratio ?? 0))
  const outsideSubnet = withIp.filter((d) => ipToInt(String(d.ip_address)) != null && !subnetOf(String(d.ip_address), vlans)).length

  // ---- lantai ----
  const threshold = input.conflictThresholdM ?? 15
  const aps = devices.filter((d) => d.type === 'access_point')
  const floorRows: FloorRow[] = floors.map((f) => {
    const fa = aps.filter((d) => d.floor_id === f.id)
    const radios: RadioForConflict[] = fa.flatMap((d) =>
      (d.ap_radios ?? []).map((r) => ({
        id: r.id, deviceId: d.id, deviceName: d.name, floorId: f.id,
        position: d.pos_x != null && d.pos_y != null ? { x: Number(d.pos_x), y: Number(d.pos_y) } : null,
        band: r.band as Band, channel: r.channel, width: r.channel_width,
      })),
    )
    const conf = findConflicts(radios, threshold, { [f.id]: Number(f.scale_px_per_m) || 20 })
    const area = f.width_m && f.height_m ? Math.round(Number(f.width_m) * Number(f.height_m)) : null
    const ch24: Record<number, number> = {}
    for (const r of radios) if (r.band === '2.4GHz') ch24[r.channel] = (ch24[r.channel] ?? 0) + 1
    return {
      id: f.id, location: loc({ building: f.building, floor: f.name }), aps: fa.length, areaM2: area,
      m2PerAp: area && fa.length ? Math.round(area / fa.length) : null,
      conflicts24: conf.filter((c) => c.a.band === '2.4GHz').length,
      conflicts5: conf.filter((c) => c.a.band !== '2.4GHz').length,
      ch24,
    }
  })

  // ---- rekomendasi ----
  const rec: CapacityReport['recommendations'] = []
  for (const s of switches) {
    if (s.portLevel === 'full') rec.push({ level: 'full', text: `${s.name}: tersisa ${s.portsFree} dari ${s.portsTotal} port — siapkan switch tambahan sebelum menambah perangkat di ${s.location}.` })
    else if (s.portLevel === 'warn') rec.push({ level: 'warn', text: `${s.name}: port terpakai ${Math.round((s.portRatio ?? 0) * 100)}% (${s.portsFree} tersisa).` })
    if (s.poeLevel === 'full') rec.push({ level: 'full', text: `${s.name}: PoE ${s.poeUsedW}/${s.poeBudgetW} W — ${(s.poeRatio ?? 0) > 1 ? 'melebihi kapasitas, AP bisa mati/restart' : 'hampir habis'}; pindahkan beban atau pakai injector/switch PoE lain.` })
    else if (s.poeLevel === 'warn') rec.push({ level: 'warn', text: `${s.name}: PoE terpakai ${Math.round((s.poeRatio ?? 0) * 100)}% — AP baru sebaiknya ke switch lain.` })
  }
  for (const v of vlanRows) {
    if (v.level === 'full') rec.push({ level: 'full', text: `VLAN ${v.vlanId} ${v.name} (${v.subnet}): IP statis tersisa ${v.free} — perbesar subnet atau rapikan alokasi.` })
    else if (v.level === 'warn') rec.push({ level: 'warn', text: `VLAN ${v.vlanId} ${v.name}: IP statis terpakai ${Math.round((v.ratio ?? 0) * 100)}%.` })
  }
  for (const f of floorRows) {
    if (f.conflicts24 + f.conflicts5 > 0) rec.push({ level: 'warn', text: `${f.location}: ${f.conflicts24 + f.conflicts5} pasang AP bentrok channel (2.4 GHz: ${f.conflicts24}, 5 GHz: ${f.conflicts5}) — jalankan Channel Planner.` })
  }
  if (outsideSubnet) rec.push({ level: 'warn', text: `${outsideSubnet} perangkat memakai IP di luar subnet VLAN yang terdaftar — cek di menu IP & VLAN.` })
  const noPorts = switches.filter((s) => s.portsEstimated).length
  if (noPorts) rec.push({ level: 'warn', text: `${noPorts} switch/router belum punya data port; pemakaian dihitung dari jumlah kabel. Buat port di tab Port agar akurat.` })
  rec.sort((a, b) => (a.level === b.level ? 0 : a.level === 'full' ? -1 : 1))

  return {
    switches,
    vlans: vlanRows,
    floors: floorRows,
    summary: {
      switches: switches.length,
      freePorts: switches.reduce((s, x) => s + x.portsFree, 0),
      portsFull: switches.filter((s) => s.portLevel === 'full').length,
      portsWarn: switches.filter((s) => s.portLevel === 'warn').length,
      poeOver: switches.filter((s) => s.poeLevel === 'full').length,
      poeWarn: switches.filter((s) => s.poeLevel === 'warn').length,
      vlansFull: vlanRows.filter((v) => v.level === 'full').length,
      vlansWarn: vlanRows.filter((v) => v.level === 'warn').length,
      floorsWithConflicts: floorRows.filter((f) => f.conflicts24 + f.conflicts5 > 0).length,
      outsideSubnet,
    },
    recommendations: rec,
  }
}
