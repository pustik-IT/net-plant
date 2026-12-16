/**
 * Analisis spektrum dari hasil scan: beban tiap channel, status aman/sedang/padat,
 * dan rekomendasi channel untuk AP organisasi.
 *
 * Model: setiap jaringan menyumbang daya (mW) ke channel kandidat sebanding dengan porsi
 * frekuensinya yang bertumpuk. Beban = jumlah daya dalam dBm.
 *   - Aman   : tidak ada jaringan bertumpuk, atau beban < -82 dBm (di bawah ambang CCA, praktis tak terdengar)
 *   - Sedang : -82 … -70 dBm — berbagi airtime dengan jaringan lain
 *   - Padat  : ≥ -70 dBm — interferensi kuat, throughput turun nyata
 */
import { CHANNELS, frequencyRange, type Band } from './channel-utils'
import type { ScanNet } from './wifiScan'

export type Level = 'aman' | 'sedang' | 'padat'
export const LEVEL_LABEL: Record<Level, string> = { aman: 'Aman', sedang: 'Sedang', padat: 'Padat' }
export const THRESHOLD_SAFE = -82
export const THRESHOLD_BUSY = -70

export type Region = 'ID' | 'GLOBAL'
export const REGION_LABEL: Record<Region, string> = { ID: 'Indonesia (Komdigi)', GLOBAL: 'Tanpa batasan regulasi' }

const range = (from: number, to: number, step: number) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step)

/**
 * Channel 20 MHz yang boleh dipakai per regulasi.
 * Indonesia: 2400–2483,5 MHz (ch 1–13); 5150–5350 MHz (ch 36–64) & 5725–5825 MHz (ch 149–161);
 * 6 GHz 5925–6425 MHz (ch 1–93, indoor saja).
 */
export const ALLOWED: Record<Region, Record<Band, number[]>> = {
  ID: { '2.4GHz': range(1, 13, 1), '5GHz': [...range(36, 64, 4), ...range(149, 161, 4)], '6GHz': range(1, 93, 4) },
  GLOBAL: { '2.4GHz': CHANNELS['2.4GHz'], '5GHz': CHANNELS['5GHz'], '6GHz': CHANNELS['6GHz'].filter((c) => c !== 2) },
}

/** Channel 5 GHz yang wajib DFS (deteksi radar) — bisa pindah channel sendiri saat ada radar */
export const DFS_5G = new Set(range(52, 144, 4))

/** Channel 2.4 GHz yang direkomendasikan (tidak saling tumpang tindih) */
export const PREFERRED_24 = [1, 6, 11]

export function netRange(n: Pick<ScanNet, 'band' | 'channel' | 'width' | 'freqStart' | 'freqEnd'>): [number, number] {
  if (n.freqStart && n.freqEnd && n.freqEnd > n.freqStart) return [n.freqStart, n.freqEnd]
  return frequencyRange(n.band, n.channel, n.width)
}

const overlap = (a: [number, number], b: [number, number]) => Math.max(0, Math.min(a[1], b[1]) - Math.max(a[0], b[0]))
const mw = (dbm: number) => 10 ** (dbm / 10)
const dbm = (mwv: number) => (mwv > 0 ? Math.round(10 * Math.log10(mwv) * 10) / 10 : null)

export type ChannelLoad = {
  band: Band
  channel: number
  width: number
  /** jumlah daya jaringan yang bertumpuk (dBm), null = kosong */
  loadDbm: number | null
  count: number
  strongest: number | null
  level: Level
  dfs: boolean
  nets: { net: ScanNet; fraction: number }[]
}

export function levelOf(loadDbm: number | null): Level {
  if (loadDbm == null || loadDbm < THRESHOLD_SAFE) return 'aman'
  if (loadDbm < THRESHOLD_BUSY) return 'sedang'
  return 'padat'
}

/** Beban satu channel kandidat dari kumpulan jaringan (kecuali BSSID yang dikecualikan). */
export function channelLoad(band: Band, channel: number, width: number, nets: ScanNet[], exclude?: Set<string>): ChannelLoad {
  const cand = frequencyRange(band, channel, width)
  let sum = 0
  let strongest: number | null = null
  const hits: ChannelLoad['nets'] = []
  for (const n of nets) {
    if (n.band !== band || exclude?.has(n.bssid)) continue
    const r = netRange(n)
    const ov = overlap(cand, r)
    if (ov <= 0) continue
    const fraction = Math.min(1, ov / (r[1] - r[0]))
    sum += mw(n.rssi) * fraction
    strongest = strongest == null ? n.rssi : Math.max(strongest, n.rssi)
    hits.push({ net: n, fraction })
  }
  const loadDbm = dbm(sum)
  return { band, channel, width, loadDbm, count: hits.length, strongest, level: levelOf(loadDbm), dfs: band === '5GHz' && DFS_5G.has(channel), nets: hits }
}

/** Semua blok channel (lebar tertentu) yang seluruh sub-channel 20 MHz-nya diizinkan regulasi. */
export function candidateChannels(band: Band, width: number, region: Region): number[] {
  const allowed = new Set(ALLOWED[region][band])
  if (band === '2.4GHz') return width === 40 ? [...allowed].filter((c) => allowed.has(c <= 7 ? c + 4 : c - 4)) : PREFERRED_24.filter((c) => allowed.has(c))
  const seen = new Set<string>()
  const out: number[] = []
  for (const c of ALLOWED[region][band]) {
    const [start, end] = frequencyRange(band, c, width)
    const key = `${start}-${end}`
    if (seen.has(key)) continue
    // setiap sub-channel 20 MHz di blok ini harus diizinkan
    const base = band === '5GHz' ? 5000 : 5950
    const subs = range(start + 10, end - 10, 20).map((f) => (f - base) / 5)
    if (subs.every((s) => allowed.has(s))) {
      seen.add(key)
      out.push(c)
    }
  }
  return out
}

/** Peringkat beban seluruh channel yang ditampilkan di grafik (untuk 2.4 GHz semua 1–13). */
export function rateChannels(band: Band, width: number, nets: ScanNet[], region: Region): ChannelLoad[] {
  const list = band === '2.4GHz' ? ALLOWED[region][band] : candidateChannels(band, width, region)
  return list.map((c) => channelLoad(band, c, band === '2.4GHz' ? 20 : width, nets))
}

/** Urutkan kandidat: beban terendah → jumlah jaringan → non-DFS → channel lebih rendah. */
export function rankCandidates(loads: ChannelLoad[]): ChannelLoad[] {
  const val = (l: ChannelLoad) => l.loadDbm ?? -200
  return [...loads].sort((a, b) => val(a) - val(b) || a.count - b.count || Number(a.dfs) - Number(b.dfs) || a.channel - b.channel)
}

// ---------------------------------------------------------------------
// Mengenali jaringan milik organisasi
// ---------------------------------------------------------------------
export type OwnAp = { id: string; name: string; mac: string | null; radios: { id: string; band: Band; channel: number; width: number }[] }

/** BSSID AP biasanya turunan MAC dasar perangkat: 5 oktet pertama sama. */
export function macPrefix(mac: string): string {
  return mac.toLowerCase().replace(/-/g, ':').split(':').slice(0, 5).join(':')
}

export function matchOwn(nets: ScanNet[], aps: OwnAp[], ownSsids: string[]): Map<string, { deviceId: string | null }> {
  const byPrefix = new Map<string, string>()
  aps.forEach((a) => a.mac && byPrefix.set(macPrefix(a.mac), a.id))
  const ssids = new Set(ownSsids.map((s) => s.trim()).filter(Boolean))
  const out = new Map<string, { deviceId: string | null }>()
  for (const n of nets) {
    const dev = byPrefix.get(macPrefix(n.bssid)) ?? null
    if (dev || (n.ssid && ssids.has(n.ssid))) out.set(n.bssid, { deviceId: dev })
  }
  return out
}

// ---------------------------------------------------------------------
// Rekomendasi channel untuk AP organisasi
// ---------------------------------------------------------------------
export type Recommendation = {
  deviceId: string
  deviceName: string
  radioId: string
  band: Band
  width: number
  current: ChannelLoad
  best: ChannelLoad
  alternatives: ChannelLoad[]
  /** sinyal AP ini di titik scan (null = tidak terlihat) */
  observedRssi: number | null
  change: boolean
}

/**
 * Rekomendasi per radio AP. Jaringan luar dipakai apa adanya; AP sendiri ikut dihitung
 * dengan channel hasil rekomendasi AP lain yang sudah diproses (greedy, AP terkuat dulu),
 * sehingga AP-AP kita tidak diarahkan ke channel yang sama.
 */
export function recommendForAps(nets: ScanNet[], aps: OwnAp[], own: Map<string, { deviceId: string | null }>, region: Region): Recommendation[] {
  const external = nets.filter((n) => !own.has(n.bssid))
  // sinyal terkuat tiap AP kita per band di titik scan
  const observed = new Map<string, number>()
  for (const n of nets) {
    const dev = own.get(n.bssid)?.deviceId
    if (!dev) continue
    const k = `${dev}|${n.band}`
    observed.set(k, Math.max(observed.get(k) ?? -200, n.rssi))
  }
  const radios = aps.flatMap((a) => a.radios.map((r) => ({ ap: a, r, rssi: observed.get(`${a.id}|${r.band}`) ?? null })))
  radios.sort((x, y) => (y.rssi ?? -200) - (x.rssi ?? -200))

  // channel "terpakai" AP kita: mula-mula channel saat ini, diperbarui setelah direkomendasikan
  const assigned = new Map<string, { band: Band; channel: number; width: number; rssi: number | null; deviceId: string }>()
  radios.forEach(({ ap, r, rssi }) => assigned.set(r.id, { band: r.band, channel: r.channel, width: r.width, rssi, deviceId: ap.id }))

  const virtual = (excludeRadio: string): ScanNet[] =>
    [...assigned.entries()]
      .filter(([id, a]) => id !== excludeRadio && a.rssi != null)
      .map(([id, a]) => ({ ssid: '', bssid: `own:${id}`, band: a.band, channel: a.channel, width: a.width, freqStart: null, freqEnd: null, rssi: a.rssi!, security: null, standard: null }))

  const out: Recommendation[] = []
  for (const { ap, r, rssi } of radios) {
    const pool = [...external, ...virtual(r.id)]
    const width = r.band === '2.4GHz' ? 20 : r.width
    const current = channelLoad(r.band, r.channel, width, pool)
    const ranked = rankCandidates(candidateChannels(r.band, width, region).map((c) => channelLoad(r.band, c, width, pool)))
    let best = ranked[0] ?? current
    // jangan sarankan pindah bila channel sekarang sama baiknya (hindari perubahan tak perlu)
    const curOk = candidateChannels(r.band, width, region).includes(r.channel)
    if (curOk && levelOf(current.loadDbm) === levelOf(best.loadDbm) && (current.loadDbm ?? -200) <= (best.loadDbm ?? -200) + 3) best = current
    assigned.set(r.id, { band: r.band, channel: best.channel, width, rssi, deviceId: ap.id })
    out.push({
      deviceId: ap.id, deviceName: ap.name, radioId: r.id, band: r.band, width, current, best,
      alternatives: ranked.filter((l) => l.channel !== best.channel).slice(0, 2),
      observedRssi: rssi, change: best.channel !== r.channel || width !== r.width,
    })
  }
  return out.sort((a, b) => a.deviceName.localeCompare(b.deviceName) || a.band.localeCompare(b.band))
}

/** Gabungkan beberapa scan (mis. semua titik di satu lantai): per BSSID ambil sinyal terkuat. */
export function mergeScans(scans: ScanNet[][]): ScanNet[] {
  const m = new Map<string, ScanNet>()
  scans.flat().forEach((n) => {
    const p = m.get(n.bssid)
    if (!p || n.rssi > p.rssi) m.set(n.bssid, n)
  })
  return [...m.values()].sort((a, b) => b.rssi - a.rssi)
}
