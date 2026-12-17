import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { AlertTriangle, CheckCircle2, FileSpreadsheet, FileText } from 'lucide-react'
import { PageLoader, tableCls } from '@/components/ui/misc'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Field, Select } from '@/components/ui/input'
import { useAuth } from '@/features/auth/AuthProvider'
import { useBuildings, useCables, useDevices, useFloors, useNetworkModels, usePorts, useVlans } from '@/features/api'
import { usePoeBudgets } from '@/features/poe/usePoe'
import { buildCapacityReport, type Level } from '@/lib/capacityReport'
import { exportCapacityPdf, exportCapacityXlsx } from '@/lib/exporters'
import { cn, errorMessage } from '@/lib/utils'

const TONE: Record<Level, 'green' | 'yellow' | 'red' | 'gray'> = { ok: 'green', warn: 'yellow', full: 'red', unknown: 'gray' }
const TEXT: Record<Level, string> = { ok: 'Aman', warn: 'Waspada', full: 'Penuh', unknown: '—' }

function Bar({ ratio, lv }: { ratio: number | null; lv: Level }) {
  if (ratio == null) return <span className="text-muted-foreground">—</span>
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 w-20 overflow-hidden rounded-full bg-muted">
        <div className={cn('h-full rounded-full', lv === 'full' ? 'bg-red-500' : lv === 'warn' ? 'bg-amber-500' : 'bg-emerald-500')} style={{ width: `${Math.min(100, ratio * 100)}%` }} />
      </div>
      <span className="tabular-nums text-xs">{Math.round(ratio * 100)}%</span>
    </div>
  )
}

export function CapacityView() {
  const { organization } = useAuth()
  const [building, setBuilding] = useState('')
  const devices = useDevices()
  const ports = usePorts()
  const cables = useCables()
  const netModels = useNetworkModels()
  const vlans = useVlans()
  const floors = useFloors()
  const buildings = useBuildings()
  const poe = usePoeBudgets()

  const report = useMemo(() => {
    const inScope = (bId: string | null | undefined) => !building || bId === building
    const devs = (devices.data ?? []).filter((d) => inScope(d.floors?.building_id))
    const ids = new Set(devs.map((d) => d.id))
    return buildCapacityReport({
      devices: devs.map((d) => ({ ...d, pos_x: d.pos_x == null ? null : Number(d.pos_x), pos_y: d.pos_y == null ? null : Number(d.pos_y), building: d.floors?.buildings?.name ?? null, floor: d.floors?.name ?? null })),
      ports: (ports.data ?? []).filter((p) => ids.has(p.device_id)),
      cables: cables.data ?? [],
      netModels: netModels.data ?? [],
      poe: poe.data.filter((b) => ids.has(b.pse.id)),
      // VLAN berlaku untuk seluruh organisasi; saat memfilter gedung, pemakaian IP dihitung dari perangkat gedung itu saja
      vlans: vlans.data ?? [],
      floors: (floors.data ?? []).filter((f) => inScope(f.building_id)).map((f) => ({ ...f, building: f.buildings?.name ?? null, scale_px_per_m: Number(f.scale_px_per_m), width_m: f.width_m == null ? null : Number(f.width_m), height_m: f.height_m == null ? null : Number(f.height_m) })),
    })
  }, [building, devices.data, ports.data, cables.data, netModels.data, vlans.data, floors.data, poe.data])

  if (devices.isLoading || ports.isLoading || cables.isLoading || vlans.isLoading || floors.isLoading || poe.isLoading) return <PageLoader />

  const scope = building ? (buildings.data?.find((b) => b.id === building)?.name ?? 'Gedung') : 'Semua gedung'
  const meta = { orgName: organization?.name, scope }
  const s = report.summary

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Field label="Cakupan" className="w-64">
          <Select value={building} onChange={(e) => setBuilding(e.target.value)}>
            <option value="">Semua gedung</option>
            {(buildings.data ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </Select>
        </Field>
        <div className="ml-auto flex gap-2">
          <Button variant="outline" onClick={() => exportCapacityXlsx(report, meta).catch((e) => toast.error(errorMessage(e)))}><FileSpreadsheet /> Excel</Button>
          <Button onClick={() => exportCapacityPdf(report, meta).catch((e) => toast.error(errorMessage(e)))}><FileText /> PDF</Button>
        </div>
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {[
          ['Switch & router', s.switches, null],
          ['Port bebas', s.freePorts, null],
          ['Port hampir/penuh', `${s.portsWarn} / ${s.portsFull}`, s.portsFull ? 'red' : s.portsWarn ? 'amber' : null],
          ['PoE hampir/penuh', `${s.poeWarn} / ${s.poeOver}`, s.poeOver ? 'red' : s.poeWarn ? 'amber' : null],
          ['VLAN hampir/penuh', `${s.vlansWarn} / ${s.vlansFull}`, s.vlansFull ? 'red' : s.vlansWarn ? 'amber' : null],
          ['Lantai ada bentrok', s.floorsWithConflicts, s.floorsWithConflicts ? 'amber' : null],
        ].map(([label, value, tone]) => (
          <div key={String(label)} className="rounded-xl border bg-card p-3">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className={cn('mt-1 text-xl font-semibold tabular-nums', tone === 'red' && 'text-destructive', tone === 'amber' && 'text-amber-600')}>{value}</p>
          </div>
        ))}
      </div>

      <h2 className="mb-2 font-semibold">Rekomendasi</h2>
      {report.recommendations.length ? (
        <ul className="mb-6 divide-y rounded-xl border bg-card text-sm">
          {report.recommendations.map((r, i) => (
            <li key={i} className="flex items-start gap-2 px-3 py-2">
              <AlertTriangle className={cn('mt-0.5 size-4 shrink-0', r.level === 'full' ? 'text-destructive' : 'text-amber-500')} />
              <span>{r.text}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mb-6 flex items-center gap-2 rounded-lg border bg-card px-3 py-3 text-sm text-muted-foreground"><CheckCircle2 className="size-4 text-emerald-600" /> Kapasitas aman, tidak ada tindakan mendesak.</p>
      )}

      <h2 className="mb-2 font-semibold">Port & PoE per switch/router</h2>
      <div className={cn(tableCls.wrap, 'mb-6')}>
        <table className={tableCls.table}>
          <thead><tr>{['Perangkat', 'Lokasi', 'Port', 'Pemakaian port', 'PoE (W)', 'Pemakaian PoE'].map((h) => <th key={h} className={tableCls.th}>{h}</th>)}</tr></thead>
          <tbody>
            {report.switches.map((x) => (
              <tr key={x.id}>
                <td className={tableCls.td}>
                  <Link to={`/inventory?device=${x.id}`} className="font-medium hover:underline">{x.name}</Link>
                  <span className="block text-xs text-muted-foreground">{x.model || '—'}</span>
                </td>
                <td className={tableCls.td}>{x.location}</td>
                <td className={cn(tableCls.td, 'tabular-nums')}>
                  {x.portsUsed}/{x.portsTotal || '?'} {x.portsEstimated && <span className="text-xs text-muted-foreground" title="Port belum dibuat; terpakai dihitung dari jumlah kabel">(est.)</span>}
                </td>
                <td className={tableCls.td}><div className="flex items-center gap-2"><Bar ratio={x.portRatio} lv={x.portLevel} />{x.portLevel !== 'ok' && x.portLevel !== 'unknown' && <Badge tone={TONE[x.portLevel]}>{TEXT[x.portLevel]}</Badge>}</div></td>
                <td className={cn(tableCls.td, 'tabular-nums')}>{x.poeBudgetW ? `${x.poeUsedW}/${x.poeBudgetW}` : '—'}</td>
                <td className={tableCls.td}><div className="flex items-center gap-2"><Bar ratio={x.poeRatio} lv={x.poeLevel} />{(x.poeLevel === 'warn' || x.poeLevel === 'full') && <Badge tone={TONE[x.poeLevel]}>{TEXT[x.poeLevel]}</Badge>}</div></td>
              </tr>
            ))}
            {!report.switches.length && <tr><td colSpan={6} className={cn(tableCls.td, 'text-muted-foreground')}>Belum ada switch atau router.</td></tr>}
          </tbody>
        </table>
      </div>

      <h2 className="mb-2 font-semibold">IP statis per VLAN</h2>
      {report.vlans.length ? (
        <div className={cn(tableCls.wrap, 'mb-6')}>
          <table className={tableCls.table}>
            <thead><tr>{['VLAN', 'Subnet', 'Pool statis', 'Terpakai', 'Sisa', 'Pemakaian'].map((h) => <th key={h} className={tableCls.th}>{h}</th>)}</tr></thead>
            <tbody>
              {report.vlans.map((v) => (
                <tr key={v.id}>
                  <td className={tableCls.td}><b>{v.vlanId}</b> {v.name}</td>
                  <td className={cn(tableCls.td, 'font-mono text-xs')}>{v.subnet}</td>
                  <td className={tableCls.td}>{v.pool}</td>
                  <td className={tableCls.td}>{v.used}</td>
                  <td className={tableCls.td}>{v.free}</td>
                  <td className={tableCls.td}><Bar ratio={v.ratio} lv={v.level} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mb-6 rounded-lg border bg-card px-3 py-3 text-sm text-muted-foreground">Belum ada VLAN. Tambahkan di menu <Link to="/ipam" className="underline">IP & VLAN</Link>.</p>
      )}

      <h2 className="mb-2 font-semibold">Kepadatan AP & bentrok channel per lantai</h2>
      <div className={cn(tableCls.wrap, 'mb-4')}>
        <table className={tableCls.table}>
          <thead><tr>{['Lantai', 'AP', 'Luas', 'm² per AP', 'Bentrok 2.4 GHz', 'Bentrok 5 GHz', 'Channel 2.4 GHz'].map((h) => <th key={h} className={tableCls.th}>{h}</th>)}</tr></thead>
          <tbody>
            {report.floors.map((f) => (
              <tr key={f.id}>
                <td className={tableCls.td}><Link to={`/floors/${f.id}`} className="font-medium hover:underline">{f.location}</Link></td>
                <td className={tableCls.td}>{f.aps}</td>
                <td className={tableCls.td}>{f.areaM2 ? `${f.areaM2} m²` : '—'}</td>
                <td className={tableCls.td}>{f.m2PerAp ?? '—'}</td>
                <td className={cn(tableCls.td, f.conflicts24 > 0 && 'font-medium text-amber-600')}>{f.conflicts24}</td>
                <td className={cn(tableCls.td, f.conflicts5 > 0 && 'font-medium text-amber-600')}>{f.conflicts5}</td>
                <td className={cn(tableCls.td, 'text-xs')}>{Object.entries(f.ch24).map(([c, n]) => `ch${c}×${n}`).join(' · ') || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">
        Ambang: ≥ 75% waspada, ≥ 90% penuh. Pemakaian port dihitung dari kabel yang tersambung ke port; bentrok channel = AP dengan channel tumpang tindih dalam jarak &lt; 15 m di lantai yang sama.
      </p>
    </>
  )
}
