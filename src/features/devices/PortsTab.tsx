import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Cable as CableIcon, Plus, Trash2, Zap } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { ConfirmDialog } from '@/components/ui/dialog'
import { Field, Input, Select } from '@/components/ui/input'
import { useAuth } from '@/features/auth/AuthProvider'
import {
  useCables, useCreatePorts, useDeletePorts, useDevices, useNetworkModels, usePorts, useSavePort, type Device, type DevicePort,
} from '@/features/api'
import { PORT_KIND_LABEL, defaultPortsFor, naturalCompare, portLinks, portUsage, portsFromModel, simplePorts, type PortDraft, type PortKind } from '@/lib/ports'
import { errorMessage, cn } from '@/lib/utils'
import { parseVlanList } from '@/lib/ipam'
import { usePoeBudgets } from '@/features/poe/usePoe'
import { PoeBar } from '@/features/poe/PoeBar'

function Generator({ device, onCreate, busy }: { device: Device; onCreate: (p: PortDraft[]) => void; busy: boolean }) {
  const netModels = useNetworkModels()
  const model = netModels.data?.find((m) => m.id === device.network_model_id)
  const fromModel = model ? portsFromModel(model) : []
  const defaults = defaultPortsFor(device.type)
  const [rj45, setRj45] = useState(device.type === 'patch_panel' ? '24' : '8')
  const [sfp, setSfp] = useState('0')
  const [poe, setPoe] = useState('0')
  const [prefix, setPrefix] = useState('')
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Perangkat ini belum punya daftar port.</p>
      {fromModel.length > 0 && (
        <Button disabled={busy} onClick={() => onCreate(fromModel)}>
          <Plus /> Buat {fromModel.length} port dari katalog ({model!.model})
        </Button>
      )}
      {defaults.length > 0 && (
        <Button variant="outline" disabled={busy} onClick={() => onCreate(defaults)}>
          <Plus /> Buat port {defaults.map((d) => d.name).join(', ')}
        </Button>
      )}
      <div className="rounded-lg border p-3">
        <div className="mb-2 text-sm font-medium">Buat manual</div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field label="Port RJ45"><Input type="number" min={0} max={96} value={rj45} onChange={(e) => setRj45(e.target.value)} /></Field>
          <Field label="Port SFP"><Input type="number" min={0} max={48} value={sfp} onChange={(e) => setSfp(e.target.value)} /></Field>
          <Field label="Port PoE (dari 1)"><Input type="number" min={0} max={96} value={poe} onChange={(e) => setPoe(e.target.value)} /></Field>
          <Field label="Awalan nama"><Input value={prefix} onChange={(e) => setPrefix(e.target.value)} placeholder="ether / Gi0/" /></Field>
        </div>
        <Button
          className="mt-3"
          variant="outline"
          disabled={busy || Number(rj45) + Number(sfp) <= 0}
          onClick={() => onCreate(simplePorts({ rj45: Number(rj45), sfp: Number(sfp), poe: Number(poe), prefix, speed: device.type === 'patch_panel' ? null : '1G' }))}
        >
          <Plus /> Buat {Number(rj45) + Number(sfp)} port
        </Button>
      </div>
    </div>
  )
}

export function PortsTab({ device }: { device: Device }) {
  const { canWrite } = useAuth()
  const portsQ = usePorts()
  const cablesQ = useCables()
  const devicesQ = useDevices()
  const create = useCreatePorts()
  const del = useDeletePorts()
  const save = useSavePort()
  const [selected, setSelected] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const ports = useMemo(
    () => (portsQ.data ?? []).filter((p) => p.device_id === device.id).sort((a, b) => a.position - b.position || naturalCompare(a.name, b.name)),
    [portsQ.data, device.id],
  )
  const links = useMemo(() => portLinks(cablesQ.data ?? []), [cablesQ.data])
  const deviceName = (id: string | null) => devicesQ.data?.find((d) => d.id === id)?.name ?? '—'
  const first = (id: string) => links.get(id)?.[0]
  const describeLinks = (id: string) =>
    (links.get(id) ?? []).map((l) => `${deviceName(l.peerDeviceId)}${l.peerPortName ? ` : ${l.peerPortName}` : ''}`).join(' ↔ ')
  const poe = usePoeBudgets().data.find((b) => b.pse.id === device.id)
  const poeByPort = new Map((poe?.loads ?? []).filter((l) => l.hit.portId).map((l) => [l.hit.portId!, l]))
  const usage = portUsage(ports, links)
  const sel = ports.find((p) => p.id === selected) ?? null

  async function onCreate(drafts: PortDraft[]) {
    try {
      await create.mutateAsync(drafts.map((d) => ({ ...d, device_id: device.id })))
      toast.success(`${drafts.length} port dibuat`)
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  async function update(p: DevicePort, values: Partial<DevicePort>) {
    try {
      await save.mutateAsync({ id: p.id, ...values })
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  if (portsQ.isLoading) return <p className="text-sm text-muted-foreground">Memuat…</p>
  if (!ports.length) return canWrite ? <Generator device={device} onCreate={onCreate} busy={create.isPending} /> : <p className="text-sm text-muted-foreground">Belum ada data port.</p>

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Badge tone={usage.free === 0 ? 'red' : usage.free <= Math.ceil(usage.total * 0.1) ? 'yellow' : 'green'}>
          {usage.used}/{usage.total} terpakai
        </Badge>
        <span className="text-muted-foreground">{usage.free} kosong{usage.poeTotal ? ` · ${usage.poeTotal} port PoE` : ''}</span>
        {canWrite && (
          <Button size="sm" variant="ghost" className="ml-auto text-destructive" onClick={() => setConfirmDelete(true)}>
            <Trash2 /> Hapus semua port
          </Button>
        )}
      </div>

      {poe && (
        <div className="rounded-lg border p-3">
          <div className="mb-2 text-sm font-medium">Pemakaian PoE · {poe.loads.length} perangkat</div>
          <PoeBar b={poe} />
        </div>
      )}

      {/* Tampilan panel depan */}
      <div className="flex flex-wrap gap-1 rounded-lg border bg-muted/40 p-2" role="list" aria-label="Panel port">
        {ports.map((p) => {
          const used = links.has(p.id)
          return (
            <button
              key={p.id}
              role="listitem"
              title={`${p.name}${used ? ` → ${describeLinks(p.id)}` : ' (kosong)'}`}
              onClick={() => setSelected(p.id === selected ? null : p.id)}
              className={cn(
                'relative flex h-9 min-w-9 items-center justify-center rounded border px-1 font-mono text-[10px] transition-colors',
                used ? 'border-emerald-600 bg-emerald-500/20 text-emerald-900 dark:text-emerald-200' : 'bg-card text-muted-foreground',
                p.kind !== 'rj45' && 'border-dashed',
                selected === p.id && 'ring-2 ring-primary',
              )}
            >
              {p.name.replace(/^(ether|sfp-sfpplus|sfp|qsfpplus)/, '')}
              {p.poe && <Zap className="absolute -right-1 -top-1 size-3 fill-amber-400 text-amber-500" />}
            </button>
          )
        })}
      </div>
      <p className="text-xs text-muted-foreground">Hijau = terhubung kabel · garis putus = port optik · <Zap className="inline size-3 fill-amber-400 text-amber-500" /> = PoE. Klik port untuk detail.</p>

      {sel && (
        <div className="rounded-lg border p-3">
          <div className="mb-3 flex items-center gap-2">
            <span className="font-medium">Port {sel.name}</span>
            <Badge tone="gray">{PORT_KIND_LABEL[sel.kind as PortKind]}{sel.speed ? ` · ${sel.speed}` : ''}</Badge>
          </div>
          {links.has(sel.id) ? (
            <div className="mb-3 space-y-1 text-sm">
              {links.get(sel.id)!.map((l) => (
                <p key={l.cable.id} className="flex items-center gap-1.5">
                  <CableIcon className="size-4 text-muted-foreground" />
                  Kabel <b>{l.cable.label || 'tanpa label'}</b> → {deviceName(l.peerDeviceId)}
                  {l.peerPortName && <> port <b>{l.peerPortName}</b></>}
                </p>
              ))}
              {poeByPort.get(sel.id) && <p className="text-xs text-muted-foreground">Menyalurkan PoE ke {poeByPort.get(sel.id)!.device.name}: {poeByPort.get(sel.id)!.watts} W ({poeByPort.get(sel.id)!.source})</p>}
            </div>
          ) : (
            <p className="mb-3 text-sm text-muted-foreground">Belum terhubung. Sambungkan lewat panel kabel di denah.</p>
          )}
          <fieldset disabled={!canWrite} className="grid grid-cols-2 gap-3">
            <Field label="Nama port">
              <Input key={`n-${sel.id}-${sel.name}`} defaultValue={sel.name} onBlur={(e) => e.target.value.trim() && e.target.value !== sel.name && update(sel, { name: e.target.value.trim() })} />
            </Field>
            <Field label="Keterangan">
              <Input key={`d-${sel.id}-${sel.description}`} defaultValue={sel.description ?? ''} placeholder="Uplink core" onBlur={(e) => e.target.value !== (sel.description ?? '') && update(sel, { description: e.target.value || null })} />
            </Field>
            <Field label="Mode VLAN">
              <Select value={sel.vlan_mode ?? ''} onChange={(e) => update(sel, { vlan_mode: e.target.value || null })}>
                <option value="">—</option>
                <option value="access">Access (untagged)</option>
                <option value="trunk">Trunk (tagged)</option>
              </Select>
            </Field>
            <Field label={sel.vlan_mode === 'trunk' ? 'Native VLAN (PVID)' : 'VLAN (PVID)'}>
              <Input key={`p-${sel.id}-${sel.pvid}`} type="number" min={1} max={4094} defaultValue={sel.pvid ?? ''} onBlur={(e) => {
                const v = e.target.value ? Number(e.target.value) : null
                if (v !== sel.pvid && (v == null || (v >= 1 && v <= 4094))) update(sel, { pvid: v })
              }} />
            </Field>
            {sel.vlan_mode === 'trunk' && (
              <Field label="VLAN tagged (mis. 10,20,30-40 atau all)" className="col-span-2">
                <Input key={`t-${sel.id}-${sel.tagged_vlans}`} defaultValue={sel.tagged_vlans ?? ''} placeholder="10,20,30-40" onBlur={(e) => {
                  const t = e.target.value.trim()
                  if (t === (sel.tagged_vlans ?? '')) return
                  if (parseVlanList(t) == null) return void toast.error('Format VLAN tidak valid')
                  update(sel, { tagged_vlans: t || null })
                }} />
              </Field>
            )}
            <label className="col-span-2 flex items-center gap-2 text-sm">
              <input type="checkbox" checked={sel.poe} onChange={(e) => update(sel, { poe: e.target.checked })} /> Port mengeluarkan PoE
            </label>
          </fieldset>
        </div>
      )}

      <div className="max-h-64 overflow-y-auto rounded-lg border">
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-muted text-xs text-muted-foreground">
            <tr><th className="px-2 py-1 text-left">Port</th><th className="px-2 py-1 text-left">Terhubung ke</th>{poe && <th className="px-2 py-1 text-right">PoE</th>}<th className="px-2 py-1 text-left">Keterangan</th></tr>
          </thead>
          <tbody>
            {ports.map((p) => {
              const l = first(p.id)
              const load = poeByPort.get(p.id)
              return (
                <tr key={p.id} className={cn('border-t hover:bg-muted/40', selected === p.id && 'bg-primary/5')} onClick={() => setSelected(p.id)}>
                  <td className="whitespace-nowrap px-2 py-1 font-mono text-xs">{p.name}{p.poe && <Zap className="ml-1 inline size-3 text-amber-500" />}</td>
                  <td className="px-2 py-1">{l ? describeLinks(p.id) : <span className="text-muted-foreground">—</span>}</td>
                  {poe && (
                    <td className="whitespace-nowrap px-2 py-1 text-right tabular-nums">
                      {load ? <>{load.watts} W{load.hit.via.length > 0 && <span className="block text-[11px] text-muted-foreground">→ {load.device.name}</span>}</> : ''}
                    </td>
                  )}
                  <td className="px-2 py-1 text-muted-foreground">
                    {p.vlan_mode && <span className="mr-1 rounded bg-muted px-1 font-mono text-[11px]">{p.vlan_mode === 'trunk' ? `T:${p.tagged_vlans ?? '-'}${p.pvid ? ` N:${p.pvid}` : ''}` : `V${p.pvid ?? '?'}`}</span>}
                    {p.description}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title="Hapus semua port?"
        message={`${ports.length} port pada ${device.name} akan dihapus. Kabel yang terpasang tetap ada, tetapi tidak lagi terhubung ke port tertentu.`}
        loading={del.isPending}
        onConfirm={async () => {
          try {
            await del.mutateAsync(ports.map((p) => p.id))
            setConfirmDelete(false)
            setSelected(null)
            toast.success('Port dihapus')
          } catch (err) {
            toast.error(errorMessage(err))
          }
        }}
      />
    </div>
  )
}
