import { useMemo, useState } from 'react'
import { centerFrequency, type Band } from '@/lib/channel-utils'
import { ALLOWED, THRESHOLD_BUSY, THRESHOLD_SAFE, netRange, type Region } from '@/lib/wifiAnalysis'
import type { ScanNet } from '@/lib/wifiScan'

export type ChartNet = ScanNet & { own: boolean; deviceName?: string | null }

const VIEW: Record<Band, [number, number]> = {
  '2.4GHz': [2400, 2486],
  '5GHz': [5150, 5850],
  '6GHz': [5925, 7125],
}
const Y_MIN = -100
const Y_MAX = -20
const W = 900
const H = 300
const M = { l: 44, r: 58, t: 12, b: 34 }

/**
 * Grafik spektrum seperti aplikasi WiFi analyzer: tiap jaringan digambar sebagai kurva
 * selebar frekuensinya dengan puncak = kuat sinyal. Jaringan milik kita diberi warna utama,
 * jaringan lain abu-abu; arahkan kursor/ketuk kurva untuk detail.
 */
export function SpectrumChart({ band, nets, region }: { band: Band; nets: ChartNet[]; region: Region }) {
  const [hover, setHover] = useState<ChartNet | null>(null)
  const [fMin, fMax] = band === '6GHz' && region === 'ID' ? [5925, 6435] : VIEW[band]
  const x = (f: number) => M.l + ((f - fMin) / (fMax - fMin)) * (W - M.l - M.r)
  const y = (dbm: number) => M.t + ((Y_MAX - Math.max(Y_MIN, Math.min(Y_MAX, dbm))) / (Y_MAX - Y_MIN)) * (H - M.t - M.b)

  const ticks = useMemo(() => {
    const ch = ALLOWED[region][band]
    // 5/6 GHz: tampilkan label tiap 2 channel agar tidak berdesakan
    const step = band === '2.4GHz' ? 1 : band === '5GHz' ? (region === 'ID' ? 1 : 2) : 4
    return ch.filter((_, i) => i % step === 0).map((c) => ({ c, f: centerFrequency(band, c) }))
  }, [band, region])

  const drawn = useMemo(() => [...nets].filter((n) => n.band === band).sort((a, b) => Number(a.own) - Number(b.own) || a.rssi - b.rssi), [nets, band])
  // Label SSID: jaringan kita + 5 jaringan luar terkuat; label yang bertabrakan digeser ke atas
  const labels = useMemo(() => {
    const own = drawn.filter((n) => n.own)
    const ext = drawn.filter((n) => !n.own).sort((a, b) => b.rssi - a.rssi).slice(0, 5)
    const placed: { x: number; y: number; w: number; text: string; own: boolean; key: string }[] = []
    for (const n of [...own, ...ext].sort((a, b) => b.rssi - a.rssi)) {
      const [s, e] = netRange(n)
      const text = (n.ssid || '(tersembunyi)').slice(0, 16)
      const w = text.length * 5.6 + 6
      const lx = x((s + e) / 2)
      let ly = y(n.rssi) - 5
      for (let guard = 0; guard < 8 && placed.some((p) => Math.abs(p.x - lx) < (p.w + w) / 2 && Math.abs(p.y - ly) < 12); guard++) ly -= 12
      placed.push({ x: lx, y: Math.max(M.t + 10, ly), w, text, own: n.own, key: n.bssid })
    }
    return placed
  }, [drawn, x, y])

  const curve = (n: ChartNet) => {
    const [s, e] = netRange(n)
    const base = y(Y_MIN)
    const peak = y(n.rssi)
    const ctrl = 2 * peak - base
    return `M${x(s)},${base} Q${x((s + e) / 2)},${ctrl} ${x(e)},${base}`
  }

  return (
    <div className="relative">
      <div className="overflow-x-auto">
        <svg viewBox={`0 0 ${W} ${H}`} className="min-w-[640px] w-full" role="img" aria-label={`Spektrum ${band}: ${drawn.length} jaringan`}>
          {/* grid & sumbu Y */}
          {[-90, -80, -70, -60, -50, -40, -30].map((d) => (
            <g key={d}>
              <line x1={M.l} x2={W - M.r} y1={y(d)} y2={y(d)} stroke="var(--border)" strokeWidth={1} />
              <text x={M.l - 6} y={y(d) + 4} textAnchor="end" fontSize={11} fill="var(--muted-fg)">{d}</text>
            </g>
          ))}
          <text x={10} y={M.t + 8} fontSize={10} fill="var(--muted-fg)">dBm</text>
          {/* ambang */}
          <line x1={M.l} x2={W - M.r} y1={y(THRESHOLD_BUSY)} y2={y(THRESHOLD_BUSY)} stroke="var(--muted-fg)" strokeDasharray="6 4" strokeWidth={1} />
          <text x={W - M.r + 4} y={y(THRESHOLD_BUSY) + 3} fontSize={10} fill="var(--muted-fg)">padat</text>
          <line x1={M.l} x2={W - M.r} y1={y(THRESHOLD_SAFE)} y2={y(THRESHOLD_SAFE)} stroke="var(--muted-fg)" strokeDasharray="2 4" strokeWidth={1} />
          <text x={W - M.r + 4} y={y(THRESHOLD_SAFE) + 3} fontSize={10} fill="var(--muted-fg)">aman</text>
          {/* sumbu X: channel */}
          <line x1={M.l} x2={W - M.r} y1={y(Y_MIN)} y2={y(Y_MIN)} stroke="var(--muted-fg)" strokeWidth={1} />
          {ticks.map(({ c, f }) => (
            <g key={c}>
              <line x1={x(f)} x2={x(f)} y1={y(Y_MIN)} y2={y(Y_MIN) + 4} stroke="var(--muted-fg)" />
              <text x={x(f)} y={y(Y_MIN) + 16} textAnchor="middle" fontSize={10} fill="var(--muted-fg)">{c}</text>
            </g>
          ))}
          <text x={(W + M.l) / 2} y={H - 2} textAnchor="middle" fontSize={10} fill="var(--muted-fg)">channel</text>

          {/* kurva jaringan */}
          {drawn.map((n) => {
            const active = hover?.bssid === n.bssid
            const color = n.own ? 'var(--primary)' : active ? 'var(--fg)' : 'var(--muted-fg)'
            return (
              <g key={n.bssid}>
                <path d={curve(n)} fill={color} fillOpacity={n.own ? 0.18 : active ? 0.15 : 0.05} stroke={color} strokeWidth={n.own || active ? 2 : 1} strokeOpacity={n.own || active ? 1 : 0.55} />
                <path
                  d={curve(n)}
                  fill="transparent"
                  stroke="transparent"
                  strokeWidth={10}
                  onMouseEnter={() => setHover(n)}
                  onMouseLeave={() => setHover(null)}
                  onClick={() => setHover(hover?.bssid === n.bssid ? null : n)}
                  style={{ cursor: 'pointer' }}
                />
              </g>
            )
          })}
          {/* label SSID: jaringan kita + 5 jaringan luar terkuat */}
          {labels.map((l) => (
            <text key={`l-${l.key}`} x={l.x} y={l.y} textAnchor="middle" fontSize={10} fontWeight={l.own ? 600 : 400} fill="var(--fg)" stroke="var(--card)" strokeWidth={3} paintOrder="stroke" pointerEvents="none">
              {l.text}
            </text>
          ))}
        </svg>
      </div>
      {hover && (
        <div className="pointer-events-none absolute left-14 top-3 max-w-xs rounded-md border bg-card px-3 py-2 text-xs shadow-md">
          <div className="font-medium">{hover.ssid || '(SSID tersembunyi)'}{hover.own && ' · jaringan kita'}</div>
          <div className="font-mono text-muted-foreground">{hover.bssid}</div>
          <div>Channel {hover.channel} · {hover.width} MHz · <b>{hover.rssi} dBm</b></div>
          {hover.deviceName && <div>Perangkat: {hover.deviceName}</div>}
          {hover.security && <div className="truncate text-muted-foreground">{hover.security}</div>}
        </div>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-4 rounded-sm border-2 border-primary bg-primary/20" /> Jaringan kita</span>
        <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-4 rounded-sm border border-muted-foreground/60 bg-muted-foreground/10" /> Jaringan lain</span>
        <span>Garis putus: batas padat {THRESHOLD_BUSY} dBm · titik-titik: batas aman {THRESHOLD_SAFE} dBm</span>
        <span>Arahkan kursor / ketuk kurva untuk detail</span>
      </div>
    </div>
  )
}
