/**
 * Validasi site survey: bandingkan sinyal terukur di lapangan dengan prediksi model coverage.
 * Selisih = terukur − prediksi (negatif = kenyataan lebih lemah dari prediksi).
 */
import { ENVIRONMENTS, linkBudget, rssiAt, type ApModelSpec, type Environment } from './coverage'
import type { Band } from './channel-utils'
import { wallLoss, type WallSegment } from './walls'

export type Source = { x: number; y: number; eirp: number; f: number; N: number }

type ApLike = {
  pos_x: number | null
  pos_y: number | null
  status: string
  ap_model_id: string | null
  ap_radios: { band: string; channel: number; tx_power_dbm: number | null; antenna_gain_dbi: number | null }[]
}

/** Sumber sinyal AP di satu lantai untuk band & lingkungan tertentu. */
export function buildSources(aps: ApLike[], models: Map<string, ApModelSpec>, band: Band, env: Environment): Source[] {
  return aps.flatMap((d) => {
    if (d.pos_x == null || d.pos_y == null || d.status === 'inactive' || d.status === 'broken') return []
    const r = d.ap_radios.find((x) => x.band === band)
    if (!r) return []
    const b = linkBudget({ band, channel: r.channel, tx_power_dbm: r.tx_power_dbm, antenna_gain_dbi: r.antenna_gain_dbi }, models.get(d.ap_model_id ?? ''), band)
    return [{ x: Number(d.pos_x), y: Number(d.pos_y), eirp: b.eirpDbm, f: b.frequencyMHz, N: ENVIRONMENTS[env].N[band] }]
  })
}

/** Prediksi sinyal terkuat di titik (sama seperti heatmap). null bila tidak ada AP. */
export function predictAt(x: number, y: number, sources: Source[], segments: WallSegment[], scalePx: number, band: Band): number | null {
  let best: number | null = null
  for (const s of sources) {
    let r = rssiAt(s.eirp, s.f, Math.hypot(x - s.x, y - s.y) / scalePx, s.N)
    if (best != null && r <= best) continue
    if (segments.length) r -= wallLoss(s.x, s.y, x, y, segments, band)
    if (best == null || r > best) best = r
  }
  return best
}

export type SurveyPoint = { id: string; x: number; y: number; measured: number; label: string | null }
export type SurveyResult = SurveyPoint & { predicted: number | null; error: number | null }

export function compare(points: SurveyPoint[], sources: Source[], segments: WallSegment[], scalePx: number, band: Band): SurveyResult[] {
  return points.map((p) => {
    const predicted = predictAt(p.x, p.y, sources, segments, scalePx, band)
    return { ...p, predicted, error: predicted == null ? null : p.measured - predicted }
  })
}

export type SurveyStats = { n: number; meanError: number; mae: number; rmse: number; worst: SurveyResult[] }

export function stats(results: SurveyResult[]): SurveyStats | null {
  const ok = results.filter((r) => r.error != null)
  if (!ok.length) return null
  const errs = ok.map((r) => r.error!)
  const round = (v: number) => Math.round(v * 10) / 10
  return {
    n: ok.length,
    meanError: round(errs.reduce((a, b) => a + b, 0) / errs.length),
    mae: round(errs.reduce((a, b) => a + Math.abs(b), 0) / errs.length),
    rmse: round(Math.sqrt(errs.reduce((a, b) => a + b * b, 0) / errs.length)),
    worst: [...ok].sort((a, b) => Math.abs(b.error!) - Math.abs(a.error!)).slice(0, 3),
  }
}

/** Lingkungan lantai yang paling cocok dengan hasil survey (MAE terkecil). */
export function rankEnvironments(
  points: SurveyPoint[],
  sourcesFor: (env: Environment) => Source[],
  segmentsFor: (env: Environment) => WallSegment[],
  scalePx: number,
  band: Band,
): { env: Environment; mae: number; meanError: number }[] {
  return (Object.keys(ENVIRONMENTS) as Environment[])
    .map((env) => {
      const s = stats(compare(points, sourcesFor(env), segmentsFor(env), scalePx, band))
      return s ? { env, mae: s.mae, meanError: s.meanError } : null
    })
    .filter((x): x is { env: Environment; mae: number; meanError: number } => x != null)
    .sort((a, b) => a.mae - b.mae)
}

/** Saran singkat dari rata-rata selisih */
export function advice(s: SurveyStats): string {
  if (s.mae <= 4) return 'Prediksi sudah cocok dengan kondisi lapangan (rata-rata selisih ≤ 4 dB).'
  if (s.meanError <= -5) return 'Sinyal nyata lebih lemah dari prediksi: pilih lingkungan lebih padat, gambar dinding yang belum ada, atau cek daya TX/antena AP.'
  if (s.meanError >= 5) return 'Sinyal nyata lebih kuat dari prediksi: pilih lingkungan lebih terbuka atau periksa material dinding yang terlalu berat.'
  return 'Selisih bervariasi antar titik: periksa titik dengan selisih terbesar (dinding/penghalang lokal, posisi AP di denah).'
}
