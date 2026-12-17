// Pemilih model katalog di editor denah: ringkasan spesifikasi singkat & pencarian.
import type { Tables } from '@/types/database.types'

type Net = Pick<Tables<'network_models'>, 'brand' | 'model' | 'series' | 'ports_rj45' | 'rj45_speed' | 'ports_sfp' | 'ports_sfp_plus' | 'ports_hs' | 'poe_ports' | 'poe_budget_w' | 'form_factor' | 'layer'>
type Ap = Pick<Tables<'ap_models'>, 'brand' | 'model' | 'wifi_standard' | 'max_clients' | 'notes'>

/** "24×1G · 4×SFP · PoE 24 port 370 W · rack" */
export function netSummary(m: Net): string {
  const parts: string[] = []
  if (m.ports_rj45) parts.push(`${m.ports_rj45}×${m.rj45_speed ?? '1G'}`)
  if (m.ports_sfp) parts.push(`${m.ports_sfp}×SFP`)
  if (m.ports_sfp_plus) parts.push(`${m.ports_sfp_plus}×SFP+`)
  if (m.ports_hs) parts.push(`${m.ports_hs}×SFP28/QSFP`)
  if (m.poe_ports) parts.push(`PoE ${m.poe_ports} port${m.poe_budget_w ? ` ${m.poe_budget_w} W` : ''}`)
  if (m.form_factor) parts.push(m.form_factor)
  return parts.join(' · ')
}

/** "Wi-Fi 6 · 256 klien · plafon" */
export function apSummary(m: Ap): string {
  const mount = m.notes?.split('·').map((s) => s.trim()).find((s) => /plafon|wall|outdoor|dinding/i.test(s))
  return [m.wifi_standard, m.max_clients ? `${m.max_clients} klien` : null, mount].filter(Boolean).join(' · ')
}

const norm = (s: string) => s.toLowerCase().replace(/[\s-]+/g, '')

/**
 * Cocokkan teks pencarian ke merek/model/seri. Tiap kata harus muncul (urutan bebas), tanpa peduli
 * huruf besar, spasi, atau tanda hubung: "ruijie nbs", "nbs3100", "NBS 3100 24" semuanya cocok.
 */
export function matchesQuery(m: { brand: string; model: string; series?: string | null }, q: string) {
  const hay = norm(`${m.brand} ${m.model} ${m.series ?? ''}`)
  const whole = norm(q)
  if (!whole) return true
  if (hay.includes(whole)) return true
  return q.trim().toLowerCase().split(/\s+/).every((w) => hay.includes(norm(w)))
}

/** Urutkan: merek A–Z lalu model secara alami (ES205 < ES208 < ES2010). */
export function sortModels<T extends { brand: string; model: string }>(list: T[]): T[] {
  return [...list].sort((a, b) => a.brand.localeCompare(b.brand) || a.model.localeCompare(b.model, undefined, { numeric: true }))
}
