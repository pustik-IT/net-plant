import { AlertTriangle, Info } from 'lucide-react'
import type { ApModel, DeviceWithRelations } from '@/features/api'
import { ENVIRONMENTS, SIGNAL_LEVELS, type Environment } from '@/lib/coverage'
import type { Band } from '@/lib/channel-utils'
import { tableCls } from '@/components/ui/misc'
import { coverageFor } from './useCoverage'

const BANDS: Band[] = ['2.4GHz', '5GHz', '6GHz']
const SOURCE: Record<string, string> = { radio: 'radio', katalog: 'katalog', default: 'default' }

/** Rincian perhitungan coverage per band untuk satu AP */
export function CoverageInfo({ device, model, environment }: { device: DeviceWithRelations; model?: ApModel; environment: Environment }) {
  const env = ENVIRONMENTS[environment]

  if (device.coverage_mode === 'manual') {
    return (
      <div className="rounded-lg border p-3 text-sm">
        Mode <b>manual</b>: radius tetap <b>{device.coverage_radius_m} m</b> (≈ {Math.round(Math.PI * Number(device.coverage_radius_m) ** 2)} m²).
        Ubah ke "Otomatis dari spesifikasi radio" di tab Detail agar dihitung dari TX power & antena.
      </div>
    )
  }

  const rows = BANDS.map((b) => ({ band: b, c: coverageFor(device, model, b, environment) })).filter((x) => x.c?.mode === 'auto')

  return (
    <div className="flex flex-col gap-3 text-sm">
      <div className="rounded-lg bg-muted/50 p-3 text-xs">
        <p>
          Model: <b>{model ? `${model.brand} ${model.model}` : 'tidak dari katalog (nilai default)'}</b> · Lingkungan lantai:{' '}
          <b>{env.label}</b> ({env.description})
        </p>
      </div>
      {!rows.length && <p className="text-muted-foreground">Belum ada data radio. Tambahkan radio di tab Channel.</p>}
      {rows.map(({ band, c }) => {
        if (!c || c.mode !== 'auto') return null
        const b = c.budget
        return (
          <div key={band} className="rounded-lg border">
            <div className="flex items-center justify-between border-b px-3 py-2">
              <span className="font-medium">{band} · CH {b.channel}</span>
              <span className="text-xs text-muted-foreground">EIRP {b.eirpDbm} dBm</span>
            </div>
            <div className="space-y-2 p-3">
              <p className="text-xs text-muted-foreground">
                TX {b.txDbm} dBm <i>({SOURCE[b.txSource]})</i> + gain {b.gainDbi} dBi <i>({SOURCE[b.gainSource]})</i> · N = {c.N}
              </p>
              {b.txAboveMax && (
                <p className="flex items-center gap-1 text-xs text-destructive"><AlertTriangle className="size-3.5" /> TX melebihi batas maksimum model di katalog.</p>
              )}
              <table className={tableCls.table}>
                <tbody>
                  {SIGNAL_LEVELS.map((l) => (
                    <tr key={l.key}>
                      <td className="py-1">
                        <span className="mr-2 inline-block size-2.5 rounded-full align-middle" style={{ background: l.color }} />
                        {l.label}
                      </td>
                      <td className="py-1 text-right font-medium tabular-nums">{c.rings[l.key]} m</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="text-xs text-muted-foreground">Area sinyal baik ≈ {c.areaM2.toLocaleString('id-ID')} m²</p>
            </div>
          </div>
        )
      })}
      {model?.coverage_area_m2 && (
        <p className="text-xs text-muted-foreground">Klaim datasheet vendor: {model.coverage_area_m2} m² (kondisi ideal).</p>
      )}
      <p className="flex gap-1.5 text-xs text-muted-foreground">
        <Info className="mt-0.5 size-3.5 shrink-0" />
        Estimasi dengan model redaman indoor ITU-R P.1238 plus margin 10 dB (arah AP → klien). Hasil nyata dipengaruhi material dinding, perabot, dan
        perangkat klien. Validasi dengan site survey.
      </p>
    </div>
  )
}
