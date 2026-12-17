import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { AlertTriangle, FileSpreadsheet, FileText } from 'lucide-react'
import { PageContainer } from '@/components/layout/AppLayout'
import { PageHeader, PageLoader, Tabs, tableCls } from '@/components/ui/misc'
import { CapacityView } from '@/features/reports/CapacityView'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Field, Select } from '@/components/ui/input'
import { useAuth } from '@/features/auth/AuthProvider'
import { useBuildings, useDeviceMonitor, useDevices, useMaintenanceForReport, useStatusEvents } from '@/features/api'
import { buildDeviceReport, formatDuration } from '@/lib/deviceReport'
import { exportDeviceReportPdf, exportDeviceReportXlsx } from '@/lib/exporters'
import { STATUS_LABEL } from '@/lib/constants'
import { cn, errorMessage } from '@/lib/utils'

type PeriodKey = '7d' | '30d' | 'month' | 'prev'

function period(key: PeriodKey, now = new Date()): { start: Date; end: Date; label: string } {
  const fmt = (d: Date) => d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })
  if (key === 'month' || key === 'prev') {
    const m = key === 'month' ? now.getMonth() : now.getMonth() - 1
    const start = new Date(now.getFullYear(), m, 1)
    const end = key === 'month' ? now : new Date(now.getFullYear(), m + 1, 1)
    return { start, end, label: start.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' }) }
  }
  const days = key === '7d' ? 7 : 30
  const start = new Date(+now - days * 86400000)
  return { start, end: now, label: `${fmt(start)} – ${fmt(now)}` }
}

const pct = (p: number | null) => (p == null ? '—' : `${p.toLocaleString('id-ID')}%`)

function Tile({ label, value, sub, tone }: { label: string; value: string | number; sub?: string; tone?: 'red' | 'green' }) {
  return (
    <div className="rounded-xl border bg-card p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn('mt-1 text-xl font-semibold tabular-nums', tone === 'red' && 'text-destructive', tone === 'green' && 'text-emerald-600')}>{value}</p>
      {sub && <p className="text-[11px] text-muted-foreground">{sub}</p>}
    </div>
  )
}

export default function ReportsPage() {
  const [tab, setTab] = useState('kondisi')
  return (
    <PageContainer>
      <PageHeader
        title="Laporan"
        description="Laporan untuk tim IT support & pimpinan, siap diekspor ke PDF dan Excel."
      />
      <div className="mb-4">
        <Tabs value={tab} onChange={setTab} items={[{ value: 'kondisi', label: 'Kondisi perangkat' }, { value: 'kapasitas', label: 'Kapasitas jaringan' }]} />
      </div>
      {tab === 'kondisi' ? <ConditionView /> : <CapacityView />}
    </PageContainer>
  )
}

function ConditionView() {
  const { organization } = useAuth()
  const [pk, setPk] = useState<PeriodKey>('30d')
  const [building, setBuilding] = useState('')
  const p = useMemo(() => period(pk), [pk])
  const sinceIso = useMemo(() => p.start.toISOString().slice(0, 10), [p])

  const devices = useDevices()
  const buildings = useBuildings()
  const monitor = useDeviceMonitor()
  const events = useStatusEvents(sinceIso)
  const logs = useMaintenanceForReport()

  const report = useMemo(() => {
    const list = (devices.data ?? []).filter((d) => !building || d.floors?.building_id === building)
    return buildDeviceReport(
      list.map((d) => ({ ...d, building: d.floors?.buildings?.name ?? null, floor: d.floors?.name ?? null })),
      monitor.data ?? [],
      events.data ?? [],
      logs.data ?? [],
      p.start,
      p.end,
    )
  }, [devices.data, monitor.data, events.data, logs.data, p, building])

  if (devices.isLoading || monitor.isLoading || events.isLoading || logs.isLoading) return <PageLoader />

  const scope = building ? (buildings.data?.find((b) => b.id === building)?.name ?? 'Gedung') : 'Semua gedung'
  const meta = { orgName: organization?.name, scope, periodLabel: p.label }
  const t = report.totals

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Field label="Periode" className="w-48">
          <Select value={pk} onChange={(e) => setPk(e.target.value as PeriodKey)}>
            <option value="7d">7 hari terakhir</option>
            <option value="30d">30 hari terakhir</option>
            <option value="month">Bulan ini</option>
            <option value="prev">Bulan lalu</option>
          </Select>
        </Field>
        <Field label="Cakupan" className="w-64">
          <Select value={building} onChange={(e) => setBuilding(e.target.value)}>
            <option value="">Semua gedung</option>
            {(buildings.data ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </Select>
        </Field>
        <p className="pb-2 text-xs text-muted-foreground">Periode: {p.label}</p>
        <div className="ml-auto flex gap-2">
          <Button variant="outline" onClick={() => exportDeviceReportXlsx(report, meta).catch((e) => toast.error(errorMessage(e)))}><FileSpreadsheet /> Excel</Button>
          <Button onClick={() => exportDeviceReportPdf(report, meta).catch((e) => toast.error(errorMessage(e)))}><FileText /> PDF</Button>
        </div>
      </div>

      {t.monitored === 0 && (
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <p>Belum ada perangkat yang dipantau, jadi uptime dan status online belum tersedia. Pasang agen pemantau di <Link to="/settings" className="underline">Pengaturan</Link> dan centang <i>pantau</i> pada perangkat.</p>
        </div>
      )}

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
        <Tile label="Total perangkat" value={t.devices} />
        <Tile label="Aktif" value={t.byStatus.active ?? 0} />
        <Tile label="Rusak" value={t.byStatus.broken ?? 0} tone={t.byStatus.broken ? 'red' : undefined} />
        <Tile label="Maintenance" value={t.byStatus.maintenance ?? 0} />
        <Tile label="Dipantau" value={t.monitored} sub={t.monitored ? `${t.onlineNow} online · ${t.offlineNow} offline` : 'belum ada'} />
        <Tile label="Uptime rata-rata" value={pct(t.avgUptime)} tone={t.avgUptime != null && t.avgUptime >= 99 ? 'green' : t.avgUptime != null ? 'red' : undefined} />
        <Tile label="Total waktu mati" value={t.monitored ? formatDuration(t.downMinutes) : '—'} sub={t.monitored ? `${t.drops}× putus` : undefined} />
        <Tile label="Perawatan" value={report.maintenance.count} sub={report.maintenance.cost ? `Rp ${report.maintenance.cost.toLocaleString('id-ID')}` : undefined} />
      </div>

      <h2 className="mb-2 font-semibold">Per gedung</h2>
      <div className={cn(tableCls.wrap, 'mb-6')}>
        <table className={tableCls.table}>
          <thead><tr>{['Gedung', 'Total', 'Aktif', 'Rusak', 'Maint.', 'Nonaktif', 'Dipantau', 'Offline kini', 'Uptime'].map((h) => <th key={h} className={tableCls.th}>{h}</th>)}</tr></thead>
          <tbody>
            {report.buildings.map((b) => (
              <tr key={b.building}>
                <td className={cn(tableCls.td, 'font-medium')}>{b.building}</td>
                <td className={tableCls.td}>{b.total}</td>
                <td className={tableCls.td}>{b.active}</td>
                <td className={cn(tableCls.td, b.broken && 'text-destructive')}>{b.broken}</td>
                <td className={tableCls.td}>{b.maintenance}</td>
                <td className={tableCls.td}>{b.inactive}</td>
                <td className={tableCls.td}>{b.monitored}</td>
                <td className={cn(tableCls.td, b.offlineNow && 'text-destructive')}>{b.monitored ? b.offlineNow : '—'}</td>
                <td className={tableCls.td}>{pct(b.avgUptime)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className="mb-2 font-semibold">Perangkat bermasalah <span className="text-sm font-normal text-muted-foreground">(10 teratas)</span></h2>
      {report.problems.length ? (
        <div className={cn(tableCls.wrap, 'mb-6')}>
          <table className={tableCls.table}>
            <thead><tr>{['Perangkat', 'Lokasi', 'Status', 'Kondisi kini', 'Uptime', 'Putus', 'Waktu mati'].map((h) => <th key={h} className={tableCls.th}>{h}</th>)}</tr></thead>
            <tbody>
              {report.problems.map((d) => (
                <tr key={d.id}>
                  <td className={tableCls.td}><Link to={`/inventory?device=${d.id}`} className="font-medium hover:underline">{d.name}</Link></td>
                  <td className={tableCls.td}>{d.location}</td>
                  <td className={tableCls.td}><Badge tone={d.status === 'broken' ? 'red' : 'gray'}>{STATUS_LABEL[d.status as keyof typeof STATUS_LABEL] ?? d.status}</Badge></td>
                  <td className={tableCls.td}>{d.onlineNow == null ? '—' : d.onlineNow ? <Badge tone="green">Online</Badge> : <Badge tone="red">Offline</Badge>}</td>
                  <td className={tableCls.td}>{pct(d.pct)}</td>
                  <td className={tableCls.td}>{d.monitored ? d.drops : '—'}</td>
                  <td className={tableCls.td}>{d.monitored ? formatDuration(d.downMinutes) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mb-6 rounded-lg border bg-card px-3 py-4 text-sm text-muted-foreground">Tidak ada perangkat bermasalah pada periode ini.</p>
      )}

      <h2 className="mb-2 font-semibold">Pengingat garansi, EoL & jadwal perawatan</h2>
      {report.reminders.length ? (
        <ul className="mb-6 divide-y rounded-xl border bg-card text-sm">
          {report.reminders.map((r) => (
            <li key={`${r.deviceId}-${r.kind}`} className="flex flex-wrap items-center gap-2 px-3 py-2">
              <Link to={`/inventory?device=${r.deviceId}`} className="font-medium hover:underline">{r.deviceName}</Link>
              <Badge tone={r.overdue ? 'red' : 'yellow'}>{r.kind === 'garansi' ? 'Garansi' : r.kind === 'eol' ? 'EoL' : 'Jadwal'}</Badge>
              <span className="text-muted-foreground">{r.text}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mb-6 rounded-lg border bg-card px-3 py-4 text-sm text-muted-foreground">Tidak ada pengingat. Isi tanggal garansi & jadwal perawatan di detail perangkat agar muncul di sini.</p>
      )}

      <p className="text-xs text-muted-foreground">
        Uptime dihitung dari riwayat status agen pemantau dalam periode. {report.dataIssues > 0 && `${report.dataIssues} perangkat datanya perlu dirapikan (lihat Dashboard). `}
        PDF berisi ringkasan + lampiran daftar seluruh perangkat; Excel berisi lembar Ringkasan, Per gedung, Perangkat, dan Pengingat.
      </p>
    </>
  )
}
