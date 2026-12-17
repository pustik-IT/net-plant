import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Search } from 'lucide-react'
import { useApModels, useNetworkModels } from '@/features/api'
import { apSummary, matchesQuery, netSummary, sortModels } from '@/lib/catalogPick'
import { cn } from '@/lib/utils'
import type { Enums } from '@/types/database.types'

export const CATALOG_TYPES: Enums<'device_type'>[] = ['switch', 'router', 'access_point']

type Item = { id: string; brand: string; model: string; summary: string; poe: boolean; own: boolean }

/**
 * Daftar model katalog untuk perangkat baru di denah. Klik untuk memilih lalu klik/ketuk di denah,
 * atau seret item langsung ke denah.
 */
export function CatalogPicker({
  type,
  selectedId,
  onPick,
}: {
  type: Enums<'device_type'>
  selectedId: string | null
  onPick: (id: string | null) => void
}) {
  const ap = useApModels()
  const net = useNetworkModels()
  const [q, setQ] = useState('')
  const [brand, setBrand] = useState('')
  const [poeOnly, setPoeOnly] = useState(false)

  const items: Item[] = useMemo(() => {
    if (type === 'access_point')
      return sortModels(ap.data ?? []).map((m) => ({ id: m.id, brand: m.brand, model: m.model, summary: apSummary(m), poe: false, own: !!m.organization_id }))
    return sortModels((net.data ?? []).filter((m) => m.device_type === type)).map((m) => ({
      id: m.id, brand: m.brand, model: m.model, summary: netSummary(m), poe: (m.poe_ports ?? 0) > 0, own: !!m.organization_id,
    }))
  }, [type, ap.data, net.data])

  const brands = useMemo(() => [...new Set(items.map((i) => i.brand))].sort(), [items])
  const shown = items.filter((i) => (!brand || i.brand === brand) && (!poeOnly || i.poe) && matchesQuery(i, q))
  const loading = type === 'access_point' ? ap.isLoading : net.isLoading

  return (
    <div className="mt-2 rounded-md border bg-background p-2">
      <p className="mb-1.5 text-xs font-medium">Model dari katalog</p>
      <div className="relative mb-1.5">
        <Search className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Cari model, mis. NBS3100"
          className="h-8 w-full rounded-md border bg-card pl-7 pr-2 text-xs outline-none focus:ring-2 focus:ring-ring"
          aria-label="Cari model katalog"
        />
      </div>
      <div className="mb-1.5 flex gap-1.5">
        <select value={brand} onChange={(e) => setBrand(e.target.value)} className="h-7 min-w-0 flex-1 rounded-md border bg-card px-1.5 text-xs" aria-label="Merek">
          <option value="">Semua merek ({items.length})</option>
          {brands.map((b) => (
            <option key={b} value={b}>{b} ({items.filter((i) => i.brand === b).length})</option>
          ))}
        </select>
        {type !== 'access_point' && (
          <label className="flex shrink-0 items-center gap-1 text-xs">
            <input type="checkbox" checked={poeOnly} onChange={(e) => setPoeOnly(e.target.checked)} /> PoE
          </label>
        )}
      </div>

      <div className="flex max-h-72 flex-col gap-1 overflow-y-auto pr-0.5">
        <button
          onClick={() => onPick(null)}
          className={cn('rounded border px-2 py-1 text-left text-xs', selectedId === null ? 'border-primary bg-accent' : 'hover:bg-muted')}
        >
          <span className="font-medium">Generik</span> <span className="text-muted-foreground">— tanpa model</span>
        </button>
        {loading && <p className="px-1 py-2 text-xs text-muted-foreground">Memuat katalog…</p>}
        {!loading && shown.length === 0 && <p className="px-1 py-2 text-xs text-muted-foreground">Tidak ada model yang cocok.</p>}
        {shown.map((m) => (
          <button
            key={m.id}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData('application/x-device-type', type)
              e.dataTransfer.setData('application/x-device-model', m.id)
            }}
            onClick={() => onPick(m.id)}
            title="Klik lalu klik di denah, atau seret ke denah"
            className={cn('rounded border px-2 py-1 text-left text-xs', selectedId === m.id ? 'border-primary bg-accent' : 'hover:bg-muted')}
          >
            <span className="block [overflow-wrap:anywhere]">
              <span className="text-muted-foreground">{m.brand}</span> <span className="font-medium">{m.model}</span>
              {m.own && <span className="ml-1 rounded bg-primary/10 px-1 text-[10px] text-primary">org</span>}
            </span>
            {m.summary && <span className="block text-[11px] leading-snug text-muted-foreground">{m.summary}</span>}
          </button>
        ))}
      </div>
      <p className="mt-1.5 text-[11px] text-muted-foreground">
        {shown.length} model · model belum ada? <Link to="/models" className="underline">Tambah di katalog</Link>
      </p>
    </div>
  )
}
