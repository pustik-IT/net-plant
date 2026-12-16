import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { ArrowRight, CheckCircle2, CircleAlert, Radar, Trash2, Upload, Wifi, XCircle } from 'lucide-react'
import { PageContainer } from '@/components/layout/AppLayout'
import { EmptyState, PageHeader, PageLoader, Tabs, tableCls } from '@/components/ui/misc'
import { Button } from '@/components/ui/button'
import { Badge, type BadgeTone } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/dialog'
import { Field, Select } from '@/components/ui/input'
import { useAuth } from '@/features/auth/AuthProvider'
import { useDeleteScan, useDevices, useFloors, useSaveRadio, useScanResults, useSsids, useWifiScans, type WifiScanResult } from '@/features/api'
import { SpectrumChart, type ChartNet } from '@/features/analyzer/SpectrumChart'
import { ImportScanDialog } from '@/features/analyzer/ImportScanDialog'
import { SsidDialog } from '@/features/analyzer/SsidDialog'
import { WIDTHS, type Band } from '@/lib/channel-utils'
import {
  LEVEL_LABEL, REGION_LABEL, matchOwn, rankCandidates, rateChannels, recommendForAps, type ChannelLoad, type Level, type OwnAp, type Region,
} from '@/lib/wifiAnalysis'
import { FORMAT_LABEL, type ScanFormat, type ScanNet } from '@/lib/wifiScan'
import { cn, errorMessage } from '@/lib/utils'

const BANDS: Band[] = ['2.4GHz', '5GHz', '6GHz']
const DEFAULT_WIDTH: Record<Band, number> = { '2.4GHz': 20, '5GHz': 40, '6GHz': 80 }
const LEVEL_TONE: Record<Level, BadgeTone> = { aman: 'green', sedang: 'yellow', padat: 'red' }
const LEVEL_ICON: Record<Level, typeof CheckCircle2> = { aman: CheckCircle2, sedang: CircleAlert, padat: XCircle }
const LEVEL_RANK: Record<Level, number> = { aman: 0, sedang: 1, padat: 2 }

function LevelBadge({ load, showChannel }: { load: ChannelLoad; showChannel?: boolean }) {
  const Icon = LEVEL_ICON[load.level]
  return (
    <Badge tone={LEVEL_TONE[load.level]}>
      <Icon className="size-3" />
      {showChannel && <>Ch {load.channel} · </>}
      {LEVEL_LABEL[load.level]}
    </Badge>
  )
}

const describe = (l: ChannelLoad) =>
  l.count === 0 ? 'tidak ada jaringan lain' : `${l.count} jaringan, terkuat ${l.strongest} dBm, beban ${l.loadDbm} dBm`

const toNet = (r: WifiScanResult): ScanNet => ({
  ssid: r.ssid, bssid: r.bssid, band: r.band, channel: r.channel, width: r.width,
  freqStart: r.freq_start, freqEnd: r.freq_end, rssi: r.rssi, security: r.security, standard: r.standard,
})

export default function AnalyzerPage() {
  const { canWrite } = useAuth()
  const scansQ = useWifiScans()
  const floorsQ = useFloors()
  const devicesQ = useDevices()
  const ssidsQ = useSsids()
  const saveRadio = useSaveRadio()
  const delScan = useDeleteScan()

  const [floorFilter, setFloorFilter] = useState('')
  const [scanSel, setScanSel] = useState('') // id scan atau 'merge'
  const [band, setBand] = useState<Band>('2.4GHz')
  const [width, setWidth] = useState(DEFAULT_WIDTH['2.4GHz'])
  const [region, setRegion] = useState<Region>('ID')
  const [importing, setImporting] = useState(false)
  const [ssidOpen, setSsidOpen] = useState(false)
  const [confirmDel, setConfirmDel] = useState(false)

  const scans = useMemo(() => (scansQ.data ?? []).filter((s) => !floorFilter || s.floor_id === floorFilter), [scansQ.data, floorFilter])
  useEffect(() => {
    if (scans.length && (!scanSel || (scanSel !== 'merge' && !scans.some((s) => s.id === scanSel)))) setScanSel(scans[0].id)
  }, [scans, scanSel])
  useEffect(() => setWidth(DEFAULT_WIDTH[band]), [band])

  const selectedIds = scanSel === 'merge' ? scans.map((s) => s.id) : scanSel ? [scanSel] : []
  const resultsQ = useScanResults(selectedIds)
  const scan = scans.find((s) => s.id === scanSel)
  const floorName = (id: string | null) => {
    const f = floorsQ.data?.find((x) => x.id === id)
    return f ? `${f.buildings?.name ?? ''} · ${f.name}` : null
  }

  const nets = useMemo(() => {
    const m = new Map<string, ScanNet>()
    ;(resultsQ.data ?? []).map(toNet).forEach((n) => {
      const p = m.get(n.bssid)
      if (!p || n.rssi > p.rssi) m.set(n.bssid, n)
    })
    return [...m.values()].sort((a, b) => b.rssi - a.rssi)
  }, [resultsQ.data])

  // AP organisasi yang relevan: terlihat di scan, atau berada di lantai scan
  const scanFloors = new Set((scanSel === 'merge' ? scans : scan ? [scan] : []).map((s) => s.floor_id).filter(Boolean))
  const allAps: OwnAp[] = useMemo(
    () =>
      (devicesQ.data ?? [])
        .filter((d) => d.type === 'access_point')
        .map((d) => ({ id: d.id, name: d.name, mac: d.mac_address, radios: d.ap_radios.map((r) => ({ id: r.id, band: r.band as Band, channel: r.channel, width: r.channel_width })) })),
    [devicesQ.data],
  )
  const own = useMemo(() => matchOwn(nets, allAps, (ssidsQ.data ?? []).map((s) => s.name)), [nets, allAps, ssidsQ.data])
  const seenDevices = new Set([...own.values()].map((o) => o.deviceId).filter(Boolean))
  const relevantAps = allAps.filter((a) => seenDevices.has(a.id) || scanFloors.has(devicesQ.data?.find((d) => d.id === a.id)?.floor_id ?? ''))
  const deviceName = (id: string | null) => allAps.find((a) => a.id === id)?.name ?? null

  const chartNets: ChartNet[] = nets.map((n) => ({ ...n, own: own.has(n.bssid), deviceName: deviceName(own.get(n.bssid)?.deviceId ?? null) }))
  const bandNets = chartNets.filter((n) => n.band === band)
  const externalBand = nets.filter((n) => n.band === band && !own.has(n.bssid))
  // status channel dihitung terhadap jaringan LUAR (yang tidak bisa kita atur)
  const loads = useMemo(() => rateChannels(band, width, externalBand, region), [band, width, externalBand, region])
  const ranked = rankCandidates(loads.filter((l) => band !== '2.4GHz' || [1, 6, 11].includes(l.channel)))
  const recs = useMemo(
    () => recommendForAps(nets, relevantAps, own, region).filter((r) => r.band === band),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [nets, own, region, band, relevantAps.map((a) => a.id + a.radios.map((r) => r.channel + '/' + r.width).join()).join()],
  )

  async function apply(radioId: string, channel: number, w: number) {
    try {
      await saveRadio.mutateAsync({ id: radioId, channel, channel_width: w })
      toast.success(`Channel diubah ke ${channel}`)
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  if (scansQ.isLoading) return <PageLoader />

  return (
    <PageContainer>
      <PageHeader
        title="WiFi Analyzer"
        description="Analisis hasil scan WiFi di lapangan: channel aman, interferensi, dan rekomendasi channel AP."
        actions={
          <>
            <Button variant="outline" onClick={() => setSsidOpen(true)}><Wifi /> SSID kita</Button>
            {canWrite && <Button onClick={() => setImporting(true)}><Upload /> Impor scan</Button>}
          </>
        }
      />

      {!scansQ.data?.length ? (
        <EmptyState
          icon={<Radar className="size-8" />}
          title="Belum ada hasil scan"
          description="Scan WiFi dengan aplikasi WiFiAnalyzer (Android), netsh (Windows) atau nmcli (Linux), lalu impor hasilnya."
          action={canWrite ? <Button onClick={() => setImporting(true)}><Upload /> Impor scan pertama</Button> : undefined}
        />
      ) : (
        <div className="space-y-4">
          {/* Pilihan scan */}
          <Card>
            <CardContent className="grid grid-cols-1 gap-3 pt-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Lantai">
                <Select value={floorFilter} onChange={(e) => { setFloorFilter(e.target.value); setScanSel('') }}>
                  <option value="">Semua lokasi</option>
                  {floorsQ.data?.map((f) => <option key={f.id} value={f.id}>{f.buildings?.name} · {f.name}</option>)}
                </Select>
              </Field>
              <Field label="Hasil scan">
                <Select value={scanSel} onChange={(e) => setScanSel(e.target.value)}>
                  {scans.length > 1 && <option value="merge">Gabungan {scans.length} scan (sinyal terkuat)</option>}
                  {scans.map((s) => (
                    <option key={s.id} value={s.id}>
                      {new Date(s.scanned_at).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })} · {s.location || floorName(s.floor_id) || 'tanpa lokasi'} ({s.wifi_scan_results[0]?.count ?? 0})
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Lebar channel">
                <Select value={width} onChange={(e) => setWidth(Number(e.target.value))}>
                  {WIDTHS[band].filter((w) => band !== '6GHz' || region !== 'ID' || w <= 160).map((w) => <option key={w} value={w}>{w} MHz</option>)}
                </Select>
              </Field>
              <Field label="Regulasi">
                <Select value={region} onChange={(e) => setRegion(e.target.value as Region)}>
                  {(Object.keys(REGION_LABEL) as Region[]).map((r) => <option key={r} value={r}>{REGION_LABEL[r]}</option>)}
                </Select>
              </Field>
            </CardContent>
          </Card>

          {scan && (
            <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <span>{floorName(scan.floor_id) ?? 'Tidak terkait lantai'}{scan.location && ` · ${scan.location}`}</span>
              <Badge tone="gray">{FORMAT_LABEL[scan.source as ScanFormat] ?? scan.source}</Badge>
              {scan.notes && <span>· {scan.notes}</span>}
              {canWrite && <Button size="sm" variant="ghost" className="ml-auto text-destructive" onClick={() => setConfirmDel(true)}><Trash2 /> Hapus scan</Button>}
            </div>
          )}

          <Tabs<Band>
            value={band}
            onChange={setBand}
            items={BANDS.map((b) => ({ value: b, label: `${b} (${chartNets.filter((n) => n.band === b).length})` }))}
          />

          {resultsQ.isLoading ? <PageLoader /> : (
            <>
              {/* Ringkasan */}
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Card><CardContent className="pt-4"><div className="text-xs text-muted-foreground">Jaringan terlihat</div><div className="text-2xl font-semibold tabular-nums">{bandNets.length}</div></CardContent></Card>
                <Card><CardContent className="pt-4"><div className="text-xs text-muted-foreground">Jaringan kita</div><div className="text-2xl font-semibold tabular-nums">{bandNets.filter((n) => n.own).length}</div></CardContent></Card>
                <Card>
                  <CardContent className="pt-4">
                    <div className="text-xs text-muted-foreground">Channel terbaik di titik ini</div>
                    <div className="mt-1 flex flex-wrap gap-1">{ranked.slice(0, 3).map((l) => <LevelBadge key={l.channel} load={l} showChannel />)}</div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="pt-4">
                    <div className="text-xs text-muted-foreground">Channel paling padat</div>
                    <div className="mt-1 flex flex-wrap gap-1">{[...ranked].reverse().slice(0, 2).filter((l) => l.count > 0).map((l) => <LevelBadge key={l.channel} load={l} showChannel />)}{ranked.every((l) => l.count === 0) && <span className="text-sm">—</span>}</div>
                  </CardContent>
                </Card>
              </div>

              {/* Spektrum */}
              <Card>
                <CardHeader><CardTitle>Spektrum {band}</CardTitle></CardHeader>
                <CardContent>
                  {bandNets.length ? <SpectrumChart band={band} nets={chartNets} region={region} /> : <p className="text-sm text-muted-foreground">Tidak ada jaringan {band} pada scan ini.</p>}
                </CardContent>
              </Card>

              {/* Status tiap channel */}
              <Card>
                <CardHeader><CardTitle>Status channel ({width} MHz) — dihitung dari jaringan luar</CardTitle></CardHeader>
                <CardContent>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-7">
                    {loads.map((l) => {
                      const Icon = LEVEL_ICON[l.level]
                      return (
                        <div
                          key={l.channel}
                          title={describe(l)}
                          className={cn(
                            'rounded-lg border p-2 text-center',
                            l.level === 'aman' && 'border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/30',
                            l.level === 'sedang' && 'border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30',
                            l.level === 'padat' && 'border-red-300 bg-red-50 dark:border-red-800 dark:bg-red-950/30',
                          )}
                        >
                          <div className="text-lg font-semibold tabular-nums">{l.channel}</div>
                          <div className="flex items-center justify-center gap-1 text-xs"><Icon className="size-3" />{LEVEL_LABEL[l.level]}</div>
                          <div className="text-[11px] text-muted-foreground">{l.count} jar.{l.dfs && ' · DFS'}</div>
                        </div>
                      )
                    })}
                  </div>
                  <p className="mt-3 text-xs text-muted-foreground">
                    Aman: tidak ada jaringan atau total sinyal &lt; −82 dBm · Sedang: −82 s.d. −70 dBm (berbagi airtime) · Padat: ≥ −70 dBm.
                    {band === '2.4GHz' && ' Di 2.4 GHz gunakan hanya channel 1, 6, atau 11 agar tidak tumpang tindih.'}
                    {band === '5GHz' && ' DFS = channel yang bisa berpindah otomatis bila ada radar.'}
                    {region === 'ID' && band === '5GHz' && ' Regulasi Indonesia: hanya ch 36–64 dan 149–161.'}
                    {region === 'ID' && band === '6GHz' && ' Regulasi Indonesia: 5925–6425 MHz, indoor saja.'}
                  </p>
                </CardContent>
              </Card>

              {/* Rekomendasi AP */}
              <Card>
                <CardHeader><CardTitle>Rekomendasi channel AP kita</CardTitle></CardHeader>
                <CardContent>
                  {recs.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      Tidak ada AP organisasi dengan radio {band} yang terlihat di scan ini atau berada di lantainya. Isi MAC AP di data perangkat,
                      tambahkan SSID kita, atau kaitkan scan dengan lantai.
                    </p>
                  ) : (
                    <ul className="divide-y">
                      {recs.map((r) => (
                        <li key={r.radioId} className="flex flex-wrap items-center gap-3 py-3">
                          <div className="min-w-40 flex-1">
                            <div className="font-medium">{r.deviceName}</div>
                            <div className="text-xs text-muted-foreground">
                              {r.observedRssi != null ? `Sinyal di titik scan ${r.observedRssi} dBm` : 'Tidak terlihat di scan (berdasar lantai)'}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 text-sm">
                            <span className="text-muted-foreground">Sekarang</span>
                            <LevelBadge load={r.current} showChannel />
                            {r.change && (
                              <>
                                <ArrowRight className="size-4 text-muted-foreground" />
                                <LevelBadge load={r.best} showChannel />
                              </>
                            )}
                          </div>
                          <div className="w-full text-xs text-muted-foreground sm:w-auto sm:flex-1">
                            {!r.change
                              ? 'Channel sekarang sudah termasuk yang terbaik.'
                              : LEVEL_RANK[r.best.level] < LEVEL_RANK[r.current.level]
                                ? `Ch ${r.best.channel}: ${describe(r.best)}.`
                                : `Semua channel ${LEVEL_LABEL[r.best.level].toLowerCase()} di titik ini; ch ${r.best.channel} paling ringan (beban ${r.best.loadDbm} dBm vs ${r.current.loadDbm} dBm sekarang). Pertimbangkan juga menurunkan daya TX.`}
                            {r.observedRssi == null && ' Perkiraan: AP tidak terlihat dari titik scan — scan di dekat AP ini untuk hasil akurat.'}
                            {r.alternatives.length > 0 && ` Alternatif: ${r.alternatives.map((a) => `ch ${a.channel} (${LEVEL_LABEL[a.level].toLowerCase()})`).join(', ')}.`}
                          </div>
                          {canWrite && r.change && (
                            <Button size="sm" disabled={saveRadio.isPending} onClick={() => apply(r.radioId, r.best.channel, r.width)}>
                              Terapkan ch {r.best.channel}
                            </Button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="mt-2 text-xs text-muted-foreground">
                    "Terapkan" hanya memperbarui data channel di NetPlant. Ubah juga pengaturan di controller/AP (Ruijie Cloud, UniFi, Omada, dll.).
                  </p>
                </CardContent>
              </Card>

              {/* Daftar jaringan */}
              <Card>
                <CardHeader><CardTitle>Daftar jaringan {band}</CardTitle></CardHeader>
                <CardContent className="p-0">
                  <div className={tableCls.wrap + ' rounded-none border-0'}>
                    <table className={tableCls.table}>
                      <thead>
                        <tr>
                          <th className={tableCls.th}>SSID</th>
                          <th className={tableCls.th}>Sinyal</th>
                          <th className={tableCls.th}>Ch</th>
                          <th className={tableCls.th}>Lebar</th>
                          <th className={tableCls.th}>BSSID</th>
                          <th className={tableCls.th}>Keamanan</th>
                        </tr>
                      </thead>
                      <tbody>
                        {bandNets.map((n) => (
                          <tr key={n.bssid} className="hover:bg-muted/40">
                            <td className={tableCls.td}>
                              <span className={cn(!n.ssid && 'italic text-muted-foreground')}>{n.ssid || 'tersembunyi'}</span>
                              {n.own && <Badge tone="blue" className="ml-2">{n.deviceName ?? 'kita'}</Badge>}
                            </td>
                            <td className={tableCls.td}>
                              <div className="flex items-center gap-2">
                                <div className="h-1.5 w-16 rounded-full bg-muted">
                                  <div className="h-1.5 rounded-full bg-foreground/60" style={{ width: `${Math.max(4, Math.min(100, ((n.rssi + 100) / 70) * 100))}%` }} />
                                </div>
                                <span className="tabular-nums">{n.rssi} dBm</span>
                              </div>
                            </td>
                            <td className={`${tableCls.td} tabular-nums`}>{n.channel}</td>
                            <td className={`${tableCls.td} tabular-nums`}>{n.width}</td>
                            <td className={`${tableCls.td} font-mono text-xs`}>{n.bssid}</td>
                            <td className={`${tableCls.td} max-w-48 truncate text-xs text-muted-foreground`}>{n.security ?? '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            </>
          )}
        </div>
      )}

      {importing && (
        <ImportScanDialog
          defaultFloorId={floorFilter || undefined}
          onClose={() => setImporting(false)}
          onCreated={(id) => {
            setImporting(false)
            setScanSel(id)
          }}
        />
      )}
      {ssidOpen && <SsidDialog onClose={() => setSsidOpen(false)} suggestions={[...new Set(nets.filter((n) => n.ssid).map((n) => n.ssid))]} />}
      <ConfirmDialog
        open={confirmDel}
        onClose={() => setConfirmDel(false)}
        title="Hapus hasil scan?"
        message="Sesi scan beserta semua jaringan yang tercatat akan dihapus."
        loading={delScan.isPending}
        onConfirm={async () => {
          try {
            await delScan.mutateAsync(scanSel)
            setConfirmDel(false)
            setScanSel('')
          } catch (err) {
            toast.error(errorMessage(err))
          }
        }}
      />
    </PageContainer>
  )
}
