/**
 * Parser hasil scan WiFi dari berbagai alat lapangan.
 * Browser tidak bisa memindai WiFi sendiri, jadi data datang dari:
 *  - aplikasi Android "WiFiAnalyzer" (VREM, open source) → menu Export (teks dipisah "|")
 *  - Windows: `netsh wlan show networks mode=bssid`
 *  - Linux:   `nmcli -t -f SSID,BSSID,CHAN,FREQ,SIGNAL,SECURITY dev wifi list` atau `nmcli dev wifi list`
 *  - CSV umum: kolom ssid, bssid, channel, rssi/signal (+ band, width opsional)
 */
export type Band = '2.4GHz' | '5GHz' | '6GHz'

export type ScanFormat = 'wifianalyzer' | 'netsh' | 'nmcli' | 'csv'

export type ScanNet = {
  ssid: string
  bssid: string
  band: Band
  channel: number
  width: number
  freqStart: number | null
  freqEnd: number | null
  rssi: number
  security: string | null
  standard: string | null
}

export type ParseResult = { format: ScanFormat | null; nets: ScanNet[]; skipped: number; error?: string }

export const FORMAT_LABEL: Record<ScanFormat, string> = {
  wifianalyzer: 'WiFiAnalyzer (Android)',
  netsh: 'Windows netsh',
  nmcli: 'Linux nmcli',
  csv: 'CSV',
}

const MAC_RE = /([0-9a-f]{2}[:-]){5}[0-9a-f]{2}/i

export function normalizeBssid(s: string): string {
  return s.trim().toLowerCase().replace(/-/g, ':')
}

/** Band dari frekuensi (MHz) */
export function bandFromFreq(mhz: number): Band | null {
  if (mhz >= 2400 && mhz < 2500) return '2.4GHz'
  if (mhz >= 5150 && mhz < 5925) return '5GHz'
  if (mhz >= 5925 && mhz <= 7125) return '6GHz'
  return null
}

/** Tebak band dari nomor channel bila frekuensi tidak ada (channel 6 GHz ambigu → dianggap 5 GHz/2.4 GHz) */
export function bandFromChannel(ch: number): Band {
  return ch <= 14 ? '2.4GHz' : '5GHz'
}

export function channelFromFreq(mhz: number): number | null {
  if (mhz === 2484) return 14
  if (mhz >= 2412 && mhz <= 2472) return (mhz - 2407) / 5
  if (mhz >= 5160 && mhz < 5925) return (mhz - 5000) / 5
  if (mhz >= 5955 && mhz <= 7115) return (mhz - 5950) / 5
  return null
}

/** Sinyal persen (Windows/nmcli) → dBm perkiraan (100% ≈ -50 dBm, 0% ≈ -100 dBm) */
export const percentToDbm = (pct: number) => Math.round(Math.min(100, Math.max(0, pct)) / 2 - 100)

const VALID_WIDTH = [20, 40, 80, 160, 320]
const toWidth = (w: number | null | undefined) => (w && VALID_WIDTH.includes(w) ? w : 20)

export function detectFormat(text: string): ScanFormat | null {
  const head = text.slice(0, 2000)
  if (/Time Stamp\|SSID\|BSSID/i.test(head) || /^[^|\n]*\|[^|\n]*\|([0-9a-f]{2}:){5}[0-9a-f]{2}\|-?\d+dBm/im.test(head)) return 'wifianalyzer'
  if (/^\s*BSSID\s+\d+\s*:/im.test(head)) return 'netsh'
  if (/^\s*(IN-USE\s+)?BSSID\s+SSID\s+MODE\s+CHAN/im.test(head) || /\\:/.test(head)) return 'nmcli'
  const first = head.split(/\r?\n/).find((l) => l.trim())
  if (first && /[,;\t]/.test(first) && /ssid|bssid|channel|chan/i.test(first)) return 'csv'
  return null
}

function parseWifiAnalyzer(text: string): Omit<ParseResult, 'format'> {
  const lines = text.split(/\r?\n/).filter((l) => l.includes('|'))
  let header = ['time stamp', 'ssid', 'bssid', 'strength', 'primary channel', 'primary frequency', 'center channel', 'center frequency', 'width (range)', 'distance', '802.11mc', 'security', 'standard', 'fastroaming']
  if (/time stamp/i.test(lines[0] ?? '')) header = lines.shift()!.split('|').map((h) => h.trim().toLowerCase())
  const col = (name: string) => header.indexOf(name)
  const nets: ScanNet[] = []
  let skipped = 0
  for (const line of lines) {
    const f = line.split('|')
    const get = (name: string) => (col(name) >= 0 ? (f[col(name)] ?? '').trim() : '')
    const bssid = get('bssid')
    const rssi = parseInt(get('strength'), 10)
    const channel = parseInt(get('primary channel'), 10)
    const freq = parseInt(get('primary frequency'), 10)
    const band = bandFromFreq(freq) ?? (Number.isFinite(channel) ? bandFromChannel(channel) : null)
    if (!MAC_RE.test(bssid) || !Number.isFinite(rssi) || !Number.isFinite(channel) || !band) {
      skipped++
      continue
    }
    const wm = get('width (range)').match(/(\d+)\s*MHz\s*\((\d+)\s*-\s*(\d+)\)/i)
    nets.push({
      ssid: get('ssid').replace(/^\*{3}$|^\*hidden\*$/i, ''),
      bssid: normalizeBssid(bssid),
      band,
      channel,
      width: toWidth(wm ? Number(wm[1]) : 20),
      freqStart: wm ? Number(wm[2]) : null,
      freqEnd: wm ? Number(wm[3]) : null,
      rssi,
      security: get('security') || null,
      standard: get('standard') || null,
    })
  }
  return { nets, skipped }
}

/** netsh (Inggris & Indonesia). Satu SSID bisa punya beberapa BSSID. */
function parseNetsh(text: string): Omit<ParseResult, 'format'> {
  const nets: ScanNet[] = []
  let skipped = 0
  let ssid = ''
  let auth: string | null = null
  let cur: Partial<ScanNet> & { bandHint?: Band } = {}
  const flush = () => {
    if (cur.bssid) {
      const channel = cur.channel
      const band = cur.bandHint ?? (channel ? bandFromChannel(channel) : null)
      if (channel && band && cur.rssi != null) {
        nets.push({ ssid, bssid: cur.bssid, band, channel, width: 20, freqStart: null, freqEnd: null, rssi: cur.rssi, security: auth, standard: cur.standard ?? null })
      } else skipped++
    }
    cur = {}
  }
  for (const raw of text.split(/\r?\n/)) {
    const m = raw.match(/^\s*([^:]+?)\s*:\s*(.*)$/)
    if (!m) continue
    const key = m[1].toLowerCase()
    const val = m[2].trim()
    if (/^ssid\s+\d+$/.test(key)) {
      flush()
      ssid = val
      auth = null
    } else if (/^(authentication|autentikasi|otentikasi)$/.test(key)) auth = val
    else if (/^bssid\s+\d+$/.test(key)) {
      flush()
      cur.bssid = normalizeBssid(val)
    } else if (/^(signal|sinyal)$/.test(key)) cur.rssi = percentToDbm(parseInt(val, 10))
    else if (/^(channel|saluran|kanal)$/.test(key)) cur.channel = parseInt(val, 10)
    else if (/^(band|pita)$/.test(key)) cur.bandHint = val.startsWith('2.4') ? '2.4GHz' : val.startsWith('6') ? '6GHz' : val.startsWith('5') ? '5GHz' : undefined
    else if (/^(radio type|jenis radio|tipe radio)$/.test(key)) cur.standard = val
  }
  flush()
  return { nets, skipped }
}

function splitNmcliTerse(line: string): string[] {
  const out: string[] = []
  let cur = ''
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '\\' && i + 1 < line.length) cur += line[++i]
    else if (line[i] === ':') {
      out.push(cur)
      cur = ''
    } else cur += line[i]
  }
  out.push(cur)
  return out
}

function nmcliNet(ssid: string, bssid: string, chan: string, freq: string, signal: string, security: string): ScanNet | null {
  const channel = parseInt(chan, 10)
  const f = parseInt(freq, 10)
  const pct = parseInt(signal, 10)
  const band = (Number.isFinite(f) ? bandFromFreq(f) : null) ?? (Number.isFinite(channel) ? bandFromChannel(channel) : null)
  if (!MAC_RE.test(bssid) || !Number.isFinite(channel) || !Number.isFinite(pct) || !band) return null
  return { ssid: ssid === '--' ? '' : ssid, bssid: normalizeBssid(bssid), band, channel, width: 20, freqStart: null, freqEnd: null, rssi: percentToDbm(pct), security: security && security !== '--' ? security : null, standard: null }
}

function parseNmcli(text: string): Omit<ParseResult, 'format'> {
  const lines = text.split(/\r?\n/).filter((l) => l.trim())
  const nets: ScanNet[] = []
  let skipped = 0
  const headerIdx = lines.findIndex((l) => /^\s*(IN-USE\s+)?BSSID\s+SSID\s+MODE\s+CHAN/i.test(l))
  if (headerIdx >= 0) {
    // Tabel lebar tetap: potong berdasarkan posisi judul kolom
    const h = lines[headerIdx]
    const cols = ['BSSID', 'SSID', 'MODE', 'CHAN', 'RATE', 'SIGNAL', 'BARS', 'SECURITY'].map((c) => ({ c, i: h.search(new RegExp(`\\b${c}\\b`)) }))
    const slice = (line: string, c: string) => {
      const idx = cols.findIndex((x) => x.c === c)
      const start = cols[idx].i
      const next = cols.slice(idx + 1).find((x) => x.i > start)
      return line.slice(start, next ? next.i : undefined).trim()
    }
    for (const line of lines.slice(headerIdx + 1)) {
      const n = nmcliNet(slice(line, 'SSID'), slice(line, 'BSSID'), slice(line, 'CHAN'), '', slice(line, 'SIGNAL'), slice(line, 'SECURITY'))
      if (n) nets.push(n)
      else skipped++
    }
    return { nets, skipped }
  }
  // Mode terse: SSID,BSSID,CHAN,FREQ,SIGNAL,SECURITY
  for (const line of lines) {
    const f = splitNmcliTerse(line)
    const n = f.length >= 5 ? nmcliNet(f[0], f[1], f[2], f[3], f[4], f[5] ?? '') : null
    if (n) nets.push(n)
    else skipped++
  }
  return { nets, skipped }
}

function parseCsv(text: string): Omit<ParseResult, 'format'> {
  const lines = text.split(/\r?\n/).filter((l) => l.trim())
  if (!lines.length) return { nets: [], skipped: 0 }
  const delim = [',', ';', '\t'].sort((a, b) => lines[0].split(b).length - lines[0].split(a).length)[0]
  const split = (l: string) => l.split(delim).map((x) => x.trim().replace(/^"(.*)"$/, '$1'))
  const header = split(lines[0]).map((h) => h.toLowerCase())
  const find = (...names: string[]) => header.findIndex((h) => names.includes(h))
  const ci = {
    ssid: find('ssid', 'name', 'network', 'nama'),
    bssid: find('bssid', 'mac', 'mac address', 'bssid/mac'),
    channel: find('channel', 'chan', 'ch', 'kanal', 'saluran', 'primary channel'),
    rssi: find('rssi', 'signal', 'level', 'dbm', 'strength', 'sinyal', 'signal (dbm)'),
    band: find('band', 'pita'),
    width: find('width', 'bandwidth', 'lebar', 'channel width'),
    freq: find('frequency', 'freq', 'frekuensi'),
    security: find('security', 'keamanan', 'encryption', 'auth'),
  }
  if (ci.bssid < 0 || ci.channel < 0 || ci.rssi < 0) return { nets: [], skipped: lines.length - 1, error: 'Kolom wajib CSV: bssid, channel, rssi/signal' }
  const nets: ScanNet[] = []
  let skipped = 0
  const rows = lines.slice(1).map(split)
  const anyNegative = rows.some((r) => parseFloat(r[ci.rssi]) < 0)
  for (const r of rows) {
    const bssid = r[ci.bssid] ?? ''
    const channel = parseInt(r[ci.channel], 10)
    let rssi = parseFloat(r[ci.rssi])
    if (!anyNegative && rssi >= 0 && rssi <= 100) rssi = percentToDbm(rssi)
    const freq = ci.freq >= 0 ? parseInt(r[ci.freq], 10) : NaN
    const bandText = ci.band >= 0 ? (r[ci.band] ?? '') : ''
    const band: Band | null = /2[.,]?4/.test(bandText) ? '2.4GHz' : /^6/.test(bandText) ? '6GHz' : /^5/.test(bandText) ? '5GHz'
      : Number.isFinite(freq) ? bandFromFreq(freq) : Number.isFinite(channel) ? bandFromChannel(channel) : null
    if (!MAC_RE.test(bssid) || !Number.isFinite(channel) || !Number.isFinite(rssi) || !band) {
      skipped++
      continue
    }
    nets.push({
      ssid: ci.ssid >= 0 ? r[ci.ssid] ?? '' : '',
      bssid: normalizeBssid(bssid),
      band, channel,
      width: toWidth(ci.width >= 0 ? parseInt(r[ci.width], 10) : 20),
      freqStart: null, freqEnd: null,
      rssi: Math.round(rssi),
      security: ci.security >= 0 ? r[ci.security] || null : null,
      standard: null,
    })
  }
  return { nets, skipped }
}

/** Parse otomatis (atau paksa format tertentu). BSSID ganda → ambil sinyal terkuat. */
export function parseScan(text: string, force?: ScanFormat): ParseResult {
  const format = force ?? detectFormat(text)
  if (!format) return { format: null, nets: [], skipped: 0, error: 'Format tidak dikenali. Gunakan ekspor WiFiAnalyzer, netsh, nmcli, atau CSV.' }
  const r = { wifianalyzer: parseWifiAnalyzer, netsh: parseNetsh, nmcli: parseNmcli, csv: parseCsv }[format](text)
  const byBssid = new Map<string, ScanNet>()
  for (const n of r.nets) {
    const prev = byBssid.get(n.bssid)
    if (!prev || n.rssi > prev.rssi) byBssid.set(n.bssid, n)
  }
  return { format, ...r, nets: [...byBssid.values()].sort((a, b) => b.rssi - a.rssi) }
}
