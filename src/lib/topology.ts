/**
 * Topologi logis dari data kabel.
 *  - Perangkat pasif (patch panel, titik LAN) "dilipat": kabel A→PP:5 dan PP:5→B menjadi tautan A–B (via PP:5).
 *  - Akar: router; bila tidak ada, switch dengan tautan terbanyak. Tiap komponen terhubung punya akarnya sendiri.
 *  - Tata letak pohon rapi (BFS + lebar subtree); tautan yang bukan bagian pohon (redundan/loop) ditandai.
 */
type Device = { id: string; name: string; type: string; status?: string; ip_address?: unknown }
type Cable = {
  id: string
  from_device_id: string | null
  to_device_id: string | null
  from_port_id?: string | null
  to_port_id?: string | null
  from_port: string | null
  to_port: string | null
  cable_type: string
}

export type TopoEdge = {
  id: string
  a: string
  b: string
  aPort: string | null
  bPort: string | null
  via: string[]
  cableType: string
  redundant: boolean
}
export type TopoNode = { id: string; depth: number; x: number; y: number; parent: string | null }
export type Topology = { nodes: Map<string, TopoNode>; edges: TopoEdge[]; width: number; depth: number; isolated: string[] }

const PASSIVE = new Set(['patch_panel', 'lan_port'])
const TYPE_RANK: Record<string, number> = { router: 0, switch: 1, access_point: 3, other: 4, rack: 5 }

/** Gabungkan kabel lewat perangkat pasif menjadi tautan antar perangkat aktif. */
export function collapseLinks(devices: Device[], cables: Cable[]): TopoEdge[] {
  const byId = new Map(devices.map((d) => [d.id, d]))
  const isPassive = (id: string | null) => !!id && PASSIVE.has(byId.get(id)?.type ?? '')
  const end = (c: Cable, side: 'from' | 'to') =>
    side === 'from'
      ? { dev: c.from_device_id, portId: c.from_port_id ?? null, port: c.from_port }
      : { dev: c.to_device_id, portId: c.to_port_id ?? null, port: c.to_port }

  const edges: TopoEdge[] = []
  const used = new Set<string>()
  const valid = cables.filter((c) => c.from_device_id && c.to_device_id && byId.has(c.from_device_id) && byId.has(c.to_device_id))

  // Telusuri dari ujung aktif melewati perangkat pasif sampai bertemu perangkat aktif lain
  for (const c of valid) {
    for (const side of ['from', 'to'] as const) {
      const start = end(c, side)
      const other = end(c, side === 'from' ? 'to' : 'from')
      if (isPassive(start.dev)) continue
      const via: string[] = []
      let cur = other
      let curCable = c
      let guard = 0
      while (isPassive(cur.dev) && guard++ < 8) {
        const p = byId.get(cur.dev!)!
        via.push(cur.port ? `${p.name}:${cur.port}` : p.name)
        const siblings = valid.filter((x) => x.id !== curCable.id && (x.from_device_id === p.id || x.to_device_id === p.id))
        const samePort = cur.portId
          ? siblings.filter((x) => (x.from_device_id === p.id ? x.from_port_id : x.to_port_id) === cur.portId)
          : cur.port
            ? siblings.filter((x) => (x.from_device_id === p.id ? x.from_port : x.to_port) === cur.port)
            : siblings.length === 1 ? siblings : []
        if (samePort.length !== 1) break
        curCable = samePort[0]
        cur = curCable.from_device_id === p.id ? end(curCable, 'to') : end(curCable, 'from')
      }
      if (isPassive(cur.dev) || !cur.dev || cur.dev === start.dev) continue
      const key = [start.dev, cur.dev].sort().join('|') + '|' + [c.id, curCable.id].sort().join(',')
      if (used.has(key)) continue
      used.add(key)
      edges.push({ id: key, a: start.dev!, b: cur.dev, aPort: start.port, bPort: cur.port, via, cableType: c.cable_type, redundant: false })
    }
  }
  return edges
}

export function buildTopology(devices: Device[], cables: Cable[]): Topology {
  const active = devices.filter((d) => !PASSIVE.has(d.type) && d.type !== 'rack')
  const byId = new Map(active.map((d) => [d.id, d]))
  const edges = collapseLinks(devices, cables).filter((e) => byId.has(e.a) && byId.has(e.b))
  const adj = new Map<string, TopoEdge[]>()
  edges.forEach((e) => {
    adj.set(e.a, [...(adj.get(e.a) ?? []), e])
    adj.set(e.b, [...(adj.get(e.b) ?? []), e])
  })
  const rank = (id: string) => TYPE_RANK[byId.get(id)?.type ?? 'other'] ?? 4
  const name = (id: string) => byId.get(id)?.name ?? ''

  const nodes = new Map<string, TopoNode>()
  const children = new Map<string, string[]>()
  const treeEdges = new Set<string>()
  const connected = active.filter((d) => adj.has(d.id))
  const isolated = active.filter((d) => !adj.has(d.id)).map((d) => d.id).sort((a, b) => name(a).localeCompare(name(b)))

  // pilih akar per komponen: router dulu, lalu derajat terbanyak
  const candidates = [...connected].sort((a, b) => rank(a.id) - rank(b.id) || (adj.get(b.id)!.length - adj.get(a.id)!.length) || a.name.localeCompare(b.name))
  const roots: string[] = []
  for (const c of candidates) {
    if (nodes.has(c.id)) continue
    roots.push(c.id)
    nodes.set(c.id, { id: c.id, depth: 0, x: 0, y: 0, parent: null })
    const queue = [c.id]
    while (queue.length) {
      const cur = queue.shift()!
      const next = (adj.get(cur) ?? [])
        .map((e) => ({ e, other: e.a === cur ? e.b : e.a }))
        .sort((x, y) => rank(x.other) - rank(y.other) || name(x.other).localeCompare(name(y.other)))
      for (const { e, other } of next) {
        if (nodes.has(other)) continue
        nodes.set(other, { id: other, depth: nodes.get(cur)!.depth + 1, x: 0, y: 0, parent: cur })
        children.set(cur, [...(children.get(cur) ?? []), other])
        treeEdges.add(e.id)
        queue.push(other)
      }
    }
  }
  edges.forEach((e) => (e.redundant = !treeEdges.has(e.id)))

  // lebar subtree → posisi x (daun berurutan), induk di tengah anak-anaknya
  let cursor = 0
  const place = (id: string): number => {
    const kids = children.get(id) ?? []
    const n = nodes.get(id)!
    n.y = n.depth
    if (!kids.length) {
      n.x = cursor++
      return n.x
    }
    const xs = kids.map(place)
    n.x = (xs[0] + xs[xs.length - 1]) / 2
    return n.x
  }
  roots.forEach((r) => {
    place(r)
    cursor += 0.5 // jarak antar komponen
  })

  const depth = Math.max(0, ...[...nodes.values()].map((n) => n.depth))
  return { nodes, edges, width: Math.max(1, cursor - 0.5), depth, isolated }
}
