import { useState } from 'react'
import { useNavigate } from 'react-router'
import { MapPin, QrCode } from 'lucide-react'
import { Dialog } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Tabs } from '@/components/ui/misc'
import { useChangeLogs, type DeviceWithRelations } from '@/features/api'
import { DeviceForm } from './DeviceForm'
import { RadioEditor } from './RadioEditor'
import { DevicePhoto } from './DevicePhoto'
import { PortsTab } from './PortsTab'
import { MaintenanceTab } from './MaintenanceTab'
import { LabelsDialog } from '@/features/labels/LabelsDialog'
import { useModelMap } from '@/features/coverage/useCoverage'

type Tab = 'detail' | 'radio' | 'port' | 'perawatan' | 'foto' | 'riwayat'

function DeviceHistory({ deviceId }: { deviceId: string }) {
  const logs = useChangeLogs(undefined, 200)
  const items = (logs.data ?? []).filter(
    (l) => l.record_id === deviceId || ((l.new_data ?? l.old_data) as { device_id?: string } | null)?.device_id === deviceId,
  )
  if (!items.length) return <p className="text-sm text-muted-foreground">Belum ada riwayat.</p>
  return (
    <ul className="space-y-2 text-sm">
      {items.map((l) => {
        const o = (l.old_data ?? {}) as Record<string, unknown>
        const n = (l.new_data ?? {}) as Record<string, unknown>
        const changed = l.action === 'UPDATE'
          ? Object.keys(n).filter((k) => !['updated_at'].includes(k) && JSON.stringify(n[k]) !== JSON.stringify(o[k]))
          : []
        return (
          <li key={l.id} className="rounded-md border p-2">
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>{l.table_name === 'ap_radios' ? 'Radio' : 'Perangkat'} · {l.action === 'INSERT' ? 'Dibuat' : l.action === 'UPDATE' ? 'Diubah' : 'Dihapus'}</span>
              <span>{new Date(l.created_at).toLocaleString('id-ID')}</span>
            </div>
            {changed.length > 0 && (
              <div className="mt-1 space-y-0.5 font-mono text-xs">
                {changed.map((k) => (
                  <div key={k}><span className="text-muted-foreground">{k}:</span> {JSON.stringify(o[k])} → {JSON.stringify(n[k])}</div>
                ))}
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

export function DeviceDetailDialog({ device, onClose }: { device: DeviceWithRelations | null; onClose: () => void }) {
  const navigate = useNavigate()
  const [tab, setTab] = useState<Tab>('detail')
  const [labelOpen, setLabelOpen] = useState(false)
  const models = useModelMap()
  if (!device) return null
  const isAp = device.type === 'access_point'
  return (
    <Dialog open onClose={onClose} title={device.name} className="max-w-2xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <Tabs<Tab>
          value={tab}
          onChange={setTab}
          items={[
            { value: 'detail', label: 'Detail' },
            ...(isAp ? [{ value: 'radio' as const, label: 'Channel' }] : []),
            { value: 'port', label: 'Port' },
            { value: 'perawatan', label: 'Perawatan' },
            { value: 'foto', label: 'Foto' },
            { value: 'riwayat', label: 'Log perubahan' },
          ]}
        />
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => setLabelOpen(true)}><QrCode /> Label QR</Button>
          {device.floor_id && (
            <Button size="sm" variant="outline" onClick={() => navigate(`/floors/${device.floor_id}?highlight=${device.id}`)}>
              <MapPin /> Lihat di denah
            </Button>
          )}
        </div>
      </div>
      {tab === 'detail' && <DeviceForm device={device} onSaved={onClose} />}
      {tab === 'radio' && <RadioEditor deviceId={device.id} radios={device.ap_radios} model={models.get(device.ap_model_id ?? '')} />}
      {tab === 'port' && <PortsTab device={device} />}
      {tab === 'perawatan' && <MaintenanceTab device={device} />}
      {tab === 'foto' && <DevicePhoto device={device} />}
      {tab === 'riwayat' && <DeviceHistory deviceId={device.id} />}
      {labelOpen && <LabelsDialog onClose={() => setLabelOpen(false)} deviceIds={[device.id]} />}
    </Dialog>
  )
}
