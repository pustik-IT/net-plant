import { useMemo } from 'react'
import { useApModels, useCables, useDevices, useNetworkModels, usePorts } from '@/features/api'
import { buildContext, poeBudgets, type PoeBudget } from '@/lib/poe'

/** Rekap beban PoE seluruh organisasi (dipakai dashboard & tab Port). */
export function usePoeBudgets(): { data: PoeBudget[]; isLoading: boolean } {
  const devices = useDevices()
  const ports = usePorts()
  const cables = useCables()
  const netModels = useNetworkModels()
  const apModels = useApModels()
  const isLoading = devices.isLoading || ports.isLoading || cables.isLoading || netModels.isLoading || apModels.isLoading
  const data = useMemo(() => {
    if (isLoading) return []
    const ctx = buildContext(devices.data ?? [], ports.data ?? [], cables.data ?? [], netModels.data ?? [])
    return poeBudgets(ctx, new Map((apModels.data ?? []).map((m) => [m.id, m])))
  }, [isLoading, devices.data, ports.data, cables.data, netModels.data, apModels.data])
  return { data, isLoading }
}
