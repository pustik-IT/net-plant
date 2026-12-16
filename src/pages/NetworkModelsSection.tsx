import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Copy, ExternalLink, Network, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { EmptyState, PageLoader, tableCls } from '@/components/ui/misc'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { ConfirmDialog, Dialog } from '@/components/ui/dialog'
import { Field, Input, Select, Textarea } from '@/components/ui/input'
import { useAuth } from '@/features/auth/AuthProvider'
import { useDeleteNetworkModel, useDevices, useNetworkModels, useSaveNetworkModel, type NetworkModel } from '@/features/api'
import { errorMessage } from '@/lib/utils'
import type { TablesInsert } from '@/types/database.types'

const NUM_KEYS = [
  'ports_rj45', 'ports_sfp', 'ports_sfp_plus', 'ports_hs', 'poe_ports', 'poe_budget_w', 'switching_capacity_gbps', 'max_users',
] as const
const TEXT_KEYS = ['brand', 'series', 'model', 'layer', 'rj45_speed', 'form_factor', 'datasheet_url', 'notes'] as const
type Form = Record<(typeof NUM_KEYS)[number] | (typeof TEXT_KEYS)[number] | 'device_type', string>

const FORM_FACTOR_LABEL: Record<string, string> = { desktop: 'Desktop', rack: 'Rack 19"', wall: 'Dinding', outdoor: 'Outdoor' }

function toForm(m?: Partial<NetworkModel> | null): Form {
  const s = (v: unknown) => (v == null ? '' : String(v))
  const f = { device_type: m?.device_type ?? 'switch' } as Form
  for (const k of [...NUM_KEYS, ...TEXT_KEYS]) f[k] = s(m?.[k])
  if (!m) f.rj45_speed = '1G'
  return f
}

function NetworkModelDialog({ model, copyFrom, onClose }: { model?: NetworkModel | null; copyFrom?: NetworkModel | null; onClose: () => void }) {
  const save = useSaveNetworkModel()
  const [f, setF] = useState<Form>(toForm(model ?? (copyFrom ? { ...copyFrom, model: `${copyFrom.model} (custom)` } : null)))
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setF((s) => ({ ...s, [k]: e.target.value }))
  const num = (v: string) => (v.trim() === '' ? null : Number(v))
  const txt = (v: string) => (v.trim() === '' ? null : v.trim())

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const payload: TablesInsert<'network_models'> = {
      device_type: f.device_type as 'switch' | 'router',
      brand: f.brand.trim(),
      model: f.model.trim(),
      series: txt(f.series),
      layer: txt(f.layer),
      rj45_speed: txt(f.rj45_speed),
      form_factor: txt(f.form_factor),
      datasheet_url: txt(f.datasheet_url),
      notes: txt(f.notes),
      ports_rj45: num(f.ports_rj45),
      ports_sfp: num(f.ports_sfp),
      ports_sfp_plus: num(f.ports_sfp_plus),
      ports_hs: num(f.ports_hs),
      poe_ports: num(f.poe_ports),
      poe_budget_w: num(f.poe_budget_w),
      switching_capacity_gbps: num(f.switching_capacity_gbps),
      max_users: num(f.max_users),
    }
    try {
      await save.mutateAsync({ id: model?.id, ...payload })
      toast.success('Model disimpan')
      onClose()
    } catch (err) {
      const msg = errorMessage(err)
      toast.error(msg.includes('network_models_unique') ? 'Model dengan merek & nama yang sama sudah ada' : msg)
    }
  }

  const numInput = (k: keyof Form, step = '1') => <Input type="number" min={0} step={step} value={f[k]} onChange={set(k)} />
  return (
    <Dialog open onClose={onClose} title={model ? 'Edit model switch/router' : 'Tambah model switch/router'} description="Isi sesuai datasheet vendor. Kosongkan nilai yang tidak diketahui." className="max-w-2xl">
      <form onSubmit={submit} className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Field label="Jenis">
          <Select value={f.device_type} onChange={set('device_type')}>
            <option value="switch">Switch</option>
            <option value="router">Router / gateway</option>
          </Select>
        </Field>
        <Field label="Merek"><Input value={f.brand} onChange={set('brand')} required /></Field>
        <Field label="Model"><Input value={f.model} onChange={set('model')} required /></Field>
        <Field label="Seri"><Input value={f.series} onChange={set('series')} placeholder="Omada" /></Field>
        <Field label="Layer / kelas"><Input value={f.layer} onChange={set('layer')} placeholder="L2+ managed" /></Field>
        <Field label="Bentuk">
          <Select value={f.form_factor} onChange={set('form_factor')}>
            <option value="">—</option>
            {Object.entries(FORM_FACTOR_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
        </Field>
        <Field label="Port RJ45">{numInput('ports_rj45')}</Field>
        <Field label="Kecepatan RJ45">
          <Select value={f.rj45_speed} onChange={set('rj45_speed')}>
            <option value="">—</option>
            {['100M', '1G', '2.5G', '5G', '10G'].map((v) => <option key={v} value={v}>{v}</option>)}
          </Select>
        </Field>
        <Field label="Port SFP (1G)">{numInput('ports_sfp')}</Field>
        <Field label="Port SFP+ (10G)">{numInput('ports_sfp_plus')}</Field>
        <Field label="Port SFP28/QSFP+">{numInput('ports_hs')}</Field>
        <Field label="Port PoE out">{numInput('poe_ports')}</Field>
        <Field label="PoE budget (W)">{numInput('poe_budget_w', '0.1')}</Field>
        <Field label="Switching capacity (Gbps)">{numInput('switching_capacity_gbps', '0.1')}</Field>
        <Field label="Maks. pengguna (router)">{numInput('max_users')}</Field>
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

const dash = <span className="text-muted-foreground">—</span>
const n = (v: number | null | undefined) => (v ? v : dash)

export function NetworkModelsSection() {
  const { canWrite, isAdmin } = useAuth()
  const models = useNetworkModels()
  const devices = useDevices()
  const del = useDeleteNetworkModel()
  const [editing, setEditing] = useState<{ model?: NetworkModel | null; copyFrom?: NetworkModel } | null>(null)
  const [deleting, setDeleting] = useState<NetworkModel | null>(null)
  const [q, setQ] = useState('')
  const [brand, setBrand] = useState('')
  const [kind, setKind] = useState('')
  const [poeOnly, setPoeOnly] = useState(false)
  const used = (id: string) => devices.data?.filter((d) => d.network_model_id === id).length ?? 0
  const brands = useMemo(() => [...new Set((models.data ?? []).map((m) => m.brand))].sort(), [models.data])
  const rows = useMemo(() => {
    const term = q.trim().toLowerCase()
    return (models.data ?? []).filter(
      (m) =>
        (!brand || m.brand === brand) &&
        (!kind || m.device_type === kind) &&
        (!poeOnly || (m.poe_ports ?? 0) > 0) &&
        (!term || `${m.brand} ${m.series ?? ''} ${m.model} ${m.layer ?? ''} ${m.notes ?? ''}`.toLowerCase().includes(term)),
    )
  }, [models.data, q, brand, kind, poeOnly])

  if (models.isLoading) return <PageLoader />
  if (!models.data?.length) return <EmptyState icon={<Network className="size-8" />} title="Katalog kosong" />

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari model / seri…" className="pl-8" aria-label="Cari model" />
        </div>
        <Select value={kind} onChange={(e) => setKind(e.target.value)} className="w-auto" aria-label="Filter jenis">
          <option value="">Switch & router</option>
          <option value="switch">Switch</option>
          <option value="router">Router</option>
        </Select>
        <Select value={brand} onChange={(e) => setBrand(e.target.value)} className="w-auto" aria-label="Filter merek">
          <option value="">Semua merek</option>
          {brands.map((b) => <option key={b} value={b}>{b}</option>)}
        </Select>
        <label className="flex items-center gap-1.5 text-sm">
          <input type="checkbox" checked={poeOnly} onChange={(e) => setPoeOnly(e.target.checked)} /> Hanya PoE
        </label>
        <span className="text-xs text-muted-foreground">{rows.length} dari {models.data.length} model</span>
        {canWrite && <Button className="ml-auto" onClick={() => setEditing({ model: null })}><Plus /> Tambah model</Button>}
      </div>
      <div className={tableCls.wrap}>
        <table className={tableCls.tableActions}>
          <thead>
            <tr>
              <th className={tableCls.th}>Model</th>
              <th className={tableCls.th}>Jenis / layer</th>
              <th className={tableCls.th}>RJ45</th>
              <th className={tableCls.th}>SFP / SFP+ / 25G+</th>
              <th className={tableCls.th}>PoE</th>
              <th className={tableCls.th}>Bentuk</th>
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
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      {builtin ? <Badge tone="blue">Bawaan</Badge> : <Badge>Organisasi</Badge>}
                      {m.series && <span>{m.series}</span>}
                      {m.datasheet_url && (
                        <a href={m.datasheet_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 hover:text-primary">
                          datasheet <ExternalLink className="size-3" />
                        </a>
                      )}
                    </div>
                    {m.notes && <div className="mt-0.5 max-w-xs whitespace-normal text-xs text-muted-foreground">{m.notes}</div>}
                  </td>
                  <td className={tableCls.td}>
                    <div>{m.device_type === 'switch' ? 'Switch' : 'Router'}</div>
                    <div className="text-xs text-muted-foreground">{m.layer ?? '—'}</div>
                  </td>
                  <td className={`${tableCls.td} tabular-nums`}>
                    {m.ports_rj45 ? <>{m.ports_rj45}× <span className="text-muted-foreground">{m.rj45_speed}</span></> : dash}
                  </td>
                  <td className={`${tableCls.td} tabular-nums`}>
                    {n(m.ports_sfp)} / {n(m.ports_sfp_plus)} / {n(m.ports_hs)}
                  </td>
                  <td className={`${tableCls.td} tabular-nums`}>
                    {m.poe_ports ? <>{m.poe_ports} port <span className="text-muted-foreground">· {m.poe_budget_w != null ? `${m.poe_budget_w} W` : '? W'}</span></> : dash}
                  </td>
                  <td className={tableCls.td}>{m.form_factor ? FORM_FACTOR_LABEL[m.form_factor] ?? m.form_factor : '—'}</td>
                  <td className={`${tableCls.td} tabular-nums`}>{used(m.id)}</td>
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
      <p className="mt-3 text-xs text-muted-foreground">
        Kolom "—" atau "? W" berarti nilainya tidak dipublikasikan atau belum terverifikasi. Klik "Salin" untuk membuat versi organisasi
        dan melengkapinya.
      </p>
      {editing && <NetworkModelDialog model={editing.model} copyFrom={editing.copyFrom} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Hapus model?"
        message={`Model "${deleting?.brand} ${deleting?.model}" akan dihapus. ${deleting ? used(deleting.id) : 0} perangkat yang memakainya akan dilepas dari katalog.`}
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
