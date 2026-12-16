import { useMemo, useRef, useState } from 'react'
import { Download, GitFork, ZoomIn, ZoomOut } from 'lucide-react'
import { PageContainer } from '@/components/layout/AppLayout'
import { EmptyState, PageHeader, PageLoader } from '@/components/ui/misc'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Field, Select } from '@/components/ui/input'
import { useBuildings, useCables, useDevices } from '@/features/api'
import { DeviceDetailDialog } from '@/features/devices/DeviceDetailDialog'
import { DEVICE_TYPE_COLOR, DEVICE_TYPE_LABEL, STATUS_COLOR, STATUS_LABEL } from '@/lib/constants'
import { buildTopology } from '@/lib/topology'
import { downloadBlob } from '@/lib/exporters'

const NODE_W = 156
const NODE_H = 50
const COL = 176
const ROW = 118
const PAD = 24

export default function TopologyPage() {
  const devicesQ = useDevices()
  const cablesQ = useCables()
  const buildingsQ = useBuildings()
  const [building, setBuilding] = useState('')
  const [zoom, setZoom] = useState(1)
  const [detailId, setDetailId] = useState<string | null>(null)
  const [hover, setHover] = useState<string | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)

  const devices = useMemo(
    () => (devicesQ.data ?? []).filter((d) => !building || d.floors?.building_id === building),
    [devicesQ.data, building],
  )
  const topo = useMemo(() => buildTopology(devices, cablesQ.data ?? []), [devices, cablesQ.data])
  const byId = new Map((devicesQ.data ?? []).map((d) => [d.id, d]))
  const W = topo.width * COL + PAD * 2
  const H = (topo.depth + 1) * ROW + PAD
  const pos = (id: string) => {
    const n = topo.nodes.get(id)!
    return { x: PAD + n.x * COL + (COL - NODE_W) / 2, y: PAD + n.y * ROW }
  }

  function exportSvg() {
    const svg = svgRef.current
    if (!svg) return
    // ganti variabel CSS dengan nilai sebenarnya agar berkas tampil sama di luar aplikasi
    const css = getComputedStyle(document.documentElement)
    const text = new XMLSerializer().serializeToString(svg).replace(/var\((--[\w-]+)\)/g, (_, v: string) => css.getPropertyValue(v).trim() || '#000')
    downloadBlob(new Blob([text], { type: 'image/svg+xml' }), 'topologi-jaringan.svg')
  }

  if (devicesQ.isLoading || cablesQ.isLoading) return <PageLoader />

  return (
    <PageContainer>
      <PageHeader
        title="Topologi Jaringan"
        description="Diagram logis otomatis dari data kabel: router → switch → access point. Patch panel dilipat menjadi tautan langsung."
        actions={
          <>
            <div className="flex rounded-lg border p-0.5">
              <button className="rounded-md p-1.5 hover:bg-muted" aria-label="Perkecil" onClick={() => setZoom((z) => Math.max(0.3, z / 1.2))}><ZoomOut className="size-4" /></button>
              <span className="px-2 py-1 text-xs tabular-nums">{Math.round(zoom * 100)}%</span>
              <button className="rounded-md p-1.5 hover:bg-muted" aria-label="Perbesar" onClick={() => setZoom((z) => Math.min(2.5, z * 1.2))}><ZoomIn className="size-4" /></button>
            </div>
            <Button variant="outline" onClick={exportSvg} disabled={!topo.nodes.size}><Download /> SVG</Button>
          </>
        }
      />
      <div className="mb-4 flex flex-wrap items-end gap-4">
        <Field label="Gedung" className="w-64">
          <Select value={building} onChange={(e) => setBuilding(e.target.value)}>
            <option value="">Semua gedung</option>
            {buildingsQ.data?.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </Select>
        </Field>
        <div className="flex flex-wrap gap-3 pb-2 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5"><svg width="28" height="6"><line x1="0" y1="3" x2="28" y2="3" stroke="var(--muted-fg)" strokeWidth="1.5" /></svg> Tautan</span>
          <span className="flex items-center gap-1.5"><svg width="28" height="6"><line x1="0" y1="3" x2="28" y2="3" stroke="var(--muted-fg)" strokeWidth="1.5" strokeDasharray="4 3" /></svg> Tautan cadangan / loop</span>
          <span>Label tautan: port atas ↔ port bawah</span>
        </div>
      </div>

      {!topo.nodes.size ? (
        <EmptyState icon={<GitFork className="size-8" />} title="Belum ada tautan" description="Gambar kabel antar perangkat di editor denah (isi perangkat asal & tujuan) agar topologi terbentuk." />
      ) : (
        <Card>
          <CardContent className="overflow-auto p-0">
            <svg ref={svgRef} width={W * zoom} height={H * zoom} viewBox={`0 0 ${W} ${H}`} xmlns="http://www.w3.org/2000/svg" role="img" aria-label={`Topologi ${topo.nodes.size} perangkat`} className="mx-auto block" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
              <rect width={W} height={H} fill="var(--card)" />
              {/* tautan */}
              {topo.edges.map((e) => {
                const na = topo.nodes.get(e.a)!
                const nb = topo.nodes.get(e.b)!
                const [top, bottom] = na.depth <= nb.depth ? [e.a, e.b] : [e.b, e.a]
                const p1 = pos(top)
                const p2 = pos(bottom)
                const x1 = p1.x + NODE_W / 2
                const y1 = p1.y + NODE_H
                const x2 = p2.x + NODE_W / 2
                const y2 = p2.y
                const mid = (y1 + y2) / 2
                const active = hover === e.a || hover === e.b
                const topPort = top === e.a ? e.aPort : e.bPort
                const bottomPort = top === e.a ? e.bPort : e.aPort
                const d = e.redundant
                  ? `M${x1},${y1} C${x1},${y1 + 50} ${x2},${y2 - 50} ${x2},${y2}`
                  : `M${x1},${y1} V${mid} H${x2} V${y2}`
                const label = [topPort, bottomPort].some(Boolean) ? `${topPort ?? '?'} ↔ ${bottomPort ?? '?'}` : ''
                return (
                  <g key={e.id}>
                    <path d={d} fill="none" stroke={active ? 'var(--primary)' : 'var(--muted-fg)'} strokeWidth={active ? 2.5 : 1.5} strokeDasharray={e.redundant ? '5 4' : undefined} opacity={active ? 1 : 0.7} />
                    {(label || e.via.length > 0) && (
                      <text x={x2 + 6} y={y2 - 8} fontSize={10} fill="var(--muted-fg)">
                        {label}{e.via.length ? `${label ? ' · ' : ''}via ${e.via.join(', ')}` : ''}
                      </text>
                    )}
                  </g>
                )
              })}
              {/* perangkat */}
              {[...topo.nodes.values()].map((n) => {
                const dev = byId.get(n.id)
                if (!dev) return null
                const { x, y } = pos(n.id)
                const sub = dev.ip_address ? String(dev.ip_address) : DEVICE_TYPE_LABEL[dev.type]
                return (
                  <g
                    key={n.id}
                    transform={`translate(${x},${y})`}
                    onClick={() => setDetailId(n.id)}
                    onMouseEnter={() => setHover(n.id)}
                    onMouseLeave={() => setHover(null)}
                    style={{ cursor: 'pointer' }}
                    role="button"
                    aria-label={`${dev.name}, ${DEVICE_TYPE_LABEL[dev.type]}, ${STATUS_LABEL[dev.status]}`}
                  >
                    <title>{`${dev.name} · ${DEVICE_TYPE_LABEL[dev.type]} · ${STATUS_LABEL[dev.status]}`}</title>
                    <rect width={NODE_W} height={NODE_H} rx={8} fill="var(--card)" stroke={hover === n.id ? 'var(--primary)' : 'var(--border)'} strokeWidth={hover === n.id ? 2 : 1} />
                    <rect width={5} height={NODE_H} rx={2} fill={DEVICE_TYPE_COLOR[dev.type]} />
                    <circle cx={NODE_W - 12} cy={12} r={5} fill={STATUS_COLOR[dev.status]} />
                    <text x={14} y={21} fontSize={12} fontWeight={600} fill="var(--fg)">{dev.name.length > 18 ? `${dev.name.slice(0, 17)}…` : dev.name}</text>
                    <text x={14} y={38} fontSize={10.5} fill="var(--muted-fg)">{sub}{dev.status !== 'active' ? ` · ${STATUS_LABEL[dev.status]}` : ''}</text>
                  </g>
                )
              })}
            </svg>
          </CardContent>
        </Card>
      )}

      {topo.isolated.length > 0 && (
        <div className="mt-4 text-sm">
          <div className="mb-1 text-muted-foreground">Belum terhubung kabel ({topo.isolated.length}):</div>
          <div className="flex flex-wrap gap-1.5">
            {topo.isolated.map((id) => (
              <button key={id} onClick={() => setDetailId(id)} className="rounded-full border px-2.5 py-0.5 text-xs hover:bg-muted">{byId.get(id)?.name}</button>
            ))}
          </div>
        </div>
      )}

      <DeviceDetailDialog device={devicesQ.data?.find((d) => d.id === detailId) ?? null} onClose={() => setDetailId(null)} />
    </PageContainer>
  )
}
