import { distance, type Point } from './geometry'

export type Band = '2.4GHz' | '5GHz' | '6GHz'

export const CHANNELS: Record<Band, number[]> = {
  '2.4GHz': Array.from({ length: 13 }, (_, i) => i + 1),
  '5GHz': [36, 40, 44, 48, 52, 56, 60, 64, 100, 104, 108, 112, 116, 120, 124, 128, 132, 136, 140, 144, 149, 153, 157, 161, 165, 169, 173, 177],
  '6GHz': [2, ...Array.from({ length: 59 }, (_, i) => 1 + i * 4)],
}

export const WIDTHS: Record<Band, number[]> = {
  '2.4GHz': [20, 40],
  '5GHz': [20, 40, 80, 160],
  '6GHz': [20, 40, 80, 160, 320],
}

/** Channel 2.4GHz yang tidak saling tumpang tindih */
export const NON_OVERLAP_24 = [1, 6, 11]

export function isValidChannel(band: Band, channel: number): boolean {
  return CHANNELS[band].includes(channel)
}

export function isValidWidth(band: Band, width: number): boolean {
  return WIDTHS[band].includes(width)
}

/** Frekuensi tengah channel (MHz) */
export function centerFrequency(band: Band, channel: number): number {
  if (band === '2.4GHz') return 2407 + channel * 5
  if (band === '5GHz') return 5000 + channel * 5
  return 5950 + channel * 5
}

/**
 * Rentang frekuensi yang dipakai (MHz).
 * 2.4GHz: tiap channel ~22 MHz (20 MHz efektif + guard). 40 MHz memakai channel + 4 di atasnya.
 * 5/6GHz: channel bonding dihitung dari blok yang selaras.
 */
export function frequencyRange(band: Band, channel: number, width: number): [number, number] {
  if (band === '2.4GHz') {
    const center = centerFrequency(band, channel) + (width === 40 ? (channel <= 7 ? 10 : -10) : 0)
    const half = width === 40 ? 20 : 11
    return [center - half, center + half]
  }
  const base = band === '5GHz' ? 5000 : 5950
  const f = base + channel * 5
  // lebar 20 MHz: [f-10, f+10]; untuk bonding, cari blok yang selaras
  const start20 = f - 10
  // awal blok: ch 36 (5170 MHz) untuk UNII-1/2/2e, ch 149 (5735 MHz) untuk UNII-3 — grid UNII-3 bergeser 5 MHz, ch 1 (5945 MHz) untuk 6 GHz
  const origin = band === '5GHz' ? (channel >= 149 ? 5735 : 5170) : 5945
  const blockStart = origin + Math.floor((start20 - origin) / width) * width
  return [blockStart, blockStart + width]
}

export function channelsOverlap(
  a: { band: Band; channel: number; width: number },
  b: { band: Band; channel: number; width: number },
): boolean {
  if (a.band !== b.band) return false
  const [a1, a2] = frequencyRange(a.band, a.channel, a.width)
  const [b1, b2] = frequencyRange(b.band, b.channel, b.width)
  return a1 < b2 && b1 < a2
}

export type RadioForConflict = {
  id: string
  deviceId: string
  deviceName: string
  floorId: string | null
  position: Point | null
  band: Band
  channel: number
  width: number
}

export type ChannelConflict = {
  a: RadioForConflict
  b: RadioForConflict
  distanceM: number
  sameChannel: boolean
}

/**
 * Cari pasangan radio yang bentrok: band sama, frekuensi tumpang tindih,
 * berada di lantai yang sama dan jaraknya kurang dari ambang (meter).
 */
export function findConflicts(
  radios: RadioForConflict[],
  thresholdM: number,
  scaleByFloor: Record<string, number>,
): ChannelConflict[] {
  const result: ChannelConflict[] = []
  for (let i = 0; i < radios.length; i++) {
    for (let j = i + 1; j < radios.length; j++) {
      const a = radios[i]
      const b = radios[j]
      if (a.deviceId === b.deviceId) continue
      if (!a.floorId || a.floorId !== b.floorId || !a.position || !b.position) continue
      if (!channelsOverlap(a, b)) continue
      const scale = scaleByFloor[a.floorId] ?? 20
      const d = distance(a.position, b.position) / scale
      if (d < thresholdM) {
        result.push({ a, b, distanceM: Math.round(d * 10) / 10, sameChannel: a.channel === b.channel })
      }
    }
  }
  return result.sort((x, y) => x.distanceM - y.distanceM)
}

/** Kumpulan id radio yang terlibat bentrok */
export function conflictedRadioIds(conflicts: ChannelConflict[]): Set<string> {
  const ids = new Set<string>()
  conflicts.forEach((c) => {
    ids.add(c.a.id)
    ids.add(c.b.id)
  })
  return ids
}

const CHANNEL_PALETTE = [
  '#2563eb', '#16a34a', '#dc2626', '#9333ea', '#ea580c', '#0891b2', '#ca8a04', '#db2777', '#4f46e5', '#059669', '#b91c1c', '#7c3aed', '#0d9488',
]

/** Warna konsisten per channel untuk mode "warna per channel" */
export function channelColor(band: Band, channel: number): string {
  if (band === '2.4GHz') {
    if (channel === 1) return '#2563eb'
    if (channel === 6) return '#16a34a'
    if (channel === 11) return '#dc2626'
    return '#f59e0b' // channel non-standar (tumpang tindih)
  }
  const idx = CHANNELS[band].indexOf(channel)
  return CHANNEL_PALETTE[(idx < 0 ? channel : idx) % CHANNEL_PALETTE.length]
}
