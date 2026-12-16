import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Copy, ExternalLink, Pencil, Plus, Search, Trash2, Wifi } from 'lucide-react'
import { EmptyState, PageLoader, tableCls } from '@/components/ui/misc'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { ConfirmDialog, Dialog } from '@/components/ui/dialog'
import { Field, Input, Select, Textarea } from '@/components/ui/input'
import { useAuth } from '@/features/auth/AuthProvider'
import { useApModels, useDeleteApModel, useDevices, useSaveApModel, type ApModel } from '@/features/api'
import { errorMessage } from '@/lib/utils'
import type { TablesInsert } from '@/types/database.types'

type Form = Record<'brand' | 'model' | 'wifi_standard' | 'max_tx_24' | 'max_tx_5' | 'max_tx_6' | 'gain_24' | 'gain_5' | 'gain_6' | 'max_clients' | 'coverage_area_m2' | 'power_max_w' | 'datasheet_url' | 'notes', string>

const toForm = (m?: Partial<ApModel> | null): Form => {
  const s = (v: unknown) => (v == null ? '' : String(v))
  return {
    brand: s(m?.brand), model: s(m?.model), wifi_standard: s(m?.wifi_standard),
    max_tx_24: s(m?.max_tx_24), max_tx_5: s(m?.max_tx_5), max_tx_6: s(m?.max_tx_6),
    gain_24: s(m?.gain_24), gain_5: s(m?.gain_5), gain_6: s(m?.gain_6),
    max_clients: s(m?.max_clients), coverage_area_m2: s(m?.coverage_area_m2), power_max_w: s(m?.power_max_w), datasheet_url: s(m?.datasheet_url), notes: s(m?.notes),
  }
}

function ModelDialog({ model, copyFrom, onClose }: { model?: ApModel | null; copyFrom?: ApModel | null; onClose: () => void }) {
  const save = useSaveApModel()
  const [f, setF] = useState<Form>(toForm(model ?? (copyFrom ? { ...copyFrom, model: `${copyFrom.model} (custom)` } : null)))
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((s) => ({ ...s, [k]: e.target.value }))
  const num = (v: string) => (v.trim() === '' ? null : Number(v))

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const payload: TablesInsert<'ap_models'> = {
      brand: f.brand.trim(), model: f.model.trim(), wifi_standard: f.wifi_standard || null,
      max_tx_24: num(f.max_tx_24), max_tx_5: num(f.max_tx_5), max_tx_6: num(f.max_tx_6),
      gain_24: num(f.gain_24), gain_5: num(f.gain_5), gain_6: num(f.gain_6),
      max_clients: num(f.max_clients), coverage_area_m2: num(f.coverage_area_m2), power_max_w: num(f.power_max_w),
      datasheet_url: f.datasheet_url || null, notes: f.notes || null,
    }
    try {
      await save.mutateAsync({ id: model?.id, ...payload })
      toast.success('Model disimpan')
      onClose()
    } catch (err) {
      const msg = errorMessage(err)
      toast.error(msg.includes('ap_models_unique') ? 'Model dengan merek & nama yang sama sudah ada' : msg)
    }
  }

  const numInput = (k: keyof Form, step = '0.1') => <Input type="number" step={step} value={f[k]} onChange={set(k)} />
  return (
    <Dialog open onClose={onClose} title={model ? 'Edit model AP' : 'Tambah model AP'} description="Isi sesuai datasheet vendor. TX = daya pancar terkonduksi maksimum (tanpa gain antena)." className="max-w-2xl">
      <form onSubmit={submit} className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Field label="Merek"><Input value={f.brand} onChange={set('brand')} required /></Field>
        <Field label="Model"><Input value={f.model} onChange={set('model')} required /></Field>
        <Field label="Standar Wi-Fi"><Input value={f.wifi_standard} onChange={set('wifi_standard')} placeholder="Wi-Fi 6" /></Field>
        <Field label="TX maks 2.4 GHz (dBm)">{numInput('max_tx_24')}</Field>
        <Field label="TX maks 5 GHz (dBm)">{numInput('max_tx_5')}</Field>
        <Field label="TX maks 6 GHz (dBm)">{numInput('max_tx_6')}</Field>
        <Field label="Gain antena 2.4 GHz (dBi)">{numInput('gain_24')}</Field>
        <Field label="Gain antena 5 GHz (dBi)">{numInput('gain_5')}</Field>
        <Field label="Gain antena 6 GHz (dBi)">{numInput('gain_6')}</Field>
        <Field label="Maks. klien">{numInput('max_clients', '1')}</Field>
        <Field label="Area coverage datasheet (m²)">{numInput('coverage_area_m2', '1')}</Field>
        <Field label="Konsumsi daya maks. (W)">{numInput('power_max_w')}</Field>
        <Field label="URL datasheet" className="col-span-2 sm:col-span-3"><Input type="url" value={f.datasheet_url} onChange={set('datasheet_url')} /></Field>
        <Field label="Catatan" className="col-span-2 sm:col-span-3"><Textarea value={f.notes} onChange={set('notes')} /></Field>
        <div className="col-span-2 flex justify-end gap-2 sm:col-span-3">
          <Button type="button" variant="outline" onClick={onClose}>Batal</Button>
          <Button type="submit" disabled={save.isPending}>Simpan</Button>
        </div>
      </form>
    </Dialog>
  )
}

const band = (tx: number | null, gain: number | null) =>
  tx == null && gain == null ? <span className="text-muted-foreground">—</span> : (
    <span className="tabular-nums">
      {tx ?? '?'} dBm <span className="text-muted-foreground">/ {gain ?? '?'} dBi</span>
    </span>
  )

export function ApModelsSection() {
  const { canWrite, isAdmin } = useAuth()
  const models = useApModels()
  const devices = useDevices()
  const del = useDeleteApModel()
  const [editing, setEditing] = useState<{ model?: ApModel | null; copyFrom?: ApModel } | null>(null)
  const [deleting, setDeleting] = useState<ApModel | null>(null)
  const used = (id: string) => devices.data?.filter((d) => d.ap_model_id === id).length ?? 0
  const [q, setQ] = useState('')
  const [brand, setBrand] = useState('')
  const [std, setStd] = useState('')
  const brands = useMemo(() => [...new Set((models.data ?? []).map((m) => m.brand))].sort(), [models.data])
  const stds = useMemo(() => [...new Set((models.data ?? []).map((m) => m.wifi_standard).filter(Boolean) as string[])].sort(), [models.data])
  const rows = useMemo(() => {
    const term = q.trim().toLowerCase()
    return (models.data ?? []).filter(
      (m) =>
        (!brand || m.brand === brand) &&
        (!std || m.wifi_standard === std) &&
        (!term || `${m.brand} ${m.model} ${m.notes ?? ''}`.toLowerCase().includes(term)),
    )
  }, [models.data, q, brand, std])

  return (
    <>
      {models.isLoading ? (
        <PageLoader />
      ) : !models.data?.length ? (
        <EmptyState icon={<Wifi className="size-8" />} title="Katalog kosong" />
      ) : (
        <>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari model / catatan…" className="pl-8" aria-label="Cari model" />
          </div>
          <Select value={brand} onChange={(e) => setBrand(e.target.value)} className="w-auto" aria-label="Filter merek">
            <option value="">Semua merek</option>
            {brands.map((b) => <option key={b} value={b}>{b}</option>)}
          </Select>
          <Select value={std} onChange={(e) => setStd(e.target.value)} className="w-auto" aria-label="Filter standar">
            <option value="">Semua standar</option>
            {stds.map((b) => <option key={b} value={b}>{b}</option>)}
          </Select>
          <span className="text-xs text-muted-foreground">{rows.length} dari {models.data.length} model</span>
          {canWrite && <Button className="ml-auto" onClick={() => setEditing({ model: null })}><Plus /> Tambah model AP</Button>}
        </div>
        <div className={tableCls.wrap}>
          <table className={tableCls.tableActions}>
            <thead>
              <tr>
                <th className={tableCls.th}>Model</th>
                <th className={tableCls.th}>Standar</th>
                <th className={tableCls.th}>2.4 GHz (TX / gain)</th>
                <th className={tableCls.th}>5 GHz (TX / gain)</th>
                <th className={tableCls.th}>6 GHz (TX / gain)</th>
                <th className={tableCls.th}>Maks. klien</th>
                <th className={tableCls.th}>Daya</th>
                <th className={tableCls.th}>Dipakai</th>
                <th className={tableCls.th} />
              </tr>
            </thead>
            <tbody>
              {rows.map((m) => {
                const builtin = m.organization_id == null
                return (
                  <tr key={m.id} className="hover:bg-muted/40">
                    <td className={tableCls.td}>
                      <div className="font-medium">{m.brand} {m.model}</div>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        {builtin ? <Badge tone="blue">Bawaan</Badge> : <Badge>Organisasi</Badge>}
                        {m.datasheet_url && (
                          <a href={m.datasheet_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 hover:text-primary">
                            datasheet <ExternalLink className="size-3" />
                          </a>
                        )}
                      </div>
                      {m.notes && <div className="mt-0.5 max-w-xs whitespace-normal text-xs text-muted-foreground">{m.notes}</div>}
                    </td>
                    <td className={tableCls.td}>{m.wifi_standard ?? '—'}</td>
                    <td className={tableCls.td}>{band(m.max_tx_24, m.gain_24)}</td>
                    <td className={tableCls.td}>{band(m.max_tx_5, m.gain_5)}</td>
                    <td className={tableCls.td}>{band(m.max_tx_6, m.gain_6)}</td>
                    <td className={`${tableCls.td} tabular-nums`}>{m.max_clients ?? '—'}</td>
                    <td className={`${tableCls.td} tabular-nums`}>{m.power_max_w != null ? `${m.power_max_w} W` : <span className="text-muted-foreground" title="Belum diisi — dipakai estimasi per standar Wi-Fi">est.</span>}</td>
                    <td className={`${tableCls.td} tabular-nums`}>{used(m.id)} AP</td>
                    <td className={`${tableCls.td} text-right`}>
                      {canWrite && (
                        <div className="flex justify-end">
                          {builtin ? (
                            <Button size="sm" variant="ghost" title="Salin sebagai model organisasi untuk diubah" onClick={() => setEditing({ copyFrom: m })}>
                              <Copy /> Salin
                            </Button>
                          ) : (
                            <Button size="icon" variant="ghost" aria-label="Edit" onClick={() => setEditing({ model: m })}><Pencil /></Button>
                          )}
                          {!builtin && isAdmin && (
                            <Button size="icon" variant="ghost" className="text-destructive" aria-label="Hapus" onClick={() => setDeleting(m)}><Trash2 /></Button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        </>
      )}
      <p className="mt-3 text-xs text-muted-foreground">
        Model bawaan diisi dari datasheet resmi vendor dan tidak bisa diubah. Klik "Salin" untuk membuat versi organisasi Anda
        (mis. untuk varian regional atau antena eksternal). Kolom "—" berarti vendor tidak mempublikasikan nilainya;
        coverage lalu memakai daya TX radio atau nilai default.
      </p>
      {editing && <ModelDialog model={editing.model} copyFrom={editing.copyFrom} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Hapus model?"
        message={`Model "${deleting?.brand} ${deleting?.model}" akan dihapus. ${deleting ? used(deleting.id) : 0} AP yang memakainya akan kembali ke nilai default.`}
        loading={del.isPending}
        onConfirm={async () => {
          try {
            await del.mutateAsync(deleting!.id)
            toast.success('Model dihapus')
            setDeleting(null)
          } catch (err) {
            toast.error(errorMessage(err))
          }
        }}
      />
    </>
  )
}
