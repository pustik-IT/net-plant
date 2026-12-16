import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router'
import { Activity, AlertTriangle, ClipboardCheck, Building2, Cable, CalendarClock, Layers, Radio, ShieldAlert, Wrench, Zap } from 'lucide-react'
import { PageContainer } from '@/components/layout/AppLayout'
import { PageHeader, PageLoader, tableCls } from '@/components/ui/misc'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { BarCard } from '@/components/charts/BarCard'
import { useAuth } from '@/features/auth/AuthProvider'
import { useBuildings, useCables, useChangeLogs, useDeviceMonitor, useDevices, useFloors, useMaintenanceSchedule } from '@/features/api'
import { MonitorDot } from '@/features/monitor/MonitorDot'
import { ago, monitorState } from '@/lib/monitor'
import { findConflicts, type Band, type RadioForConflict } from '@/lib/channel-utils'
import { DEVICE_TYPE_LABEL, STATUS_LABEL, STATUS_TONE } from '@/lib/constants'
import { useEditor } from '@/stores/editor'
import { usePoeBudgets } from '@/features/poe/usePoe'
import { PoeBar } from '@/features/poe/PoeBar'
import { reminders } from '@/lib/maintenance'
import { deviceIssues, ISSUE_LABEL } from '@/lib/dataQuality'
import { Constants } from '@/types/database.types'

function Stat({ icon: Icon, label, value, sub, tone }: { icon: typeof Building2; label: string; value: string | number; sub?: string; tone?: 'warn' }) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{label}</p>
        <Icon className={tone === 'warn' ? 'size-4 text-destructive' : 'size-4 text-muted-foreground'} />
      </div>
      <p className="mt-2 text-3xl font-semibold tabular-nums">{value}</p>
      {sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}
    </Card>
  )
}

const TABLE_LABEL: Record<string, string> = { devices: 'Perangkat', ap_radios: 'Radio AP', cables: 'Kabel', floors: 'Lantai', buildings: 'Gedung' }
const ACTION_LABEL: Record<string, string> = { INSERT: 'ditambahkan', UPDATE: 'diubah', DELETE: 'dihapus' }

export default function DashboardPage() {
  const navigate = useNavigate()
  const poe = usePoeBudgets()
  const schedule = useMaintenanceSchedule()
  const monitor = useDeviceMonitor()
  const { organization, profile, isAdmin } = useAuth()
  const buildings = useBuildings()
  const floors = useFloors()
  const devices = useDevices()
  const cables = useCables()
  const logs = useChangeLogs(undefined, 10)
  const threshold = useEditor((s) => s.conflictThresholdM)

  const stats = useMemo(() => {
    const list = devices.data ?? []
    const aps = list.filter((d) => d.type === 'access_point')
    const scale = Object.fromEntries((floors.data ?? []).map((f) => [f.id, Number(f.scale_px_per_m)]))
    const radios: RadioForConflict[] = aps.flatMap((d) =>
      d.ap_radios.map((r) => ({
        id: r.id, deviceId: d.id, deviceName: d.name, floorId: d.floor_id,
        position: d.pos_x != null && d.pos_y != null ? { x: Number(d.pos_x), y: Number(d.pos_y) } : null,
        band: r.band as Band, channel: r.channel, width: r.channel_width,
      })),
    )
    const cableByType = Constants.public.Enums.cable_type
      .map((t) => ({ label: t, value: Math.round((cables.data ?? []).filter((c) => c.cable_type === t).reduce((s, c) => s + Number(c.length_m ?? 0), 0) * 10) / 10 }))
      .filter((x) => x.value > 0)
    const byType = Constants.public.Enums.device_type
      .map((t) => ({ label: DEVICE_TYPE_LABEL[t], value: list.filter((d) => d.type === t).length }))
      .filter((x) => x.value > 0)
    return {
      aps,
      apActive: aps.filter((d) => d.status === 'active').length,
      conflicts: findConflicts(radios, threshold, scale).length,
      attention: list.filter((d) => d.status === 'maintenance' || d.status === 'broken'),
      totalCable: cableByType.reduce((s, x) => s + x.value, 0),
      cableByType,
      byType,
      unplaced: list.filter((d) => !d.floor_id).length,
    }
  }, [devices.data, floors.data, cables.data, threshold])

  if (devices.isLoading || buildings.isLoading) return <PageLoader />

  return (
    <PageContainer>
      <PageHeader title={`Halo, ${profile?.full_name?.split(' ')[0] || 'tim IT'}`} description={organization?.name} />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Stat icon={Building2} label="Gedung" value={buildings.data?.length ?? 0} />
        <Stat icon={Layers} label="Lantai" value={floors.data?.length ?? 0} />
        <Stat icon={Radio} label="Access point aktif" value={`${stats.apActive}/${stats.aps.length}`} sub={`${stats.aps.length - stats.apActive} tidak aktif`} />
        <Stat icon={Cable} label="Total kabel" value={`${stats.totalCable.toLocaleString('id-ID')} m`} sub={`${cables.data?.length ?? 0} jalur`} />
        <Stat icon={AlertTriangle} label="Bentrok channel" value={stats.conflicts} sub={`ambang ${threshold} m`} tone={stats.conflicts ? 'warn' : undefined} />
      </div>
      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <BarCard title="Panjang kabel per jenis" data={stats.cableByType} unit=" m" />
        <BarCard title="Perangkat per tipe" description={stats.unplaced ? `${stats.unplaced} perangkat belum ditempatkan di denah` : undefined} data={stats.byType} unit=" unit" />
      </div>
      {(() => {
        const list = deviceIssues(devices.data ?? [])
        if (!list.length) return null
        const errors = list.filter((x) => x.issues.some((i) => i.severity === 'error')).length
        return (
          <Card className="mb-6">
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2"><ClipboardCheck className="size-4" /> Data perlu dirapikan</CardTitle>
              <div className="flex flex-wrap gap-2 text-sm">
                {errors > 0 && <Badge tone="red">{errors} di luar regulasi</Badge>}
                <Badge tone="yellow">{list.length} perangkat</Badge>
              </div>
            </CardHeader>
            <CardContent>
              <ul className="divide-y text-sm">
                {list.slice(0, 8).map((x) => (
                  <li key={x.id} className="flex cursor-pointer flex-wrap items-center gap-2 py-2 hover:bg-muted/40" onClick={() => navigate(`/inventory?device=${x.id}`)}>
                    <b>{x.name}</b>
                    {[...new Set(x.issues.map((i) => i.kind))].map((k) => (
                      <Badge key={k} tone={x.issues.some((i) => i.kind === k && i.severity === 'error') ? 'red' : 'yellow'}>{ISSUE_LABEL[k]}</Badge>
                    ))}
                    <span className="w-full text-xs text-muted-foreground">{x.issues[0].text}</span>
                  </li>
                ))}
              </ul>
              {list.length > 8 && <p className="mt-2 text-xs text-muted-foreground">+{list.length - 8} perangkat lainnya</p>}
            </CardContent>
          </Card>
        )
      })()}
      {(() => {
        const rows = (monitor.data ?? []).filter((m) => m.last_check_at)
        const devById = new Map((devices.data ?? []).map((d) => [d.id, d]))
        if (!rows.length) {
          return isAdmin ? (
            <Card className="mb-6 border-dashed">
              <CardContent className="flex flex-wrap items-center gap-3 pt-4 text-sm">
                <Activity className="size-5 text-muted-foreground" />
                <span className="text-muted-foreground">Status online/offline perangkat belum dipantau. Pasang agen pemantau di jaringan lokal.</span>
                <Link to="/settings#agen" className="text-primary hover:underline">Atur agen →</Link>
              </CardContent>
            </Card>
          ) : null
        }
        const states = rows.map((r) => ({ r, s: monitorState(r) }))
        const count = (k: string) => states.filter((x) => x.s === k).length
        const offline = states.filter((x) => x.s === 'offline' && devById.has(x.r.device_id))
        const stale = count('stale')
        return (
          <Card className="mb-6">
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2"><Activity className="size-4" /> Status jaringan</CardTitle>
              <div className="flex flex-wrap gap-2 text-sm">
                <Badge tone="green">{count('online')} online</Badge>
                <Badge tone={offline.length ? 'red' : 'gray'}>{offline.length} offline</Badge>
                {stale > 0 && <Badge tone="yellow">{stale} tidak dilaporkan</Badge>}
              </div>
            </CardHeader>
            <CardContent>
              {offline.length === 0 ? (
                <p className="text-sm text-muted-foreground">Semua perangkat yang dipantau merespons.{stale ? ' Sebagian laporan sudah basi — periksa apakah agen masih berjalan.' : ''}</p>
              ) : (
                <ul className="divide-y text-sm">
                  {offline.map(({ r }) => {
                    const d = devById.get(r.device_id)!
                    return (
                      <li key={r.device_id} className="flex cursor-pointer flex-wrap items-center gap-2 py-2 hover:bg-muted/40" onClick={() => navigate(`/inventory?device=${d.id}`)}>
                        <MonitorDot row={r} showText={false} />
                        <b>{d.name}</b>
                        <span className="font-mono text-xs text-muted-foreground">{String(d.ip_address ?? '')}</span>
                        <span className="text-muted-foreground">{[d.floors?.buildings?.name, d.floors?.name, d.rooms?.name].filter(Boolean).join(' · ')}</span>
                        <span className="ml-auto text-xs text-muted-foreground">terakhir terlihat {ago(r.last_seen_at)}</span>
                      </li>
                    )
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        )
      })()}
      {poe.data.length > 0 && (
        <Card className="mb-6">
          <CardHeader><CardTitle className="flex items-center gap-2"><Zap className="size-4" /> Pemakaian PoE per switch</CardTitle></CardHeader>
          <CardContent className="grid gap-5 md:grid-cols-2">
            {poe.data.map((b) => (
              <div key={b.pse.id}>
                <button className="mb-1 text-left font-medium hover:underline" onClick={() => navigate(`/inventory?device=${b.pse.id}`)}>{b.pse.name}</button>
                <span className="ml-2 text-xs text-muted-foreground">{b.loads.length} perangkat{b.poePortsTotal ? ` · ${b.poePortsTotal} port PoE` : ''}</span>
                <PoeBar b={b} />
              </div>
            ))}
          </CardContent>
        </Card>
      )}
      {(() => {
        const list = reminders(devices.data ?? [], schedule.data ?? [])
        if (!list.length) return null
        const Icon = { garansi: ShieldAlert, eol: AlertTriangle, jadwal: CalendarClock }
        return (
          <Card className="mb-6">
            <CardHeader><CardTitle className="flex items-center gap-2"><CalendarClock className="size-4" /> Pengingat perawatan & garansi</CardTitle></CardHeader>
            <CardContent>
              <ul className="divide-y text-sm">
                {list.slice(0, 12).map((r) => {
                  const I = Icon[r.kind]
                  return (
                    <li key={`${r.deviceId}-${r.kind}`} className="flex cursor-pointer flex-wrap items-center gap-2 py-2 hover:bg-muted/40" onClick={() => navigate(`/inventory?device=${r.deviceId}`)}>
                      <I className={r.overdue ? 'size-4 text-destructive' : 'size-4 text-amber-600'} />
                      <b>{r.deviceName}</b>
                      <span className="text-muted-foreground">{r.text}</span>
                      <Badge tone={r.overdue ? 'red' : 'yellow'} className="ml-auto">{new Date(`${r.date}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}</Badge>
                    </li>
                  )
                })}
              </ul>
              {list.length > 12 && <p className="mt-2 text-xs text-muted-foreground">+{list.length - 12} pengingat lain</p>}
            </CardContent>
          </Card>
        )
      })()}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2"><Wrench className="size-4" /> Perlu perhatian</CardTitle>
            <Link to="/inventory" className="text-xs text-primary hover:underline">Inventaris →</Link>
          </CardHeader>
          <CardContent>
            {!stats.attention.length ? (
              <p className="text-sm text-muted-foreground">Semua perangkat dalam kondisi baik.</p>
            ) : (
              <div className={tableCls.wrap}>
                <table className={tableCls.table}>
                  <tbody>
                    {stats.attention.map((d) => (
                      <tr key={d.id} className="cursor-pointer hover:bg-muted/40" onClick={() => d.floor_id && navigate(`/floors/${d.floor_id}?highlight=${d.id}`)}>
                        <td className={`${tableCls.td} font-medium`}>{d.name}</td>
                        <td className={tableCls.td}>{[d.floors?.buildings?.name, d.floors?.name].filter(Boolean).join(' · ') || '—'}</td>
                        <td className={`${tableCls.td} text-right`}><Badge tone={STATUS_TONE[d.status]}>{STATUS_LABEL[d.status]}</Badge></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Aktivitas terbaru</CardTitle></CardHeader>
          <CardContent>
            {!logs.data?.length ? (
              <p className="text-sm text-muted-foreground">Belum ada aktivitas.</p>
            ) : (
              <ul className="divide-y text-sm">
                {logs.data.map((l) => {
                  const data = (l.new_data ?? l.old_data) as { name?: string; label?: string; band?: string; channel?: number } | null
                  const what = data?.name ?? data?.label ?? (data?.band ? `${data.band} CH ${data.channel}` : '')
                  return (
                    <li key={l.id} className="flex justify-between gap-3 py-2">
                      <span className="min-w-0 truncate">{TABLE_LABEL[l.table_name] ?? l.table_name} <b>{what}</b> {ACTION_LABEL[l.action]}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">{new Date(l.created_at).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })}</span>
                    </li>
                  )
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </PageContainer>
  )
}
