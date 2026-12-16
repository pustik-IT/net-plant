import { useMemo } from 'react'
import { useScanResults, useSsids, useWifiScans, type DeviceWithRelations, type Floor, type Wall } from '@/features/api'
import type { ApModel } from '@/features/api'
import type { Band } from '@/lib/channel-utils'
import type { Environment } from '@/lib/coverage'
import { toPoints } from '@/lib/geometry'
import { isMaterial, wallSegments } from '@/lib/walls'
import { matchOwn } from '@/lib/wifiAnalysis'
import { buildSources, compare, rankEnvironments, stats, type SurveyPoint } from '@/lib/survey'

/** BSSID untuk titik survey yang diisi manual (bukan dari scan) */
export const MANUAL_BSSID = 'manual'

/**
 * Titik survey di satu lantai = sesi scan yang punya posisi di denah.
 * Nilai terukur = sinyal terkuat jaringan MILIK KITA di band yang dipilih.
 */
export function useSurvey(floor: Floor | undefined, devices: DeviceWithRelations[], walls: Wall[], modelMap: Map<string, ApModel>, band: Band, env: Environment) {
  const scansQ = useWifiScans()
  const ssidsQ = useSsids()
  const scans = useMemo(
    () => (scansQ.data ?? []).filter((s) => floor && s.floor_id === floor.id && s.pos_x != null && s.pos_y != null),
    [scansQ.data, floor],
  )
  const resultsQ = useScanResults(scans.map((s) => s.id))

  return useMemo(() => {
    if (!floor) return null
    const aps = devices.filter((d) => d.type === 'access_point')
    const ownAps = aps.map((a) => ({ id: a.id, name: a.name, mac: a.mac_address, radios: [] }))
    const ssidNames = (ssidsQ.data ?? []).map((s) => s.name)
    const scalePx = Number(floor.scale_px_per_m)
    const segments = wallSegments(walls.map((w) => ({ points: toPoints(w.points), material: isMaterial(w.material) ? w.material : 'brick' })))

    const points: (SurveyPoint & { scanId: string; networks: number })[] = []
    const withoutOwn: string[] = []
    for (const s of scans) {
      const rows = (resultsQ.data ?? []).filter((r) => r.scan_id === s.id && r.band === band)
      const nets = rows.map((r) => ({ ssid: r.ssid, bssid: r.bssid, band: r.band, channel: r.channel, width: r.width, freqStart: r.freq_start, freqEnd: r.freq_end, rssi: r.rssi, security: r.security, standard: r.standard }))
      const own = matchOwn(nets, ownAps, ssidNames)
      const mine = nets.filter((n) => own.has(n.bssid) || n.bssid === MANUAL_BSSID)
      if (!mine.length) {
        if (rows.length) withoutOwn.push(s.id)
        continue
      }
      points.push({ id: s.id, scanId: s.id, x: Number(s.pos_x), y: Number(s.pos_y), measured: Math.max(...mine.map((n) => n.rssi)), label: s.location, networks: rows.length })
    }

    const sources = buildSources(aps, modelMap, band, env)
    const results = compare(points, sources, segments, scalePx, band).map((r, i) => ({ ...r, scanId: points[i].scanId }))
    const summary = stats(results)
    // dinding ikut dihitung di semua lingkungan, sama seperti heatmap di denah
    const ranking = points.length >= 3
      ? rankEnvironments(points, (e) => buildSources(aps, modelMap, band, e), () => segments, scalePx, band)
      : []
    return { results, summary, ranking, withoutOwn, scanCount: scans.length, loading: scansQ.isLoading || resultsQ.isLoading }
  }, [floor, devices, walls, modelMap, band, env, scans, resultsQ.data, resultsQ.isLoading, scansQ.isLoading, ssidsQ.data])
}

export type SurveyData = NonNullable<ReturnType<typeof useSurvey>>
