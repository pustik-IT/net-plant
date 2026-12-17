import { fileDate } from '@/lib/exporters'
import { useEffect, useMemo, useState } from 'react'
import QRCode from 'qrcode'
import { toast } from 'sonner'
import { Download, Printer } from 'lucide-react'
import { Dialog } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Field, Input, Select } from '@/components/ui/input'
import { Tabs } from '@/components/ui/misc'
import { useCables, useDevices, useFloors, type Cable, type DeviceWithRelations } from '@/features/api'
import { LABEL_SIZES, buildLabelsPdf, cableLabel, deviceLabel, labelGrid, type LabelItem, type LabelSize } from '@/lib/labels'
import { DEVICE_TYPE_LABEL } from '@/lib/constants'
import { errorMessage } from '@/lib/utils'

type Tab = 'devices' | 'cables'

function Preview({ item }: { item: LabelItem }) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    QRCode.toDataURL(item.qr, { margin: 0, width: 160 }).then(setSrc, () => setSrc(''))
  }, [item.qr])
  return (
    <div className="flex w-full max-w-xs items-center gap-3 rounded border border-dashed bg-white p-2 text-slate-900">
      {src && <img src={src} alt="QR" className="size-16" />}
      <div className="min-w-0 text-xs">
        <div className="truncate text-sm font-bold">{item.title}</div>
        {item.lines.map((l, i) => <div key={i} className="truncate text-slate-600">{l}</div>)}
      </div>
    </div>
  )
}

/**
 * Cetak lembar label QR (PDF A4). Bisa dibuka dengan perangkat/kabel yang sudah dipilih.
 */
export function LabelsDialog({ onClose, deviceIds, cableIds, initialTab }: {
  onClose: () => void
  deviceIds?: string[]
  cableIds?: string[]
  initialTab?: Tab
}) {
  const devicesQ = useDevices()
  const cablesQ = useCables()
  const floorsQ = useFloors()
  const [tab, setTab] = useState<Tab>(initialTab ?? (cableIds?.length && !deviceIds?.length ? 'cables' : 'devices'))
  const [size, setSize] = useState<LabelSize>('medium')
  const [q, setQ] = useState('')
  const [floor, setFloor] = useState('')
  const [selDevices, setSelDevices] = useState<Set<string>>(new Set(deviceIds ?? []))
  const [selCables, setSelCables] = useState<Set<string>>(new Set(cableIds ?? []))
  const [busy, setBusy] = useState(false)

  const deviceName = (id: string | null) => devicesQ.data?.find((d) => d.id === id)?.name ?? '?'
  const term = q.trim().toLowerCase()
  const devices = useMemo(
    () => (devicesQ.data ?? []).filter((d) => (!floor || d.floor_id === floor) && (!term || `${d.name} ${d.brand ?? ''} ${d.model ?? ''} ${d.ip_address ?? ''}`.toLowerCase().includes(term))),
    [devicesQ.data, floor, term],
  )
  const cables = useMemo(
    () => (cablesQ.data ?? []).filter((c) => (!floor || c.floor_id === floor) && (!term || `${c.label ?? ''} ${c.cable_type}`.toLowerCase().includes(term))),
    [cablesQ.data, floor, term],
  )
  const sel = tab === 'devices' ? selDevices : selCables
  const setSel = tab === 'devices' ? setSelDevices : setSelCables
  const visible: { id: string }[] = tab === 'devices' ? devices : cables
  const allChecked = visible.length > 0 && visible.every((x) => sel.has(x.id))

  const items: LabelItem[] = [
    ...(devicesQ.data ?? []).filter((d) => selDevices.has(d.id)).map((d: DeviceWithRelations) => deviceLabel(d)),
    ...(cablesQ.data ?? []).filter((c) => selCables.has(c.id)).map((c: Cable) => cableLabel(c, deviceName)),
  ]
  const { perPage } = labelGrid(size)

  async function download() {
    setBusy(true)
    try {
      const doc = await buildLabelsPdf(items, size)
      doc.save(`label-qr-${fileDate()}.pdf`)
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const toggle = (id: string) => setSel((s) => {
    const n = new Set(s)
    if (n.has(id)) n.delete(id)
    else n.add(id)
    return n
  })

  return (
    <Dialog
      open
      onClose={onClose}
      title="Cetak label QR"
      description="Tempel label di perangkat/kabel. Pindai dengan kamera HP untuk membuka datanya di NetPlant."
      className="max-w-2xl"
      footer={
        <>
          <span className="mr-auto text-xs text-muted-foreground">{items.length} label · {Math.max(1, Math.ceil(items.length / perPage))} halaman A4</span>
          <Button variant="outline" onClick={onClose}>Tutup</Button>
          <Button disabled={!items.length || busy} onClick={download}><Download /> Unduh PDF</Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <Tabs<Tab>
            value={tab}
            onChange={setTab}
            items={[
              { value: 'devices', label: `Perangkat (${selDevices.size})` },
              { value: 'cables', label: `Kabel (${selCables.size})` },
            ]}
          />
          <Field label="Ukuran label" className="ml-auto">
            <Select value={size} onChange={(e) => setSize(e.target.value as LabelSize)}>
              {(Object.keys(LABEL_SIZES) as LabelSize[]).map((s) => <option key={s} value={s}>{LABEL_SIZES[s].label} ({labelGrid(s).perPage}/hal)</option>)}
            </Select>
          </Field>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari…" aria-label="Cari" />
          <Select value={floor} onChange={(e) => setFloor(e.target.value)} aria-label="Lantai">
            <option value="">Semua lantai</option>
            {floorsQ.data?.map((f) => <option key={f.id} value={f.id}>{f.buildings?.name} · {f.name}</option>)}
          </Select>
        </div>
        <div className="max-h-64 overflow-y-auto rounded-lg border">
          <label className="flex items-center gap-2 border-b bg-muted/50 px-3 py-1.5 text-xs font-medium">
            <input type="checkbox" checked={allChecked} onChange={() => setSel((s) => {
              const n = new Set(s)
              visible.forEach((x) => (allChecked ? n.delete(x.id) : n.add(x.id)))
              return n
            })} />
            Pilih semua yang tampil ({visible.length})
          </label>
          {tab === 'devices'
            ? devices.map((d) => (
              <label key={d.id} className="flex items-center gap-2 border-b px-3 py-1.5 text-sm last:border-0 hover:bg-muted/40">
                <input type="checkbox" checked={selDevices.has(d.id)} onChange={() => toggle(d.id)} />
                <span className="font-medium">{d.name}</span>
                <span className="truncate text-xs text-muted-foreground">{DEVICE_TYPE_LABEL[d.type]}{d.floors ? ` · ${d.floors.name}` : ''}</span>
              </label>
            ))
            : cables.map((c) => (
              <label key={c.id} className="flex items-center gap-2 border-b px-3 py-1.5 text-sm last:border-0 hover:bg-muted/40">
                <input type="checkbox" checked={selCables.has(c.id)} onChange={() => toggle(c.id)} />
                <span className="font-medium">{c.label || 'tanpa label'}</span>
                <span className="truncate text-xs text-muted-foreground">{deviceName(c.from_device_id)} → {deviceName(c.to_device_id)} · {c.cable_type}</span>
              </label>
            ))}
          {!visible.length && <p className="px-3 py-2 text-sm text-muted-foreground">Tidak ada data.</p>}
        </div>
        {items[0] && (
          <div>
            <div className="mb-1 flex items-center gap-1 text-xs text-muted-foreground"><Printer className="size-3.5" /> Contoh label (cetak 100%, tanpa "fit to page")</div>
            <Preview item={items[0]} />
          </div>
        )}
      </div>
    </Dialog>
  )
}
