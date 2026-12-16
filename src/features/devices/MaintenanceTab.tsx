import { useState } from 'react'
import { toast } from 'sonner'
import { CalendarClock, Plus, ShieldAlert, ShieldCheck, Trash2, Wrench } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Field, Input, Select, Textarea } from '@/components/ui/input'
import { useAuth } from '@/features/auth/AuthProvider'
import { useDeleteMaintenance, useMaintenanceLogs, useSaveMaintenance, type Device } from '@/features/api'
import { KIND_LABEL, daysBetween, todayIso, warrantyStatus, type MaintenanceKind } from '@/lib/maintenance'
import { errorMessage } from '@/lib/utils'

const rupiah = (n: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n)
const fmtDate = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })

function NewLogForm({ device, onDone }: { device: Device; onDone: () => void }) {
  const { profile } = useAuth()
  const save = useSaveMaintenance()
  const [f, setF] = useState({
    performed_at: todayIso(),
    kind: 'inspeksi' as MaintenanceKind,
    description: '',
    technician: profile?.full_name ?? '',
    cost: '',
    downtime_minutes: '',
    firmware_version: '',
    next_due: '',
  })
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((s) => ({ ...s, [k]: e.target.value }))

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    try {
      await save.mutateAsync({
        device_id: device.id,
        performed_at: f.performed_at,
        kind: f.kind,
        description: f.description.trim(),
        technician: f.technician.trim() || null,
        cost: f.cost ? Number(f.cost) : null,
        downtime_minutes: f.downtime_minutes ? Number(f.downtime_minutes) : null,
        firmware_version: f.kind === 'upgrade_firmware' ? f.firmware_version.trim() || null : null,
        next_due: f.next_due || null,
      })
      toast.success('Catatan perawatan disimpan')
      onDone()
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <form onSubmit={submit} className="grid grid-cols-2 gap-3 rounded-lg border p-3">
      <Field label="Tanggal"><Input type="date" value={f.performed_at} max={todayIso()} onChange={set('performed_at')} required /></Field>
      <Field label="Jenis">
        <Select value={f.kind} onChange={set('kind')}>
          {(Object.keys(KIND_LABEL) as MaintenanceKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
        </Select>
      </Field>
      {f.kind === 'upgrade_firmware' && (
        <Field label="Versi firmware baru" className="col-span-2">
          <Input value={f.firmware_version} onChange={set('firmware_version')} placeholder={device.firmware ? `sekarang: ${device.firmware}` : 'mis. ReyeeOS 2.320'} />
        </Field>
      )}
      <Field label="Uraian pekerjaan" className="col-span-2">
        <Textarea value={f.description} onChange={set('description')} rows={3} required placeholder="Ganti adaptor PoE, cek konektor RJ45, reset konfigurasi…" />
      </Field>
      <Field label="Teknisi"><Input value={f.technician} onChange={set('technician')} /></Field>
      <Field label="Biaya (Rp)"><Input type="number" min={0} step={1000} value={f.cost} onChange={set('cost')} /></Field>
      <Field label="Downtime (menit)"><Input type="number" min={0} value={f.downtime_minutes} onChange={set('downtime_minutes')} /></Field>
      <Field label="Jadwal perawatan berikutnya"><Input type="date" value={f.next_due} min={f.performed_at} onChange={set('next_due')} /></Field>
      <div className="col-span-2 flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onDone}>Batal</Button>
        <Button type="submit" disabled={!f.description.trim() || save.isPending}>Simpan</Button>
      </div>
    </form>
  )
}

export function MaintenanceTab({ device }: { device: Device }) {
  const { canWrite, isAdmin } = useAuth()
  const logs = useMaintenanceLogs(device.id)
  const del = useDeleteMaintenance()
  const [adding, setAdding] = useState(false)
  const ws = warrantyStatus(device.warranty_until)
  const today = todayIso()
  const totalCost = (logs.data ?? []).reduce((s, l) => s + Number(l.cost ?? 0), 0)
  const nextDue = logs.data?.[0]?.next_due ?? null

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 text-sm">
        {ws === 'none' ? (
          <Badge tone="gray">Garansi belum diisi</Badge>
        ) : (
          <Badge tone={ws === 'expired' ? 'red' : ws === 'soon' ? 'yellow' : 'green'}>
            {ws === 'expired' ? <ShieldAlert className="size-3" /> : <ShieldCheck className="size-3" />}
            Garansi {ws === 'expired' ? 'habis' : 's.d.'} {fmtDate(device.warranty_until!)}
          </Badge>
        )}
        {device.eol_date && (
          <Badge tone={daysBetween(today, device.eol_date) < 0 ? 'red' : 'gray'}>EoL {fmtDate(device.eol_date)}</Badge>
        )}
        {nextDue && (
          <Badge tone={daysBetween(today, nextDue) < 0 ? 'red' : 'blue'}><CalendarClock className="size-3" /> Jadwal berikutnya {fmtDate(nextDue)}</Badge>
        )}
        {totalCost > 0 && <Badge tone="gray">Total biaya {rupiah(totalCost)}</Badge>}
        <span className="text-xs text-muted-foreground">Tanggal garansi & EoL diisi di tab Detail.</span>
      </div>

      {canWrite && !adding && <Button size="sm" onClick={() => setAdding(true)}><Plus /> Catat perawatan</Button>}
      {adding && <NewLogForm device={device} onDone={() => setAdding(false)} />}

      {logs.isLoading ? (
        <p className="text-sm text-muted-foreground">Memuat…</p>
      ) : !logs.data?.length ? (
        <p className="text-sm text-muted-foreground">Belum ada catatan perawatan.</p>
      ) : (
        <ol className="relative space-y-3 border-l pl-5">
          {logs.data.map((l) => (
            <li key={l.id} className="relative">
              <span className="absolute -left-[27px] top-1 flex size-4 items-center justify-center rounded-full border bg-card"><Wrench className="size-2.5" /></span>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <b>{KIND_LABEL[l.kind as MaintenanceKind] ?? l.kind}</b>
                <span className="text-muted-foreground">{fmtDate(l.performed_at)}{l.technician && ` · ${l.technician}`}</span>
                {l.firmware_version && <Badge tone="blue">firmware {l.firmware_version}</Badge>}
                {isAdmin && (
                  <button className="ml-auto rounded p-1 text-destructive hover:bg-muted" aria-label="Hapus catatan" onClick={() => del.mutate(l.id)}>
                    <Trash2 className="size-3.5" />
                  </button>
                )}
              </div>
              <p className="whitespace-pre-line text-sm">{l.description}</p>
              <div className="text-xs text-muted-foreground">
                {[l.cost != null && rupiah(Number(l.cost)), l.downtime_minutes != null && `downtime ${l.downtime_minutes} menit`, l.next_due && `jadwal berikutnya ${fmtDate(l.next_due)}`].filter(Boolean).join(' · ')}
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
