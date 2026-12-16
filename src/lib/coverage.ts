import { centerFrequency, type Band } from './channel-utils'

/**
 * Estimasi coverage AP berdasarkan spesifikasi radio.
 *
 * Model redaman indoor ITU-R P.1238 (site-general):
 *   L(d) = 20·log10(f[MHz]) + N·log10(d[m]) − 28
 * Sinyal di klien:
 *   RSSI(d) = EIRP − margin − L(d),   EIRP = TX terkonduksi + gain antena
 * Sehingga radius untuk target RSSI:
 *   d = 10 ^ ((EIRP − margin − RSSI_target − 20·log10(f) + 28) / N)
 *
 * N = koefisien redaman jarak (bergantung lingkungan & band),
 * margin = cadangan untuk antena/badan pengguna & fading.
 * Hasilnya ESTIMASI perencanaan; validasi dengan site survey.
 */

export type Environment = 'open' | 'office' | 'dense' | 'walls'

export const ENVIRONMENTS: Record<Environment, { label: string; description: string; N: Record<Band, number> }> = {
  open: {
    label: 'Terbuka',
    description: 'Aula, lobi, koridor lebar, gudang terbuka',
    N: { '2.4GHz': 22, '5GHz': 22, '6GHz': 22 },
  },
  office: {
    label: 'Kantor',
    description: 'Ruang kantor dengan partisi/sekat ringan',
    N: { '2.4GHz': 30, '5GHz': 31, '6GHz': 31 },
  },
  dense: {
    label: 'Padat',
    description: 'Banyak dinding bata/beton, ruang kelas berderet',
    N: { '2.4GHz': 35, '5GHz': 36, '6GHz': 36 },
  },
  walls: {
    label: 'Dinding digambar',
    description: 'Redaman dihitung per dinding yang digambar di denah (jarak ≈ ruang bebas)',
    N: { '2.4GHz': 20, '5GHz': 20, '6GHz': 20 },
  },
}

/** Tingkat sinyal yang digambar sebagai cincin coverage */
export const SIGNAL_LEVELS = [
  { key: 'strong', rssi: -60, label: 'Kuat (≥ −60 dBm)', color: '#16a34a' },
  { key: 'good', rssi: -67, label: 'Baik (≥ −67 dBm, VoIP/video)', color: '#eab308' },
  { key: 'edge', rssi: -75, label: 'Batas (≥ −75 dBm, data dasar)', color: '#f97316' },
] as const
export type SignalKey = (typeof SIGNAL_LEVELS)[number]['key']

export const DEFAULT_MARGIN_DB = 10
/** TX default bila radio & katalog tidak punya data (dBm, terkonduksi) */
export const DEFAULT_TX: Record<Band, number> = { '2.4GHz': 17, '5GHz': 20, '6GHz': 20 }
export const DEFAULT_GAIN = 3
const DEFAULT_CHANNEL: Record<Band, number> = { '2.4GHz': 6, '5GHz': 36, '6GHz': 37 }

export type ApModelSpec = {
  max_tx_24: number | null
  max_tx_5: number | null
  max_tx_6: number | null
  gain_24: number | null
  gain_5: number | null
  gain_6: number | null
}

export type RadioSpec = { band: Band; channel: number; tx_power_dbm: number | null; antenna_gain_dbi: number | null }

export function modelMaxTx(model: ApModelSpec | null | undefined, band: Band): number | null {
  if (!model) return null
  const v = band === '2.4GHz' ? model.max_tx_24 : band === '5GHz' ? model.max_tx_5 : model.max_tx_6
  return v == null ? null : Number(v)
}

export function modelGain(model: ApModelSpec | null | undefined, band: Band): number | null {
  if (!model) return null
  const v = band === '2.4GHz' ? model.gain_24 : band === '5GHz' ? model.gain_5 : model.gain_6
  return v == null ? null : Number(v)
}

export type LinkBudget = {
  band: Band
  channel: number
  frequencyMHz: number
  txDbm: number
  txSource: 'radio' | 'katalog' | 'default'
  gainDbi: number
  gainSource: 'radio' | 'katalog' | 'default'
  eirpDbm: number
  /** TX radio melebihi TX maksimum katalog */
  txAboveMax: boolean
}

export function linkBudget(radio: RadioSpec | null, model: ApModelSpec | null | undefined, band: Band): LinkBudget {
  const maxTx = modelMaxTx(model, band)
  const catalogGain = modelGain(model, band)
  const tx = radio?.tx_power_dbm != null ? Number(radio.tx_power_dbm) : maxTx ?? DEFAULT_TX[band]
  const txSource = radio?.tx_power_dbm != null ? 'radio' : maxTx != null ? 'katalog' : 'default'
  const gain = radio?.antenna_gain_dbi != null ? Number(radio.antenna_gain_dbi) : catalogGain ?? DEFAULT_GAIN
  const gainSource = radio?.antenna_gain_dbi != null ? 'radio' : catalogGain != null ? 'katalog' : 'default'
  const channel = radio?.channel ?? DEFAULT_CHANNEL[band]
  return {
    band,
    channel,
    frequencyMHz: centerFrequency(band, channel),
    txDbm: tx,
    txSource,
    gainDbi: gain,
    gainSource,
    eirpDbm: Math.round((tx + gain) * 10) / 10,
    txAboveMax: maxTx != null && tx > maxTx,
  }
}

/** Radius (m) di mana RSSI turun ke target, dibatasi 1–200 m */
export function radiusForRssi(eirpDbm: number, frequencyMHz: number, targetRssi: number, N: number, marginDb = DEFAULT_MARGIN_DB): number {
  const exponent = (eirpDbm - marginDb - targetRssi - 20 * Math.log10(frequencyMHz) + 28) / N
  const d = Math.pow(10, exponent)
  return Math.round(Math.min(200, Math.max(1, d)) * 10) / 10
}

/** RSSI perkiraan pada jarak d (m) */
export function rssiAt(eirpDbm: number, frequencyMHz: number, distanceM: number, N: number, marginDb = DEFAULT_MARGIN_DB): number {
  const d = Math.max(1, distanceM)
  return Math.round(eirpDbm - marginDb - (20 * Math.log10(frequencyMHz) + N * Math.log10(d) - 28))
}

export type CoverageRings = Record<SignalKey, number>

export type CoverageResult =
  | { mode: 'auto'; budget: LinkBudget; rings: CoverageRings; N: number; areaM2: number }
  | { mode: 'manual'; radiusM: number; areaM2: number }

/**
 * Hitung coverage satu AP pada band tertentu.
 * Mengembalikan null bila AP tidak memiliki radio di band tsb (mode otomatis).
 */
export function computeCoverage(opts: {
  mode: 'auto' | 'manual'
  manualRadiusM: number
  radios: RadioSpec[]
  model: ApModelSpec | null | undefined
  band: Band
  environment: Environment
  marginDb?: number
}): CoverageResult | null {
  if (opts.mode === 'manual') {
    const r = Number(opts.manualRadiusM)
    return { mode: 'manual', radiusM: r, areaM2: Math.round(Math.PI * r * r) }
  }
  const radio = opts.radios.find((x) => x.band === opts.band)
  if (!radio) return null
  const budget = linkBudget(radio, opts.model, opts.band)
  const N = ENVIRONMENTS[opts.environment].N[opts.band]
  const rings = Object.fromEntries(
    SIGNAL_LEVELS.map((l) => [l.key, radiusForRssi(budget.eirpDbm, budget.frequencyMHz, l.rssi, N, opts.marginDb)]),
  ) as CoverageRings
  return { mode: 'auto', budget, rings, N, areaM2: Math.round(Math.PI * rings.good * rings.good) }
}
