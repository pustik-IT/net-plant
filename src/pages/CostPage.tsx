import { Fragment, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { AlertTriangle, Calculator, FileSpreadsheet, FileText, Pencil, Plus, Trash2 } from 'lucide-react'
import { PageContainer } from '@/components/layout/AppLayout'
import { EmptyState, PageHeader, PageLoader, tableCls } from '@/components/ui/misc'
import { Button } from '@/components/ui/button'
import { ConfirmDialog, Dialog } from '@/components/ui/dialog'
import { Field, Input, Select, Textarea } from '@/components/ui/input'
import { useAuth } from '@/features/auth/AuthProvider'
import {
  useBuildings, useCables, useDeletePriceItem, useDevices, useFloors, usePriceItems, useSavePriceItem, type PriceItemRow,
} from '@/features/api'
import { buildBom, CATEGORY_LABEL, EXTRA_PREFIX, formatIdr, formatNum, type BomCategory, type BomLine } from '@/lib/bom'
import { exportBomPdf, exportBomXlsx } from '@/lib/exporters'
import { cn, errorMessage } from '@/lib/utils'

const CATS: BomCategory[] = ['device', 'cable', 'accessory', 'extra']
const SETTINGS_KEY = 'netplant.bom.settings'

function loadSettings(): { slack: number; tax: number } {
  try {
    const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}')
    return { slack: Number.isFinite(s.slack) ? s.slack : 10, tax: Number.isFinite(s.tax) ? s.tax : 11 }
  } catch {
    return { slack: 10, tax: 11 }
  }
}

// ---------------- Sel harga satuan (bisa diedit langsung) ----------------
function PriceCell({ line, canWrite }: { line: BomLine; canWrite: boolean }) {
  const save = useSavePriceItem()
  const initial = line.unitPrice != null ? formatNum(line.unitPrice) : ''
  const [v, setV] = useState(initial)
  useEffect(() => setV(initial), [initial])

  if (!canWrite) return <span className={cn(line.unitPrice == null && 'text-muted-foreground')}>{line.unitPrice != null ? formatIdr(line.unitPrice) : '—'}</span>

  async function commit() {
    const raw = v.replace(/[^\d.,]/g, '').replace(/\./g, '').replace(',', '.')
    if (raw === '' && initial === '') return
    const n = Number(raw)
    if (!Number.isFinite(n) || n < 0) {
      toast.error('Harga tidak valid')
      setV(initial)
      return
    }
    if (line.unitPrice != null && n === line.unitPrice) {
      setV(initial)
      return
    }
    try {
      await save.mutateAsync({ id: line.priceId, item_key: line.key, label: line.label, unit: line.unit, unit_price: n })
    } catch (err) {
      toast.error(errorMessage(err))
      setV(initial)
    }
  }

  return (
    <div className="flex items-center justify-end gap-1">
      <span className="text-xs text-muted-foreground">Rp</span>
      <Input
        inputMode="numeric"
        value={v}
        placeholder="isi harga"
        onChange={(e) => setV(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        className={cn('h-8 w-32 text-right tabular-nums', line.unitPrice == null && 'border-amber-400 bg-amber-50 dark:bg-amber-950/30')}
        aria-label={`Harga satuan ${line.label}`}
      />
    </div>
  )
}

// ---------------- Dialog item tambahan ----------------
function ExtraDialog({ item, onClose }: { item: PriceItemRow | null; onClose: () => void }) {
  const save = useSavePriceItem()
  const [f, setF] = useState({
    label: item?.label ?? '',
    unit: item?.unit ?? 'unit',
    quantity: item?.quantity != null ? String(item.quantity) : '1',
    unit_price: item ? String(item.unit_price) : '',
    notes: item?.notes ?? '',
  })
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((s) => ({ ...s, [k]: e.target.value }))
  const qty = Number(f.quantity)
  const price = Number(f.unit_price)
  const valid = f.label.trim() && f.unit.trim() && Number.isFinite(qty) && qty >= 0 && f.unit_price !== '' && Number.isFinite(price) && price >= 0

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!valid) return
    try {
      await save.mutateAsync({
        id: item?.id,
        item_key: item?.item_key ?? `${EXTRA_PREFIX}${crypto.randomUUID()}`,
        label: f.label.trim(),
        unit: f.unit.trim(),
        quantity: qty,
        unit_price: price,
        notes: f.notes.trim() || null,
      })
      toast.success('Item disimpan')
      onClose()
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <Dialog open onClose={onClose} title={item ? 'Edit item' : 'Tambah item lain'} description="Mis. jasa instalasi per titik, ducting, tray kabel, faceplate, rak tambahan.">
      <form onSubmit={submit} className="grid grid-cols-2 gap-3">
        <Field label="Nama item" className="col-span-2"><Input value={f.label} onChange={set('label')} placeholder="Jasa instalasi per titik" required /></Field>
        <Field label="Jumlah"><Input type="number" min={0} step="any" value={f.quantity} onChange={set('quantity')} required /></Field>
        <Field label="Satuan"><Input value={f.unit} onChange={set('unit')} placeholder="titik" required /></Field>
        <Field label="Harga satuan (Rp)" className="col-span-2">
          <Input type="number" min={0} step="any" value={f.unit_price} onChange={set('unit_price')} required />
          {valid && <p className="mt-1 text-xs text-muted-foreground">Subtotal {formatIdr(qty * price)}</p>}
        </Field>
        <Field label="Catatan" className="col-span-2"><Textarea value={f.notes} onChange={set('notes')} /></Field>
        <div className="col-span-2 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Batal</Button>
          <Button type="submit" disabled={!valid || save.isPending}>Simpan</Button>
        </div>
      </form>
    </Dialog>
  )
}

// ---------------- Halaman ----------------
export default function CostPage() {
  const { canWrite, organization } = useAuth()
  const buildings = useBuildings()
  const floors = useFloors()
  const devices = useDevices()
  const cables = useCables()
  const prices = usePriceItems()
  const del = useDeletePriceItem()

  const [scope, setScope] = useState('all')
  const [{ slack, tax }, setSettings] = useState(loadSettings)
  const [editing, setEditing] = useState<PriceItemRow | null | 'new'>(null)
  const [deleting, setDeleting] = useState<PriceItemRow | null>(null)

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({ slack, tax }))
    } catch {
      /* penyimpanan lokal tidak tersedia */
    }
  }, [slack, tax])

  const floorList = useMemo(() => floors.data ?? [], [floors.data])
  const scopeLabel = useMemo(() => {
    if (scope === 'all') return 'Semua gedung'
    const [kind, id] = scope.split(':')
    if (kind === 'b') return buildings.data?.find((b) => b.id === id)?.name ?? 'Gedung'
    const f = floorList.find((x) => x.id === id)
    return f ? `${f.buildings?.name ?? ''} - ${f.name}` : 'Lantai'
  }, [scope, buildings.data, floorList])

  const bom = useMemo(() => {
    const [kind, id] = scope.split(':')
    const floorIds =
      kind === 'b' ? new Set(floorList.filter((f) => f.building_id === id).map((f) => f.id)) : kind === 'f' ? new Set([id]) : null
    const inScope = (floorId: string | null) => !floorIds || (floorId != null && floorIds.has(floorId))
    return buildBom(
      (devices.data ?? []).filter((d) => inScope(d.floor_id)),
      (cables.data ?? []).filter((c) => inScope(c.floor_id)),
      prices.data ?? [],
      { slackPct: slack, taxPct: tax },
    )
  }, [scope, floorList, devices.data, cables.data, prices.data, slack, tax])

  const priceById = useMemo(() => new Map((prices.data ?? []).map((p) => [p.id, p])), [prices.data])

  if (devices.isLoading || cables.isLoading || prices.isLoading || floors.isLoading) return <PageLoader />

  const meta = { scope: scopeLabel, slackPct: slack, taxPct: tax, orgName: organization?.name }
  const empty = bom.lines.length === 0

  return (
    <PageContainer>
      <PageHeader
        title="Estimasi Biaya"
        description="Bill of materials otomatis dari inventaris & jalur kabel. Isi harga satuan sekali, dipakai ulang untuk semua gedung."
        actions={
          <>
            <Button variant="outline" disabled={empty} onClick={() => exportBomXlsx(bom, meta).catch((e) => toast.error(errorMessage(e)))}>
              <FileSpreadsheet /> Excel
            </Button>
            <Button variant="outline" disabled={empty} onClick={() => exportBomPdf(bom, meta).catch((e) => toast.error(errorMessage(e)))}>
              <FileText /> PDF
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Field label="Cakupan" className="min-w-64">
          <Select value={scope} onChange={(e) => setScope(e.target.value)}>
            <option value="all">Semua gedung (termasuk belum ditempatkan)</option>
            {(buildings.data ?? []).map((b) => (
              <optgroup key={b.id} label={b.name}>
                <option value={`b:${b.id}`}>{b.name} — semua lantai</option>
                {floorList.filter((f) => f.building_id === b.id).map((f) => (
                  <option key={f.id} value={`f:${f.id}`}>{f.name}</option>
                ))}
              </optgroup>
            ))}
          </Select>
        </Field>
        <Field label="Cadangan kabel & konektor (%)" className="w-52">
          <Input type="number" min={0} max={100} value={slack} onChange={(e) => setSettings((s) => ({ ...s, slack: Math.max(0, Number(e.target.value) || 0) }))} />
        </Field>
        <Field label="PPN (%)" className="w-28">
          <Input type="number" min={0} max={100} step="any" value={tax} onChange={(e) => setSettings((s) => ({ ...s, tax: Math.max(0, Number(e.target.value) || 0) }))} />
        </Field>
        {canWrite && (
          <Button variant="outline" className="ml-auto" onClick={() => setEditing('new')}>
            <Plus /> Item lain / jasa
          </Button>
        )}
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
        {CATS.map((c) => (
          <div key={c} className="rounded-xl border bg-card p-3">
            <p className="text-xs text-muted-foreground">{CATEGORY_LABEL[c]}</p>
            <p className="mt-1 text-lg font-semibold tabular-nums">{formatIdr(bom.byCategory[c])}</p>
          </div>
        ))}
        <div className="col-span-2 rounded-xl border border-primary/40 bg-primary/5 p-3 md:col-span-1">
          <p className="text-xs text-muted-foreground">Total + PPN {formatNum(tax)}%</p>
          <p className="mt-1 text-lg font-semibold tabular-nums text-primary">{formatIdr(bom.total)}</p>
        </div>
      </div>

      {(bom.missingPrice > 0 || bom.missingLength > 0) && (
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <div>
            {bom.missingPrice > 0 && <p>{bom.missingPrice} item belum punya harga (kolom kuning) — subtotalnya dihitung 0.</p>}
            {bom.missingLength > 0 && <p>{bom.missingLength} jalur kabel belum punya panjang (belum digambar di denah atau skala belum diatur) dan tidak ikut terhitung.</p>}
          </div>
        </div>
      )}

      {empty ? (
        <EmptyState icon={<Calculator className="size-8" />} title="Belum ada yang dihitung" description="Tambahkan perangkat dan gambar jalur kabel di denah; daftar material akan tersusun otomatis di sini." />
      ) : (
        <div className={tableCls.wrap}>
          <table className={tableCls.table}>
            <thead>
              <tr>
                <th className={tableCls.th}>Item</th>
                <th className={cn(tableCls.th, 'text-right')}>Jumlah</th>
                <th className={cn(tableCls.th, 'text-right')}>Harga satuan</th>
                <th className={cn(tableCls.th, 'text-right')}>Subtotal</th>
                <th className={tableCls.th} />
              </tr>
            </thead>
            <tbody>
              {CATS.map((c) => {
                const rows = bom.lines.filter((l) => l.category === c)
                if (!rows.length) return null
                return (
                  <Fragment key={c}>
                    <tr>
                      <td colSpan={5} className="border-b bg-muted/30 px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {CATEGORY_LABEL[c]}
                      </td>
                    </tr>
                    {rows.map((l) => {
                      const extra = c === 'extra' && l.priceId ? priceById.get(l.priceId) : undefined
                      return (
                        <tr key={l.key}>
                          <td className={cn(tableCls.td, 'whitespace-normal')}>
                            <p className="font-medium">{l.label}</p>
                            {l.detail && <p className="text-xs text-muted-foreground">{l.detail}</p>}
                          </td>
                          <td className={cn(tableCls.td, 'text-right tabular-nums')}>{formatNum(l.qty)} {l.unit}</td>
                          <td className={cn(tableCls.td, 'text-right tabular-nums')}>
                            {extra ? formatIdr(l.unitPrice ?? 0) : <PriceCell line={l} canWrite={canWrite} />}
                          </td>
                          <td className={cn(tableCls.td, 'text-right font-medium tabular-nums', l.unitPrice == null && 'text-muted-foreground')}>
                            {formatIdr(l.subtotal)}
                          </td>
                          <td className={cn(tableCls.td, 'w-20 text-right')}>
                            {extra && canWrite && (
                              <>
                                <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setEditing(extra)} aria-label="Edit"><Pencil /></Button>
                                <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" onClick={() => setDeleting(extra)} aria-label="Hapus"><Trash2 /></Button>
                              </>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </Fragment>
                )
              })}
            </tbody>
            <tfoot className="text-sm">
              <tr>
                <td colSpan={3} className="px-3 py-2 text-right text-muted-foreground">Subtotal</td>
                <td className="px-3 py-2 text-right tabular-nums">{formatIdr(bom.subtotal)}</td>
                <td />
              </tr>
              <tr>
                <td colSpan={3} className="px-3 py-1 text-right text-muted-foreground">PPN {formatNum(tax)}%</td>
                <td className="px-3 py-1 text-right tabular-nums">{formatIdr(bom.tax)}</td>
                <td />
              </tr>
              <tr>
                <td colSpan={3} className="px-3 py-2 text-right font-semibold">Total</td>
                <td className="px-3 py-2 text-right text-base font-semibold tabular-nums">{formatIdr(bom.total)}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      <p className="mt-3 text-xs text-muted-foreground">
        Harga disimpan per item (model perangkat, tipe kabel, konektor) untuk seluruh organisasi. Kabel dihitung dari panjang jalur di denah ditambah cadangan; konektor 2 per jalur. Ini estimasi internal, bukan penawaran vendor.
      </p>

      {editing && <ExtraDialog item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Hapus item?"
        message={`"${deleting?.label}" akan dihapus dari estimasi.`}
        loading={del.isPending}
        onConfirm={async () => {
          if (!deleting) return
          try {
            await del.mutateAsync(deleting.id)
            setDeleting(null)
          } catch (err) {
            toast.error(errorMessage(err))
          }
        }}
      />
    </PageContainer>
  )
}
