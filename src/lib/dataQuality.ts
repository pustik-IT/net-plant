// Pemeriksaan kualitas data: channel di luar regulasi, daya pancar tidak lazim, data perangkat belum lengkap.
import type { Band } from './channel-utils'
import { ALLOWED, type Region } from './wifiAnalysis'

export type IssueKind = 'regulasi' | 'lebar' | 'daya' | 'ip' | 'model'
export interface Issue {
  kind: IssueKind
  severity: 'error' | 'warning'
  text: string
}

export const ISSUE_LABEL: Record<IssueKind, string> = {
  regulasi: 'Channel di luar regulasi',
  lebar: 'Lebar kanal melewati batas',
  daya: 'Daya pancar tidak lazim',
  ip: 'IP belum diisi',
  model: 'Model katalog belum dipilih',
}

/** Batas wajar TX power AP indoor (dBm). Di atas ini hampir selalu salah ketik atau mode outdoor. */
export const TX_INDOOR_MAX = 23

const RANGE_TEXT: Record<Band, string> = {
  '2.4GHz': '1–13',
  '5GHz': '36–64 dan 149–161',
  '6GHz': '1–93 (5925–6425 MHz, indoor)',
}

/** Channel 20 MHz yang tercakup oleh kanal lebar (mis. 149 @80 MHz → 149,153,157,161). */
export function channelBlock(band: Band, channel: number, width: number): number[] {
  if (band === '2.4GHz' || width <= 20) return [channel]
  const n = width / 20
  if (band === '5GHz') {
    const base = channel >= 149 ? 149 : 36
    const idx = Math.floor((channel - base) / 4)
    const start = base + Math.floor(idx / n) * n * 4
    return Array.from({ length: n }, (_, i) => start + i * 4)
  }
  // 6 GHz: channel 1,5,9,… ; blok sejajar dari channel 1
  const idx = Math.floor((channel - 1) / 4)
  const start = 1 + Math.floor(idx / n) * n * 4
  return Array.from({ length: n }, (_, i) => start + i * 4)
}

export function isAllowed(band: Band, channel: number, region: Region = 'ID') {
  return ALLOWED[region][band].includes(channel)
}

export function radioIssues(
  r: { band: Band; channel: number; channel_width: number; tx_power_dbm: number | null },
  region: Region = 'ID',
): Issue[] {
  const out: Issue[] = []
  const regionName = region === 'ID' ? 'Indonesia' : 'regulasi terpilih'
  if (!isAllowed(r.band, r.channel, region)) {
    out.push({ kind: 'regulasi', severity: 'error', text: `Channel ${r.channel} tidak diizinkan di ${regionName} (${r.band}: ${RANGE_TEXT[r.band]}).` })
  } else {
    const outside = channelBlock(r.band, r.channel, r.channel_width).filter((c) => !isAllowed(r.band, c, region))
    if (outside.length) {
      out.push({ kind: 'lebar', severity: 'error', text: `Lebar ${r.channel_width} MHz pada channel ${r.channel} ikut memakai channel ${outside.join(', ')} yang tidak diizinkan. Kecilkan lebar kanal.` })
    }
  }
  if (r.tx_power_dbm != null && r.tx_power_dbm > TX_INDOOR_MAX) {
    out.push({ kind: 'daya', severity: 'warning', text: `TX power ${r.tx_power_dbm} dBm tidak lazim untuk AP indoor (umumnya 14–${TX_INDOOR_MAX} dBm). Periksa apakah salah ketik; nilai terlalu tinggi membuat heatmap terlalu optimis.` })
  }
  return out
}

export interface DeviceLike {
  id: string
  name: string
  type: string
  ip_address: unknown
  ap_model_id: string | null
  network_model_id: string | null
  ap_radios?: { id: string; band: Band; channel: number; channel_width: number; tx_power_dbm: number | null }[]
}

export interface DeviceIssues {
  id: string
  name: string
  issues: Issue[]
}

/** Daftar perangkat yang datanya perlu dirapikan (urut: error dulu, lalu jumlah masalah). */
export function deviceIssues(devices: DeviceLike[], region: Region = 'ID'): DeviceIssues[] {
  const out: DeviceIssues[] = []
  for (const d of devices) {
    const issues: Issue[] = []
    for (const r of d.ap_radios ?? []) issues.push(...radioIssues(r, region))
    const network = d.type === 'access_point' || d.type === 'switch' || d.type === 'router'
    if (network && !d.ip_address) issues.push({ kind: 'ip', severity: 'warning', text: 'IP belum diisi — pemantauan online/offline tidak bisa berjalan.' })
    if (d.type === 'access_point' && !d.ap_model_id) issues.push({ kind: 'model', severity: 'warning', text: 'Model AP belum dipilih dari katalog — coverage memakai nilai bawaan.' })
    if ((d.type === 'switch' || d.type === 'router') && !d.network_model_id) issues.push({ kind: 'model', severity: 'warning', text: 'Model belum dipilih dari katalog — port & PoE tidak bisa dibuat otomatis.' })
    if (issues.length) out.push({ id: d.id, name: d.name, issues })
  }
  const errs = (x: DeviceIssues) => x.issues.filter((i) => i.severity === 'error').length
  return out.sort((a, b) => errs(b) - errs(a) || b.issues.length - a.issues.length || a.name.localeCompare(b.name))
}
