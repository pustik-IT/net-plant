// Estimasi biaya / Bill of Materials (BOM).
// Jumlah dihitung dari data (perangkat per model, panjang kabel per tipe, konektor),
// harga diambil dari daftar harga organisasi (tabel price_items) berdasarkan item_key.
import type { Enums } from '@/types/database.types'
import { DEVICE_TYPE_LABEL } from './constants'

export type BomCategory = 'device' | 'cable' | 'accessory' | 'extra'

export const CATEGORY_LABEL: Record<BomCategory, string> = {
  device: 'Perangkat',
  cable: 'Kabel',
  accessory: 'Aksesori & konektor',
  extra: 'Item lain / jasa',
}

export interface BomDevice {
  type: Enums<'device_type'>
  brand: string | null
  model: string | null
}

export interface BomCable {
  cable_type: Enums<'cable_type'>
  length_m: number | null
}

export interface PriceItem {
  id?: string
  item_key: string
  label: string
  unit: string
  unit_price: number
  quantity: number | null
  notes?: string | null
}

export interface BomLine {
  key: string
  category: BomCategory
  label: string
  /** keterangan kecil di bawah nama (tipe perangkat, panjang terukur, dsb.) */
  detail?: string
  unit: string
  qty: number
  unitPrice: number | null
  subtotal: number
  priceId?: string
}

export interface BomOptions {
  /** cadangan kabel & konektor, persen (default 10) */
  slackPct?: number
  /** pajak (PPN) persen, dihitung dari subtotal (default 0) */
  taxPct?: number
}

export interface BomResult {
  lines: BomLine[]
  subtotal: number
  byCategory: Record<BomCategory, number>
  tax: number
  total: number
  /** baris yang belum punya harga */
  missingPrice: number
  /** kabel tanpa panjang (belum digambar / skala belum diatur) */
  missingLength: number
}

const norm = (s: string | null | undefined) => (s ?? '').trim().replace(/\s+/g, ' ').toLowerCase()

export function deviceKey(d: BomDevice) {
  return `dev:${d.type}:${norm(d.brand)}|${norm(d.model)}`
}

export const cableKey = (t: Enums<'cable_type'>) => `cable:${t}`
export const isFiber = (t: Enums<'cable_type'>) => t.startsWith('Fiber')
export const RJ45_KEY = 'acc:rj45'
export const FIBER_CONN_KEY = 'acc:fiber-connector'
export const EXTRA_PREFIX = 'extra:'

const TYPE_ORDER: Enums<'device_type'>[] = ['router', 'switch', 'access_point', 'patch_panel', 'rack', 'lan_port', 'other']
const CABLE_ORDER: Enums<'cable_type'>[] = ['Cat5e', 'Cat6', 'Cat6A', 'Fiber SM', 'Fiber MM']

export function withSlack(n: number, slackPct: number) {
  if (n <= 0) return 0
  return Math.ceil(n * (1 + Math.max(0, slackPct) / 100) - 1e-9)
}

export function buildBom(devices: BomDevice[], cables: BomCable[], prices: PriceItem[], opts: BomOptions = {}): BomResult {
  const slack = opts.slackPct ?? 10
  const taxPct = opts.taxPct ?? 0
  const priceBy = new Map(prices.map((p) => [p.item_key, p]))
  const lines: BomLine[] = []

  const line = (l: Omit<BomLine, 'unitPrice' | 'subtotal' | 'priceId'>) => {
    const p = priceBy.get(l.key)
    const unitPrice = p ? Number(p.unit_price) : null
    lines.push({ ...l, unitPrice, subtotal: unitPrice != null ? unitPrice * l.qty : 0, priceId: p?.id })
  }

  // ---- perangkat per tipe + merek/model ----
  const devGroups = new Map<string, { d: BomDevice; n: number }>()
  for (const d of devices) {
    const k = deviceKey(d)
    const g = devGroups.get(k)
    if (g) g.n++
    else devGroups.set(k, { d, n: 1 })
  }
  const devSorted = [...devGroups.entries()].sort(([, a], [, b]) => {
    const t = TYPE_ORDER.indexOf(a.d.type) - TYPE_ORDER.indexOf(b.d.type)
    return t || `${a.d.brand} ${a.d.model}`.localeCompare(`${b.d.brand} ${b.d.model}`)
  })
  for (const [key, { d, n }] of devSorted) {
    const name = [d.brand?.trim(), d.model?.trim()].filter(Boolean).join(' ')
    line({
      key,
      category: 'device',
      label: name || `${DEVICE_TYPE_LABEL[d.type]} (model belum diisi)`,
      detail: DEVICE_TYPE_LABEL[d.type],
      unit: 'unit',
      qty: n,
    })
  }

  // ---- kabel per tipe (meter, + cadangan) ----
  let missingLength = 0
  const lenBy = new Map<Enums<'cable_type'>, { m: number; n: number }>()
  for (const c of cables) {
    const g = lenBy.get(c.cable_type) ?? { m: 0, n: 0 }
    g.n++
    if (c.length_m != null && c.length_m > 0) g.m += Number(c.length_m)
    else missingLength++
    lenBy.set(c.cable_type, g)
  }
  for (const t of CABLE_ORDER) {
    const g = lenBy.get(t)
    if (!g) continue
    line({
      key: cableKey(t),
      category: 'cable',
      label: `Kabel ${t}`,
      detail: `${g.n} jalur · terukur ${g.m.toFixed(1)} m + cadangan ${slack}%`,
      unit: 'm',
      qty: withSlack(g.m, slack),
    })
  }

  // ---- konektor: 2 per jalur kabel ----
  let copper = 0
  let fiber = 0
  for (const [t, g] of lenBy) {
    if (isFiber(t)) fiber += g.n
    else copper += g.n
  }
  if (copper)
    line({ key: RJ45_KEY, category: 'accessory', label: 'Konektor RJ45', detail: `2 × ${copper} jalur tembaga + cadangan ${slack}%`, unit: 'pcs', qty: withSlack(copper * 2, slack) })
  if (fiber)
    line({ key: FIBER_CONN_KEY, category: 'accessory', label: 'Konektor / pigtail fiber', detail: `2 × ${fiber} jalur fiber + cadangan ${slack}%`, unit: 'pcs', qty: withSlack(fiber * 2, slack) })

  // ---- item tambahan manual (jasa, ducting, dll.) ----
  for (const p of prices) {
    if (!p.item_key.startsWith(EXTRA_PREFIX) || p.quantity == null) continue
    const qty = Number(p.quantity)
    lines.push({
      key: p.item_key, category: 'extra', label: p.label, detail: p.notes ?? undefined, unit: p.unit, qty,
      unitPrice: Number(p.unit_price), subtotal: Number(p.unit_price) * qty, priceId: p.id,
    })
  }

  const byCategory: Record<BomCategory, number> = { device: 0, cable: 0, accessory: 0, extra: 0 }
  for (const l of lines) byCategory[l.category] += l.subtotal
  const subtotal = lines.reduce((s, l) => s + l.subtotal, 0)
  const tax = Math.round((subtotal * Math.max(0, taxPct)) / 100)
  return {
    lines,
    subtotal,
    byCategory,
    tax,
    total: subtotal + tax,
    missingPrice: lines.filter((l) => l.unitPrice == null).length,
    missingLength,
  }
}

export function formatIdr(n: number) {
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n)
}

/** Angka tanpa simbol mata uang, untuk PDF (font standar jsPDF hanya WinAnsi). */
export function formatNum(n: number) {
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(n)
}
