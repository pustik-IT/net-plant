/**
 * Rencana channel otomatis untuk AP dalam satu lantai.
 *
 * Bentrok berbasis sinyal: AP A "mengganggu" AP B bila sinyal A di posisi B ≥ −82 dBm
 * (ambang CCA — radio B akan menahan transmisi saat mendengar A) dan frekuensinya bertumpuk.
 * Sinyal antar-AP diperkirakan dari link budget (EIRP, frekuensi, N lingkungan) dikurangi
 * redaman dinding di garis lurus A→B.
 *
 * Rekomendasi: pewarnaan graf greedy — radio dengan tetangga terbanyak dipilih lebih dulu,
 * channel dengan beban (AP sendiri + jaringan luar dari scan) terendah dipilih. Channel saat ini
 * dipertahankan bila selisihnya kecil, agar tidak mengubah konfigurasi tanpa perlu.
 */
import { channelsOverlap, type Band } from './channel-utils'
import { rssiAt } from './coverage'
import { THRESHOLD_BUSY, THRESHOLD_SAFE, candidateChannels, channelLoad, type ChannelLoad, type Region } from './wifiAnalysis'
import { wallLoss, type WallSegment } from './walls'
import type { ScanNet } from './wifiScan'

export type PlanRadio = {
  radioId: string
  deviceId: string
  name: string
  x: number
  y: number
  band: Band
  channel: number
  width: number
  eirp: number
  freq: number
  N: number
}

export type SignalConflict = { a: PlanRadio; b: PlanRadio; rssi: number; distanceM: number; sameChannel: boolean; strong: boolean }

/** Sinyal radio `a` di posisi radio `b` (dBm), termasuk redaman dinding. */
export function hear(a: PlanRadio, b: PlanRadio, segments: WallSegment[], scalePx: number): number {
  const d = Math.hypot(a.x - b.x, a.y - b.y) / scalePx
  return rssiAt(a.eirp, a.freq, d, a.N) - (segments.length ? wallLoss(a.x, a.y, b.x, b.y, segments, a.band) : 0)
}

export function signalConflicts(radios: PlanRadio[], segments: WallSegment[], scalePx: number): SignalConflict[] {
  const out: SignalConflict[] = []
  for (let i = 0; i < radios.length; i++) {
    for (let j = i + 1; j < radios.length; j++) {
      const a = radios[i]
      const b = radios[j]
      if (a.deviceId === b.deviceId || a.band !== b.band || !channelsOverlap(a, b)) continue
      const rssi = Math.max(hear(a, b, segments, scalePx), hear(b, a, segments, scalePx))
      if (rssi < THRESHOLD_SAFE) continue
      out.push({ a, b, rssi, distanceM: Math.round((Math.hypot(a.x - b.x, a.y - b.y) / scalePx) * 10) / 10, sameChannel: a.channel === b.channel, strong: rssi >= THRESHOLD_BUSY })
    }
  }
  return out.sort((x, y) => y.rssi - x.rssi)
}

const virtualNet = (r: PlanRadio, rssi: number, channel: number, width: number): ScanNet => ({
  ssid: r.name, bssid: `plan:${r.radioId}`, band: r.band, channel, width, freqStart: null, freqEnd: null, rssi, security: null, standard: null,
})

export type PlanResult = {
  radio: PlanRadio
  before: ChannelLoad
  after: ChannelLoad
  suggested: number
  neighbors: number
  change: boolean
}

/**
 * Hitung rencana channel untuk radio satu band.
 * @param external jaringan luar dari scan (sudah tanpa jaringan sendiri)
 */
export function autoPlan(radios: PlanRadio[], segments: WallSegment[], scalePx: number, region: Region, external: ScanNet[] = []): PlanResult[] {
  if (!radios.length) return []
  // matriks sinyal antar radio
  const H = radios.map((a) => radios.map((b) => (a === b ? -Infinity : hear(b, a, segments, scalePx)))) // H[i][j] = sinyal j di posisi i
  const neighbors = radios.map((_, i) => H[i].filter((v, j) => j !== i && radios[j].deviceId !== radios[i].deviceId && v >= THRESHOLD_SAFE).length)

  const loadAt = (i: number, channel: number, width: number, plan: Map<number, number>) => {
    const pool = [...external]
    radios.forEach((r, j) => {
      if (j === i || r.deviceId === radios[i].deviceId) return
      const ch = plan.get(j)
      if (ch != null && H[i][j] > -100) pool.push(virtualNet(r, H[i][j], ch, r.width))
    })
    return channelLoad(radios[i].band, channel, width, pool)
  }

  const current = new Map(radios.map((r, i) => [i, r.channel]))
  const before = radios.map((r, i) => loadAt(i, r.channel, r.width, current))

  const order = radios.map((_, i) => i).sort((a, b) => neighbors[b] - neighbors[a] || radios[a].name.localeCompare(radios[b].name))
  const plan = new Map<number, number>()
  for (const i of order) {
    const r = radios[i]
    const width = r.band === '2.4GHz' ? 20 : r.width
    const cands = candidateChannels(r.band, width, region)
    if (!cands.length) {
      plan.set(i, r.channel)
      continue
    }
    const val = (l: ChannelLoad) => (l.loadDbm ?? -200) + (l.dfs ? 0.5 : 0)
    let best = cands[0]
    let bestVal = Infinity
    for (const c of cands) {
      const v = val(loadAt(i, c, width, plan))
      if (v < bestVal - 1e-9) {
        bestVal = v
        best = c
      }
    }
    // pertahankan channel sekarang bila hanya kalah tipis (≤ 2 dB)
    if (cands.includes(r.channel) && val(loadAt(i, r.channel, width, plan)) <= bestVal + 2) best = r.channel
    plan.set(i, best)
  }

  return radios.map((r, i) => {
    const suggested = plan.get(i)!
    const after = loadAt(i, suggested, r.band === '2.4GHz' ? 20 : r.width, plan)
    return { radio: r, before: before[i], after, suggested, neighbors: neighbors[i], change: suggested !== r.channel }
  })
}
