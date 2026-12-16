import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { ArrowRight, Wand2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Select } from '@/components/ui/input'
import { tableCls } from '@/components/ui/misc'
import { useAuth } from '@/features/auth/AuthProvider'
import {
  useDevices, useSaveRadio, useScanResults, useSsids, useWalls, useWifiScans, type DeviceWithRelations, type FloorWithBuilding,
} from '@/features/api'
import { useModelMap } from '@/features/coverage/useCoverage'
import { LevelBadge, describeLoad } from '@/features/analyzer/LevelBadge'
import { autoPlan, signalConflicts, type PlanRadio } from '@/lib/channelPlan'
import { ENVIRONMENTS, linkBudget, type Environment } from '@/lib/coverage'
import type { Band } from '@/lib/channel-utils'
import { toPoints } from '@/lib/geometry'
import { isMaterial, wallSegments } from '@/lib/walls'
import { REGION_LABEL, matchOwn, type Region } from '@/lib/wifiAnalysis'
import type { ScanNet } from '@/lib/wifiScan'
import { errorMessage } from '@/lib/utils'

/**
 * Analisis sinyal antar-AP & rencana channel otomatis untuk satu lantai.
 * Memakai posisi AP di denah, link budget radio, dinding, dan (opsional) hasil scan lantai tsb.
 */
export function AutoPlanCard({ floor, band }: { floor: FloorWithBuilding; band: Band }) {
  const { canWrite } = useAuth()
  const devicesQ = useDevices()
  const wallsQ = useWalls(floor.id)
  const modelMap = useModelMap()
  const scansQ = useWifiScans()
  const ssidsQ = useSsids()
  const saveRadio = useSaveRadio()
  const [region, setRegion] = useState<Region>('ID')
  const [useScans, setUseScans] = useState(true)
  const [applying, setApplying] = useState(false)

  const floorScans = (scansQ.data ?? []).filter((s) => s.floor_id === floor.id)
  const resultsQ = useScanResults(useScans ? floorScans.map((s) => s.id) : [])
  const scalePx = Number(floor.scale_px_per_m)
  const env: Environment = floor.environment in ENVIRONMENTS ? (floor.environment as Environment) : 'office'

  const aps = useMemo(() => (devicesQ.data ?? []).filter((d) => d.type === 'access_point'), [devicesQ.data])
  const placed = aps.filter((d) => d.floor_id === floor.id && d.pos_x != null && d.pos_y != null && d.status !== 'inactive' && d.status !== 'broken')

  const radios: PlanRadio[] = useMemo(
    () =>
      placed.flatMap((d: DeviceWithRelations) =>
        d.ap_radios
          .filter((r) => r.band === band)
          .map((r) => {
            const b = linkBudget({ band, channel: r.channel, tx_power_dbm: r.tx_power_dbm, antenna_gain_dbi: r.antenna_gain_dbi }, modelMap.get(d.ap_model_id ?? ''), band)
            return { radioId: r.id, deviceId: d.id, name: d.name, x: Number(d.pos_x), y: Number(d.pos_y), band, channel: r.channel, width: r.channel_width, eirp: b.eirpDbm, freq: b.frequencyMHz, N: ENVIRONMENTS[env].N[band] }
          }),
      ),
    [placed, band, modelMap, env],
  )
  const segments = useMemo(
    () => wallSegments((wallsQ.data ?? []).map((w) => ({ points: toPoints(w.points), material: isMaterial(w.material) ? w.material : 'brick' }))),
    [wallsQ.data],
  )

  // Jaringan luar dari scan lantai ini: sinyal terkuat per BSSID, tanpa jaringan milik kita
  const external: ScanNet[] = useMemo(() => {
    const m = new Map<string, ScanNet>()
    ;(resultsQ.data ?? []).filter((r) => r.band === band).forEach((r) => {
      const n: ScanNet = { ssid: r.ssid, bssid: r.bssid, band: r.band, channel: r.channel, width: r.width, freqStart: r.freq_start, freqEnd: r.freq_end, rssi: r.rssi, security: r.security, standard: r.standard }
      const p = m.get(n.bssid)
      if (!p || n.rssi > p.rssi) m.set(n.bssid, n)
    })
    const nets = [...m.values()]
    const own = matchOwn(nets, aps.map((a) => ({ id: a.id, name: a.name, mac: a.mac_address, radios: [] })), (ssidsQ.data ?? []).map((s) => s.name))
    return nets.filter((n) => !own.has(n.bssid))
  }, [resultsQ.data, band, aps, ssidsQ.data])

  const conflicts = useMemo(() => signalConflicts(radios, segments, scalePx), [radios, segments, scalePx])
  const plan = useMemo(() => autoPlan(radios, segments, scalePx, region, useScans ? external : []), [radios, segments, scalePx, region, external, useScans])
  const changes = plan.filter((p) => p.change)

  async function apply(items: typeof plan) {
    setApplying(true)
    try {
      for (const p of items) {
        await saveRadio.mutateAsync({ id: p.radio.radioId, channel: p.suggested, channel_width: band === '2.4GHz' ? 20 : p.radio.width })
      }
      toast.success(`${items.length} radio diperbarui`)
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setApplying(false)
    }
  }

  return (
    <Card className="mb-6">
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle className="flex items-center gap-2"><Wand2 className="size-4" /> Analisis sinyal & rencana channel — {floor.name}, {band}</CardTitle>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Select value={region} onChange={(e) => setRegion(e.target.value as Region)} className="h-8 w-auto text-xs" aria-label="Regulasi">
            {(Object.keys(REGION_LABEL) as Region[]).map((r) => <option key={r} value={r}>{REGION_LABEL[r]}</option>)}
          </Select>
          <label className="flex items-center gap-1.5 text-xs">
            <input type="checkbox" checked={useScans} onChange={(e) => setUseScans(e.target.checked)} disabled={!floorScans.length} />
            Ikutkan scan lapangan {floorScans.length ? `(${external.length} jaringan luar)` : '(belum ada)'}
          </label>
        </div>
      </CardHeader>
      <CardContent>
        {!radios.length ? (
          <p className="text-sm text-muted-foreground">Tidak ada AP aktif dengan radio {band} yang sudah ditempatkan di denah lantai ini.</p>
        ) : (
          <div className="space-y-5">
            <div>
              <h4 className="mb-2 text-sm font-medium">
                Bentrok berbasis sinyal: {conflicts.length === 0 ? <Badge tone="green">tidak ada</Badge> : <Badge tone="red">{conflicts.length} pasang</Badge>}
              </h4>
              {conflicts.length > 0 && (
                <ul className="grid gap-1 text-sm sm:grid-cols-2">
                  {conflicts.slice(0, 10).map((c) => (
                    <li key={`${c.a.radioId}-${c.b.radioId}`} className="flex flex-wrap items-center gap-2 rounded-md border px-2 py-1">
                      <b>{c.a.name}</b> ↔ <b>{c.b.name}</b>
                      <span className="text-muted-foreground">ch {c.a.channel}/{c.b.channel} · {c.distanceM} m</span>
                      <Badge tone={c.strong ? 'red' : 'yellow'} className="ml-auto">{c.rssi} dBm {c.strong ? 'kuat' : 'terdengar'}</Badge>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-1 text-xs text-muted-foreground">
                Dua AP dianggap bentrok bila frekuensinya bertumpuk dan sinyal satu AP di lokasi AP lain ≥ −82 dBm (keduanya harus bergantian memancar).
                {segments.length ? ` Memperhitungkan ${segments.length} segmen dinding.` : ' Gambar dinding di denah agar lebih akurat.'}
              </p>
            </div>

            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-medium">Rencana channel otomatis</h4>
                {canWrite && changes.length > 0 && (
                  <Button size="sm" disabled={applying} onClick={() => apply(changes)}>Terapkan {changes.length} perubahan</Button>
                )}
              </div>
              <div className={tableCls.wrap}>
                <table className={tableCls.tableActions}>
                  <thead>
                    <tr>
                      <th className={tableCls.th}>AP</th>
                      <th className={tableCls.th}>AP tetangga terdengar</th>
                      <th className={tableCls.th}>Sekarang</th>
                      <th className={tableCls.th}>Saran</th>
                      <th className={tableCls.th}>Keterangan</th>
                      <th className={tableCls.th} />
                    </tr>
                  </thead>
                  <tbody>
                    {plan.map((p) => (
                      <tr key={p.radio.radioId}>
                        <td className={`${tableCls.td} font-medium`}>{p.radio.name}</td>
                        <td className={`${tableCls.td} tabular-nums`}>{p.neighbors}</td>
                        <td className={tableCls.td}><LevelBadge load={p.before} showChannel /></td>
                        <td className={tableCls.td}>
                          {p.change ? <span className="flex items-center gap-1"><ArrowRight className="size-3.5 text-muted-foreground" /><LevelBadge load={p.after} showChannel /></span> : <span className="text-xs text-muted-foreground">tetap</span>}
                        </td>
                        <td className={`${tableCls.td} whitespace-normal text-xs text-muted-foreground`}>{describeLoad(p.change ? p.after : p.before)}</td>
                        <td className={tableCls.td}>
                          {canWrite && p.change && <Button size="sm" variant="outline" disabled={applying} onClick={() => apply([p])}>Terapkan</Button>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                Saran dihitung dari posisi AP, daya pancar, lingkungan lantai ({ENVIRONMENTS[env].label.toLowerCase()}), dinding, dan jaringan luar hasil scan.
                Channel sekarang dipertahankan bila selisih bebannya kecil. Setelah menerapkan, ubah juga di controller/AP.
              </p>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
