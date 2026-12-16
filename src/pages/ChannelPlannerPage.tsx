import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { AlertTriangle, CheckCircle2, FileText, Map, Radio as RadioIcon } from 'lucide-react'
import { PageContainer } from '@/components/layout/AppLayout'
import { EmptyState, PageHeader, PageLoader, tableCls } from '@/components/ui/misc'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, Input, Select } from '@/components/ui/input'
import { BarCard } from '@/components/charts/BarCard'
import { useBuildings, useChangeLogs, useDevices, useFloors, type DeviceWithRelations } from '@/features/api'
import { CHANNELS, NON_OVERLAP_24, channelColor, conflictedRadioIds, findConflicts, type Band, type RadioForConflict } from '@/lib/channel-utils'
import { STATUS_LABEL, STATUS_TONE } from '@/lib/constants'
import { exportChannelPdf } from '@/lib/exporters'
import { useEditor } from '@/stores/editor'
import { cn } from '@/lib/utils'
import { AutoPlanCard } from '@/features/channels/AutoPlanCard'

const BANDS: Band[] = ['2.4GHz', '5GHz', '6GHz']

export default function ChannelPlannerPage() {
  const navigate = useNavigate()
  const devicesQ = useDevices()
  const floorsQ = useFloors()
  const buildingsQ = useBuildings()
  const logsQ = useChangeLogs('ap_radios', 30)
  const { conflictThresholdM, setConflictThreshold, setColorMode } = useEditor()
  const [building, setBuilding] = useState('')
  const [floor, setFloor] = useState('')
  const [band, setBand] = useState<Band>('2.4GHz')

  const aps = useMemo(
    () =>
      (devicesQ.data ?? []).filter(
        (d) => d.type === 'access_point' && (!building || d.floors?.building_id === building) && (!floor || d.floor_id === floor),
      ),
    [devicesQ.data, building, floor],
  )

  const scaleByFloor = useMemo(
    () => Object.fromEntries((floorsQ.data ?? []).map((f) => [f.id, Number(f.scale_px_per_m)])),
    [floorsQ.data],
  )

  const conflicts = useMemo(() => {
    const radios: RadioForConflict[] = aps.flatMap((d) =>
      d.ap_radios.map((r) => ({
        id: r.id, deviceId: d.id, deviceName: d.name, floorId: d.floor_id,
        position: d.pos_x != null && d.pos_y != null ? { x: Number(d.pos_x), y: Number(d.pos_y) } : null,
        band: r.band as Band, channel: r.channel, width: r.channel_width,
      })),
    )
    return findConflicts(radios, conflictThresholdM, scaleByFloor)
  }, [aps, conflictThresholdM, scaleByFloor])
  const badRadios = conflictedRadioIds(conflicts)

  const usage = useMemo(() => {
    const counts: Record<number, number> = {}
    aps.forEach((d) => d.ap_radios.filter((r) => r.band === band).forEach((r) => (counts[r.channel] = (counts[r.channel] ?? 0) + 1)))
    const list = band === '2.4GHz' ? CHANNELS['2.4GHz'] : Object.keys(counts).map(Number).sort((a, b) => a - b)
    return list.map((c) => ({ label: String(c), value: counts[c] ?? 0 }))
  }, [aps, band])

  const nonStandard24 = aps.flatMap((d) => d.ap_radios.filter((r) => r.band === '2.4GHz' && !NON_OVERLAP_24.includes(r.channel)).map(() => d.name))
  const apsWithoutRadio = aps.filter((d) => d.ap_radios.length === 0)
  const deviceName = (id: string) => devicesQ.data?.find((d) => d.id === id)?.name ?? '(terhapus)'

  if (devicesQ.isLoading) return <PageLoader />

  const title = floor
    ? `${floorsQ.data?.find((f) => f.id === floor)?.buildings?.name} · ${floorsQ.data?.find((f) => f.id === floor)?.name}`
    : building
      ? buildingsQ.data?.find((b) => b.id === building)?.name ?? 'Gedung'
      : 'Semua gedung'

  const cell = (d: DeviceWithRelations, b: Band) => {
    const rs = d.ap_radios.filter((r) => r.band === b)
    if (!rs.length) return <span className="text-muted-foreground">—</span>
    return (
      <div className="flex flex-wrap gap-1">
        {rs.map((r) => (
          <span
            key={r.id}
            title={`${r.channel_width} MHz${r.tx_power_dbm != null ? ` · ${r.tx_power_dbm} dBm` : ''}`}
            className={cn('inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium text-white', badRadios.has(r.id) && 'ring-2 ring-red-500 ring-offset-1 ring-offset-card')}
            style={{ background: channelColor(b, r.channel) }}
          >
            {r.channel}<span className="opacity-75">/{r.channel_width}</span>
          </span>
        ))}
      </div>
    )
  }

  return (
    <PageContainer>
      <PageHeader
        title="Channel Planner"
        description="Pantau channel Wi-Fi tiap access point dan deteksi interferensi."
        actions={
          <Button variant="outline" onClick={() => exportChannelPdf({ title, devices: aps, conflicts, thresholdM: conflictThresholdM })} disabled={!aps.length}>
            <FileText /> Laporan PDF
          </Button>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Field label="Gedung">
          <Select value={building} onChange={(e) => { setBuilding(e.target.value); setFloor('') }}>
            <option value="">Semua gedung</option>
            {buildingsQ.data?.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </Select>
        </Field>
        <Field label="Lantai">
          <Select value={floor} onChange={(e) => setFloor(e.target.value)}>
            <option value="">Semua lantai</option>
            {floorsQ.data?.filter((f) => !building || f.building_id === building).map((f) => <option key={f.id} value={f.id}>{f.buildings?.name} · {f.name}</option>)}
          </Select>
        </Field>
        <Field label="Ambang jarak bentrok (m)">
          <Input type="number" min={1} max={100} value={conflictThresholdM} onChange={(e) => setConflictThreshold(Math.max(1, Number(e.target.value) || 15))} />
        </Field>
        <Field label="Band">
          <Select value={band} onChange={(e) => setBand(e.target.value as Band)}>
            {BANDS.map((b) => <option key={b}>{b}</option>)}
          </Select>
        </Field>
      </div>

      {!aps.length ? (
        <EmptyState icon={<RadioIcon className="size-8" />} title="Belum ada access point" description="Tambahkan AP di inventaris atau editor denah." />
      ) : (
        <>
          {floor && floorsQ.data?.find((f) => f.id === floor) ? (
            <AutoPlanCard floor={floorsQ.data.find((f) => f.id === floor)!} band={band} />
          ) : (
            <p className="mb-4 rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
              Pilih <b>lantai</b> untuk analisis bentrok berbasis kuat sinyal (memperhitungkan dinding & hasil scan) dan rencana channel otomatis.
            </p>
          )}
          <div className="mb-6 grid gap-4 md:grid-cols-3">
            <Card className={cn('p-5', conflicts.length ? 'border-red-300 dark:border-red-900' : '')}>
              <div className="flex items-center gap-3">
                {conflicts.length ? <AlertTriangle className="size-8 text-destructive" /> : <CheckCircle2 className="size-8 text-emerald-600" />}
                <div>
                  <p className="text-2xl font-semibold tabular-nums">{conflicts.length}</p>
                  <p className="text-sm text-muted-foreground">bentrok channel berdasar jarak (&lt; {conflictThresholdM} m)</p>
                </div>
              </div>
            </Card>
            <Card className="p-5">
              <p className="text-2xl font-semibold tabular-nums">{nonStandard24.length}</p>
              <p className="text-sm text-muted-foreground">radio 2.4 GHz di luar channel 1/6/11</p>
            </Card>
            <Card className="p-5">
              <p className="text-2xl font-semibold tabular-nums">{apsWithoutRadio.length}</p>
              <p className="text-sm text-muted-foreground">AP belum punya data channel</p>
            </Card>
          </div>

          <div className="mb-6 grid gap-4 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <Card>
                <CardHeader><CardTitle>Daftar bentrok</CardTitle></CardHeader>
                <CardContent>
                  {!conflicts.length ? (
                    <p className="text-sm text-muted-foreground">Tidak ada bentrok pada ambang {conflictThresholdM} m. 👍</p>
                  ) : (
                    <div className={tableCls.wrap}>
                      <table className={tableCls.tableActions}>
                        <thead>
                          <tr>
                            <th className={tableCls.th}>AP A</th>
                            <th className={tableCls.th}>AP B</th>
                            <th className={tableCls.th}>Band</th>
                            <th className={tableCls.th}>Channel</th>
                            <th className={tableCls.th}>Jarak</th>
                            <th className={tableCls.th}>Jenis</th>
                            <th className={tableCls.th} />
                          </tr>
                        </thead>
                        <tbody>
                          {conflicts.map((c) => (
                            <tr key={`${c.a.id}-${c.b.id}`}>
                              <td className={tableCls.td}>{c.a.deviceName}</td>
                              <td className={tableCls.td}>{c.b.deviceName}</td>
                              <td className={tableCls.td}>{c.a.band}</td>
                              <td className={`${tableCls.td} tabular-nums`}>{c.a.channel}/{c.a.width} ↔ {c.b.channel}/{c.b.width}</td>
                              <td className={`${tableCls.td} tabular-nums`}>{c.distanceM} m</td>
                              <td className={tableCls.td}><Badge tone={c.sameChannel ? 'red' : 'yellow'}>{c.sameChannel ? 'Channel sama' : 'Tumpang tindih'}</Badge></td>
                              <td className={tableCls.td}>
                                <Button size="sm" variant="ghost" onClick={() => { setColorMode(c.a.band); navigate(`/floors/${c.a.floorId}?highlight=${c.a.deviceId}`) }}>
                                  <Map /> Denah
                                </Button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
            <BarCard title={`Pemakaian channel ${band}`} description="Jumlah radio per channel" data={usage} unit=" radio" />
          </div>

          <div className={`${tableCls.wrap} mb-6`}>
            <table className={tableCls.tableActions}>
              <thead>
                <tr>
                  <th className={tableCls.th}>Access point</th>
                  <th className={tableCls.th}>Lokasi</th>
                  <th className={tableCls.th}>Status</th>
                  {BANDS.map((b) => <th key={b} className={tableCls.th}>{b}</th>)}
                  <th className={tableCls.th}>SSID</th>
                  <th className={tableCls.th} />
                </tr>
              </thead>
              <tbody>
                {aps.map((d) => (
                  <tr key={d.id} className="hover:bg-muted/40">
                    <td className={`${tableCls.td} font-medium`}>{d.name}</td>
                    <td className={tableCls.td}>{[d.floors?.buildings?.name, d.floors?.name, d.rooms?.name].filter(Boolean).join(' · ') || '—'}</td>
                    <td className={tableCls.td}><Badge tone={STATUS_TONE[d.status]}>{STATUS_LABEL[d.status]}</Badge></td>
                    {BANDS.map((b) => <td key={b} className={tableCls.td}>{cell(d, b)}</td>)}
                    <td className={`${tableCls.td} max-w-56 truncate text-xs`}>{[...new Set(d.ap_radios.flatMap((r) => r.ssid_list))].join(', ')}</td>
                    <td className={tableCls.td}>
                      {d.floor_id && (
                        <Button size="icon" variant="ghost" title="Lihat di denah" onClick={() => navigate(`/floors/${d.floor_id}?highlight=${d.id}`)}><Map /></Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <Card>
            <CardHeader><CardTitle>Riwayat perubahan channel</CardTitle></CardHeader>
            <CardContent>
              {!logsQ.data?.length ? (
                <p className="text-sm text-muted-foreground">Belum ada riwayat.</p>
              ) : (
                <ul className="divide-y text-sm">
                  {logsQ.data.map((l) => {
                    const o = l.old_data as { channel?: number; band?: string; device_id?: string; channel_width?: number } | null
                    const n = l.new_data as { channel?: number; band?: string; device_id?: string; channel_width?: number } | null
                    const dev = deviceName((n ?? o)?.device_id ?? '')
                    const desc =
                      l.action === 'INSERT' ? `radio ${n?.band} ditambahkan di channel ${n?.channel}`
                      : l.action === 'DELETE' ? `radio ${o?.band} channel ${o?.channel} dihapus`
                      : o?.channel !== n?.channel ? `${n?.band}: channel ${o?.channel} → ${n?.channel}`
                      : o?.channel_width !== n?.channel_width ? `${n?.band}: lebar ${o?.channel_width} → ${n?.channel_width} MHz`
                      : `${n?.band}: pengaturan diperbarui`
                    return (
                      <li key={l.id} className="flex justify-between gap-4 py-2">
                        <span><b>{dev}</b> — {desc}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">{new Date(l.created_at).toLocaleString('id-ID')}</span>
                      </li>
                    )
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </PageContainer>
  )
}
