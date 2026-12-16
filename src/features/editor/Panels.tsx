import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { MapPinOff, QrCode, Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Dialog } from '@/components/ui/dialog'
import { Field, Input, Select, Textarea } from '@/components/ui/input'
import { Tabs } from '@/components/ui/misc'
import { useAuth } from '@/features/auth/AuthProvider'
import { useCables, useDevices, usePorts, useSaveCable, useSaveRoom, type Wall, type Cable, type DeviceWithRelations, type Room } from '@/features/api'
import { DeviceForm } from '@/features/devices/DeviceForm'
import { RadioEditor } from '@/features/devices/RadioEditor'
import { DevicePhoto } from '@/features/devices/DevicePhoto'
import { PortsTab } from '@/features/devices/PortsTab'
import { CoverageInfo } from '@/features/coverage/CoverageInfo'
import { useModelMap } from '@/features/coverage/useCoverage'
import type { Environment } from '@/lib/coverage'
import { CABLE_COLOR, DEVICE_TYPE_LABEL, ROOM_TYPE_COLOR, ROOM_TYPE_LABEL, STATUS_LABEL, STATUS_TONE } from '@/lib/constants'
import { pxToMeters, polylineLength, toPoints, type Point } from '@/lib/geometry'
import { Constants, type Enums } from '@/types/database.types'
import { errorMessage } from '@/lib/utils'
import { naturalCompare, portCapacity, portLinks } from '@/lib/ports'
import { MATERIALS, isMaterial, type Material } from '@/lib/walls'
import { LabelsDialog } from '@/features/labels/LabelsDialog'
import type { FloorActions } from './actions'

function PanelShell({ title, subtitle, onClose, children }: { title: string; subtitle?: React.ReactNode; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-start justify-between gap-2 border-b p-4">
        <div className="min-w-0">
          <h3 className="truncate font-semibold">{title}</h3>
          {subtitle && <div className="mt-1 text-xs text-muted-foreground">{subtitle}</div>}
        </div>
        <button onClick={onClose} className="rounded p-1 hover:bg-muted" aria-label="Tutup panel">
          <X className="size-4" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-4">{children}</div>
    </div>
  )
}

// ---------------- Perangkat ----------------
export function DevicePanel({ device, actions, conflictedRadioIds, environment, onClose }: { device: DeviceWithRelations; actions: FloorActions; conflictedRadioIds: Set<string>; environment: Environment; onClose: () => void }) {
  const { canWrite, isAdmin } = useAuth()
  const isAp = device.type === 'access_point'
  const [tab, setTab] = useState<'detail' | 'radio' | 'coverage' | 'port' | 'foto'>(isAp ? 'radio' : 'detail')
  const model = useModelMap().get(device.ap_model_id ?? '')
  useEffect(() => setTab(device.type === 'access_point' ? 'radio' : 'detail'), [device.id, device.type])

  return (
    <PanelShell
      title={device.name}
      onClose={onClose}
      subtitle={
        <span className="flex flex-wrap items-center gap-1.5">
          {DEVICE_TYPE_LABEL[device.type]}
          <Badge tone={STATUS_TONE[device.status]}>{STATUS_LABEL[device.status]}</Badge>
          {device.rooms?.name && <span>· {device.rooms.name}</span>}
        </span>
      }
    >
      <div className="mb-4">
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            ...(isAp ? [{ value: 'radio' as const, label: 'Channel' }, { value: 'coverage' as const, label: 'Coverage' }] : []),
            { value: 'detail' as const, label: 'Detail' },
            { value: 'port' as const, label: 'Port' },
            { value: 'foto' as const, label: 'Foto' },
          ]}
        />
      </div>
      {tab === 'detail' && <DeviceForm device={device} compact />}
      {tab === 'radio' && <RadioEditor deviceId={device.id} radios={device.ap_radios} conflicted={conflictedRadioIds} model={model} />}
      {tab === 'coverage' && <CoverageInfo device={device} model={model} environment={environment} />}
      {tab === 'port' && <PortsTab device={device} />}
      {tab === 'foto' && <DevicePhoto device={device} />}
      {canWrite && (
        <div className="mt-6 flex flex-wrap gap-2 border-t pt-4">
          <Button size="sm" variant="outline" onClick={() => actions.unplaceDevice(device)}>
            <MapPinOff /> Lepas dari denah
          </Button>
          {isAdmin && (
            <Button size="sm" variant="ghost" className="text-destructive" onClick={() => actions.deleteDevice(device)}>
              <Trash2 /> Hapus perangkat
            </Button>
          )}
        </div>
      )}
    </PanelShell>
  )
}

// ---------------- Kabel ----------------
type CableValues = {
  cable_type: Enums<'cable_type'>
  label: string
  from_device_id: string
  to_device_id: string
  from_port: string
  to_port: string
  from_port_id: string
  to_port_id: string
  color: string
  notes: string
}

function PortPicker({ deviceId, portId, text, cableId, onChange, placeholder }: {
  deviceId: string; portId: string; text: string; cableId?: string
  onChange: (p: { id: string; text: string }) => void; placeholder: string
}) {
  const ports = usePorts()
  const cables = useCables()
  const list = (ports.data ?? []).filter((p) => p.device_id === deviceId).sort((a, b) => a.position - b.position || naturalCompare(a.name, b.name))
  const links = portLinks((cables.data ?? []).filter((c) => c.id !== cableId))
  const devices = useDevices()
  const cap = portCapacity(devices.data?.find((d) => d.id === deviceId)?.type ?? 'other')
  if (!deviceId || !list.length) return <Input value={text} onChange={(e) => onChange({ id: '', text: e.target.value })} placeholder={placeholder} />
  return (
    <Select value={portId} onChange={(e) => onChange({ id: e.target.value, text: list.find((p) => p.id === e.target.value)?.name ?? '' })}>
      <option value="">— pilih port —</option>
      {list.map((p) => {
        const n = links.get(p.id)?.length ?? 0
        const full = n >= cap
        return <option key={p.id} value={p.id} disabled={full}>{p.name}{p.poe ? ' ⚡' : ''}{full ? ' (terpakai)' : n ? ' (1 sisi terpakai)' : ''}</option>
      })}
    </Select>
  )
}

function CableFields({ v, set, devices, cableId }: { v: CableValues; set: (p: Partial<CableValues>) => void; devices: DeviceWithRelations[]; cableId?: string }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <Field label="Jenis kabel">
        <Select value={v.cable_type} onChange={(e) => set({ cable_type: e.target.value as Enums<'cable_type'>, color: '' })}>
          {Constants.public.Enums.cable_type.map((t) => <option key={t}>{t}</option>)}
        </Select>
      </Field>
      <Field label="Label">
        <Input value={v.label} onChange={(e) => set({ label: e.target.value })} placeholder="L1-05" />
      </Field>
      <Field label="Dari perangkat">
        <Select value={v.from_device_id} onChange={(e) => set({ from_device_id: e.target.value, from_port_id: '', from_port: '' })}>
          <option value="">—</option>
          {devices.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </Select>
      </Field>
      <Field label="Port asal">
        <PortPicker deviceId={v.from_device_id} portId={v.from_port_id} text={v.from_port} cableId={cableId} placeholder="ether2" onChange={(p) => set({ from_port_id: p.id, from_port: p.text })} />
      </Field>
      <Field label="Ke perangkat">
        <Select value={v.to_device_id} onChange={(e) => set({ to_device_id: e.target.value, to_port_id: '', to_port: '' })}>
          <option value="">—</option>
          {devices.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </Select>
      </Field>
      <Field label="Port tujuan">
        <PortPicker deviceId={v.to_device_id} portId={v.to_port_id} text={v.to_port} cableId={cableId} placeholder="eth0" onChange={(p) => set({ to_port_id: p.id, to_port: p.text })} />
      </Field>
      <Field label="Warna (opsional)">
        <div className="flex gap-2">
          <input type="color" value={v.color || CABLE_COLOR[v.cable_type]} onChange={(e) => set({ color: e.target.value })} className="h-9 w-12 rounded border" />
          {v.color && <Button type="button" size="sm" variant="ghost" onClick={() => set({ color: '' })}>Default</Button>}
        </div>
      </Field>
      <div />
      <Field label="Catatan" className="col-span-2">
        <Textarea value={v.notes} onChange={(e) => set({ notes: e.target.value })} />
      </Field>
    </div>
  )
}

const cableToValues = (c?: Partial<Cable>): CableValues => ({
  cable_type: c?.cable_type ?? 'Cat6',
  label: c?.label ?? '',
  from_device_id: c?.from_device_id ?? '',
  to_device_id: c?.to_device_id ?? '',
  from_port: c?.from_port ?? '',
  to_port: c?.to_port ?? '',
  from_port_id: c?.from_port_id ?? '',
  to_port_id: c?.to_port_id ?? '',
  color: c?.color ?? '',
  notes: c?.notes ?? '',
})

const valuesToCable = (v: CableValues) => ({
  cable_type: v.cable_type,
  label: v.label || null,
  from_device_id: v.from_device_id || null,
  to_device_id: v.to_device_id || null,
  from_port: v.from_port || null,
  to_port: v.to_port || null,
  from_port_id: v.from_port_id || null,
  to_port_id: v.to_port_id || null,
  color: v.color || null,
  notes: v.notes || null,
})

export function CablePanel({ cable, devices, actions, onClose }: { cable: Cable; devices: DeviceWithRelations[]; actions: FloorActions; onClose: () => void }) {
  const { canWrite, isAdmin } = useAuth()
  const save = useSaveCable()
  const [v, setV] = useState(cableToValues(cable))
  const [labelOpen, setLabelOpen] = useState(false)
  useEffect(() => setV(cableToValues(cable)), [cable])
  const name = (id: string | null) => devices.find((d) => d.id === id)?.name ?? '—'

  return (
    <PanelShell
      title={cable.label || 'Kabel tanpa label'}
      onClose={onClose}
      subtitle={`${name(cable.from_device_id)} → ${name(cable.to_device_id)} · ${cable.length_m ?? 0} m`}
    >
      <fieldset disabled={!canWrite}>
        <CableFields v={v} set={(p) => setV((s) => ({ ...s, ...p }))} devices={devices} cableId={cable.id} />
      </fieldset>
      <div className="mt-3 rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
        Panjang dihitung otomatis dari jalur di denah: <b className="text-foreground">{cable.length_m ?? 0} m</b>.
        {canWrite && ' Seret titik putih untuk mengubah jalur, klik ganda pada kabel untuk menambah titik belok, klik ganda titik untuk menghapusnya.'}
      </div>
      <Button size="sm" variant="outline" className="mt-3" onClick={() => setLabelOpen(true)}><QrCode /> Label QR kabel</Button>
      {labelOpen && <LabelsDialog onClose={() => setLabelOpen(false)} cableIds={[cable.id]} />}
      {canWrite && (
        <div className="mt-4 flex flex-wrap justify-between gap-2 border-t pt-4">
          {isAdmin ? (
            <Button size="sm" variant="ghost" className="text-destructive" onClick={() => actions.deleteCable(cable)}><Trash2 /> Hapus kabel</Button>
          ) : <span />}
          <Button
            size="sm"
            disabled={save.isPending}
            onClick={async () => {
              try {
                await save.mutateAsync({ id: cable.id, ...valuesToCable(v) })
                toast.success('Kabel disimpan')
              } catch (err) {
                toast.error(errorMessage(err))
              }
            }}
          >
            Simpan
          </Button>
        </div>
      )}
    </PanelShell>
  )
}

export function NewCableDialog({
  draft, devices, scale, onClose, onCreate,
}: {
  draft: { path: Point[]; from: string | null; to: string | null } | null
  devices: DeviceWithRelations[]
  scale: number
  onClose: () => void
  onCreate: (values: ReturnType<typeof valuesToCable> & { path: Point[] }) => void
}) {
  const [v, setV] = useState(cableToValues())
  useEffect(() => {
    if (draft) setV(cableToValues({ from_device_id: draft.from, to_device_id: draft.to }))
  }, [draft])
  if (!draft) return null
  return (
    <Dialog
      open
      onClose={onClose}
      title="Kabel baru"
      description={`Panjang jalur ≈ ${pxToMeters(polylineLength(draft.path), scale)} m (${draft.path.length} titik)`}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>Batal</Button>
          <Button onClick={() => onCreate({ ...valuesToCable(v), path: draft.path })}>Simpan kabel</Button>
        </>
      }
    >
      <CableFields v={v} set={(p) => setV((s) => ({ ...s, ...p }))} devices={devices} />
    </Dialog>
  )
}

// ---------------- Dinding ----------------
export function WallPanel({ wall, scale, actions, onClose }: { wall: Wall; scale: number; actions: FloorActions; onClose: () => void }) {
  const { canWrite } = useAuth()
  const pts = toPoints(wall.points)
  const material: Material = isMaterial(wall.material) ? wall.material : 'brick'
  return (
    <PanelShell title={`Dinding ${MATERIALS[material].label.toLowerCase()}`} subtitle={`${pxToMeters(polylineLength(pts), scale)} m · ${pts.length - 1} segmen`} onClose={onClose}>
      <Field label="Material">
        <Select value={material} disabled={!canWrite} onChange={(e) => void actions.updateWall(wall, { material: e.target.value })}>
          {(Object.keys(MATERIALS) as Material[]).map((m) => <option key={m} value={m}>{MATERIALS[m].label}</option>)}
        </Select>
      </Field>
      <table className="mt-4 w-full text-sm">
        <thead><tr className="text-xs text-muted-foreground"><th className="text-left">Band</th><th className="text-right">Redaman per tembus</th></tr></thead>
        <tbody>
          {(['2.4GHz', '5GHz', '6GHz'] as const).map((b) => (
            <tr key={b} className="border-t"><td className="py-1">{b}</td><td className="text-right tabular-nums">−{MATERIALS[material].loss[b]} dB</td></tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-xs text-muted-foreground">Nilai tipikal untuk perencanaan. Ketebalan, tulangan baja, atau kaca film bisa menambah redaman — cocokkan dengan hasil site survey.</p>
      {canWrite && (
        <div className="mt-6 border-t pt-4">
          <Button size="sm" variant="ghost" className="text-destructive" onClick={() => actions.deleteWall(wall)}><Trash2 /> Hapus dinding</Button>
        </div>
      )}
    </PanelShell>
  )
}

// ---------------- Ruangan ----------------
export function RoomPanel({ room, actions, onClose }: { room: Room; actions: FloorActions; onClose: () => void }) {
  const { canWrite, isAdmin } = useAuth()
  const save = useSaveRoom()
  const [name, setName] = useState(room.name)
  const [type, setType] = useState(room.type)
  const [color, setColor] = useState(room.color ?? ROOM_TYPE_COLOR[room.type])
  useEffect(() => {
    setName(room.name)
    setType(room.type)
    setColor(room.color ?? ROOM_TYPE_COLOR[room.type])
  }, [room])
  return (
    <PanelShell title={room.name} subtitle={ROOM_TYPE_LABEL[room.type]} onClose={onClose}>
      <fieldset disabled={!canWrite} className="flex flex-col gap-3">
        <Field label="Nama ruangan">
          <Input value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Tipe">
          <Select
            value={type}
            onChange={(e) => {
              const t = e.target.value as Enums<'room_type'>
              setType(t)
              setColor(ROOM_TYPE_COLOR[t])
            }}
          >
            {Constants.public.Enums.room_type.map((t) => <option key={t} value={t}>{ROOM_TYPE_LABEL[t]}</option>)}
          </Select>
        </Field>
        <Field label="Warna">
          <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="h-9 w-12 rounded border" />
        </Field>
      </fieldset>
      {canWrite && (
        <div className="mt-4 flex justify-between gap-2 border-t pt-4">
          {isAdmin ? <Button size="sm" variant="ghost" className="text-destructive" onClick={() => actions.deleteRoom(room)}><Trash2 /> Hapus</Button> : <span />}
          <Button
            size="sm"
            onClick={async () => {
              try {
                await save.mutateAsync({ id: room.id, floor_id: room.floor_id, name, type, color })
                toast.success('Ruangan disimpan')
              } catch (err) {
                toast.error(errorMessage(err))
              }
            }}
          >
            Simpan
          </Button>
        </div>
      )}
    </PanelShell>
  )
}

export function NewRoomDialog({ polygon, onClose, onCreate }: { polygon: Point[] | null; onClose: () => void; onCreate: (v: { name: string; type: Enums<'room_type'>; color: string; polygon: Point[] }) => void }) {
  const [name, setName] = useState('')
  const [type, setType] = useState<Enums<'room_type'>>('kantor')
  useEffect(() => {
    if (polygon) setName('')
  }, [polygon])
  if (!polygon) return null
  return (
    <Dialog
      open
      onClose={onClose}
      title="Ruangan baru"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>Batal</Button>
          <Button disabled={!name.trim()} onClick={() => onCreate({ name: name.trim(), type, color: ROOM_TYPE_COLOR[type], polygon })}>Simpan</Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Field label="Nama ruangan">
          <Input value={name} onChange={(e) => setName(e.target.value)} autoFocus placeholder="Ruang Rapat 2" />
        </Field>
        <Field label="Tipe">
          <Select value={type} onChange={(e) => setType(e.target.value as Enums<'room_type'>)}>
            {Constants.public.Enums.room_type.map((t) => <option key={t} value={t}>{ROOM_TYPE_LABEL[t]}</option>)}
          </Select>
        </Field>
      </div>
    </Dialog>
  )
}

export function CalibrateDialog({ pxDistance, currentScale, onClose, onApply }: { pxDistance: number | null; currentScale: number; onClose: () => void; onApply: (scale: number) => void }) {
  const [meters, setMeters] = useState('')
  useEffect(() => {
    if (pxDistance) setMeters(String(pxToMeters(pxDistance, currentScale)))
  }, [pxDistance, currentScale])
  if (!pxDistance) return null
  const m = Number(meters)
  return (
    <Dialog
      open
      onClose={onClose}
      title="Kalibrasi skala denah"
      description="Masukkan jarak sebenarnya antara dua titik yang baru Anda klik."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>Batal</Button>
          <Button disabled={!(m > 0)} onClick={() => onApply(pxDistance / m)}>Terapkan</Button>
        </>
      }
    >
      <Field label="Jarak sebenarnya (meter)">
        <Input type="number" step="0.01" min="0.01" value={meters} onChange={(e) => setMeters(e.target.value)} autoFocus />
      </Field>
      <p className="mt-3 text-xs text-muted-foreground">
        Jarak di gambar: {pxDistance.toFixed(1)} px. Skala baru: {m > 0 ? (pxDistance / m).toFixed(2) : '—'} px/m (sebelumnya {currentScale.toFixed(2)}).
        Ukuran lantai dan panjang semua kabel akan dihitung ulang.
      </p>
    </Dialog>
  )
}
