import { useMemo } from 'react'
import { useApModels, type ApModel, type DeviceWithRelations } from '@/features/api'
import { computeCoverage, type CoverageResult, type Environment } from '@/lib/coverage'
import type { Band } from '@/lib/channel-utils'

export function useModelMap() {
  const models = useApModels()
  return useMemo(() => new Map((models.data ?? []).map((m) => [m.id, m])), [models.data])
}

export function coverageFor(device: DeviceWithRelations, model: ApModel | undefined, band: Band, environment: Environment): CoverageResult | null {
  if (device.type !== 'access_point') return null
  return computeCoverage({
    mode: device.coverage_mode,
    manualRadiusM: Number(device.coverage_radius_m),
    radios: device.ap_radios.map((r) => ({
      band: r.band as Band,
      channel: r.channel,
      tx_power_dbm: r.tx_power_dbm == null ? null : Number(r.tx_power_dbm),
      antenna_gain_dbi: r.antenna_gain_dbi == null ? null : Number(r.antenna_gain_dbi),
    })),
    model,
    band,
    environment,
  })
}
