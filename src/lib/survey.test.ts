import { describe, expect, it } from 'vitest'
import { advice, buildSources, compare, predictAt, rankEnvironments, stats, type SurveyPoint } from './survey'
import { rssiAt } from './coverage'
import { wallSegments } from './walls'

const SCALE = 20
const ap = { pos_x: 0, pos_y: 0, status: 'active', ap_model_id: null, ap_radios: [{ band: '2.4GHz', channel: 6, tx_power_dbm: 20, antenna_gain_dbi: 3 }] }

describe('survey', () => {
  it('sumber hanya dari AP aktif yang ditempatkan & punya radio di band', () => {
    expect(buildSources([ap, { ...ap, status: 'broken' }, { ...ap, pos_x: null }], new Map(), '2.4GHz', 'office')).toHaveLength(1)
    expect(buildSources([ap], new Map(), '5GHz', 'office')).toHaveLength(0)
  })
  it('prediksi = model coverage, dikurangi dinding', () => {
    const [s] = buildSources([ap], new Map(), '2.4GHz', 'office')
    expect(predictAt(200, 0, [s], [], SCALE, '2.4GHz')).toBe(rssiAt(23, 2437, 10, 30))
    const wall = wallSegments([{ points: [{ x: 100, y: -50 }, { x: 100, y: 50 }], material: 'brick' }])
    expect(predictAt(200, 0, [s], wall, SCALE, '2.4GHz')).toBe(rssiAt(23, 2437, 10, 30) - 8)
    expect(predictAt(0, 0, [], [], SCALE, '2.4GHz')).toBeNull()
  })
  it('statistik selisih & lingkungan paling cocok', () => {
    // data "lapangan" dibuat dari lingkungan padat → peringkat pertama harus 'dense'
    const dense = buildSources([ap], new Map(), '2.4GHz', 'dense')
    const pts: SurveyPoint[] = [5, 10, 15, 20].map((m, i) => ({ id: String(i), x: m * SCALE, y: 0, measured: predictAt(m * SCALE, 0, dense, [], SCALE, '2.4GHz')!, label: null }))
    const office = buildSources([ap], new Map(), '2.4GHz', 'office')
    const s = stats(compare(pts, office, [], SCALE, '2.4GHz'))!
    expect(s.n).toBe(4)
    expect(s.meanError).toBeLessThanOrEqual(-5) // kenyataan lebih lemah dari model kantor
    expect(advice(s)).toMatch(/lebih lemah/)
    const rank = rankEnvironments(pts, (env) => buildSources([ap], new Map(), '2.4GHz', env), () => [], SCALE, '2.4GHz')
    expect(rank[0].env).toBe('dense')
    expect(rank[0].mae).toBe(0)
  })
})
