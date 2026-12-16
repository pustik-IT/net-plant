import type { Tables } from '@/types/database.types'

type PortFields = Pick<
  Tables<'network_models'>,
  'ports_rj45' | 'rj45_speed' | 'ports_sfp' | 'ports_sfp_plus' | 'ports_hs' | 'poe_ports' | 'poe_budget_w'
>

/** Ringkasan port, mis. "24× RJ45 1G · 4× SFP+ · PoE 24 port / 370 W". */
export function portSummary(m: PortFields): string {
  const parts: string[] = []
  if (m.ports_rj45) parts.push(`${m.ports_rj45}× RJ45${m.rj45_speed ? ` ${m.rj45_speed}` : ''}`)
  if (m.ports_sfp) parts.push(`${m.ports_sfp}× SFP`)
  if (m.ports_sfp_plus) parts.push(`${m.ports_sfp_plus}× SFP+`)
  if (m.ports_hs) parts.push(`${m.ports_hs}× 25G/40G`)
  if (m.poe_ports) parts.push(`PoE ${m.poe_ports} port${m.poe_budget_w != null ? ` / ${m.poe_budget_w} W` : ''}`)
  return parts.length ? parts.join(' · ') : 'Rincian port belum tersedia'
}

/** Total port fisik (RJ45 + optik). */
export const totalPorts = (m: PortFields) =>
  (m.ports_rj45 ?? 0) + (m.ports_sfp ?? 0) + (m.ports_sfp_plus ?? 0) + (m.ports_hs ?? 0)
