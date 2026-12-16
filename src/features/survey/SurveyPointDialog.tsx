import { useState } from 'react'
import { toast } from 'sonner'
import { Dialog } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Field, Input, Select } from '@/components/ui/input'
import { Tabs } from '@/components/ui/misc'
import { useCreateScan, useSsids } from '@/features/api'
import { ImportScanDialog } from '@/features/analyzer/ImportScanDialog'
import type { Band } from '@/lib/channel-utils'
import { errorMessage } from '@/lib/utils'
import { MANUAL_BSSID } from './useSurvey'

const DEFAULT_CH: Record<Band, number> = { '2.4GHz': 6, '5GHz': 36, '6GHz': 37 }

/** Tambah titik survey: isi manual (sinyal dBm terkuat dari jaringan kita) atau impor hasil scan lengkap. */
export function SurveyPointDialog({ floorId, position, band, onClose }: { floorId: string; position: { x: number; y: number } | null; band: Band; onClose: () => void }) {
  const ssids = useSsids()
  const create = useCreateScan()
  const [mode, setMode] = useState<'manual' | 'impor'>('manual')
  const [b, setB] = useState<Band>(band)
  const [rssi, setRssi] = useState('')
  const [ssid, setSsid] = useState('')
  const [location, setLocation] = useState('')
  if (!position) return null
  if (mode === 'impor') return <ImportScanDialog defaultFloorId={floorId} position={position} onClose={onClose} onCreated={onClose} />

  const value = Number(rssi)
  const valid = rssi !== '' && Number.isFinite(value) && value <= -10 && value >= -110

  async function save() {
    try {
      await create.mutateAsync({
        scan: { floor_id: floorId, pos_x: Math.round(position!.x * 100) / 100, pos_y: Math.round(position!.y * 100) / 100, source: 'manual', location: location.trim() || null },
        results: [{ ssid: ssid || ssids.data?.[0]?.name || '', bssid: MANUAL_BSSID, band: b, channel: DEFAULT_CH[b], width: 20, rssi: Math.round(value) }],
      })
      toast.success('Titik survey ditambahkan')
      onClose()
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title="Titik survey"
      description="Catat kuat sinyal jaringan kita yang terukur di titik ini, untuk dibandingkan dengan prediksi heatmap."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>Batal</Button>
          <Button disabled={!valid || create.isPending} onClick={save}>Simpan</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Tabs value={mode} onChange={setMode} items={[{ value: 'manual', label: 'Isi manual' }, { value: 'impor', label: 'Impor hasil scan' }]} />
        <div className="grid grid-cols-2 gap-3">
          <Field label="Band">
            <Select value={b} onChange={(e) => setB(e.target.value as Band)}>
              {(['2.4GHz', '5GHz', '6GHz'] as Band[]).map((x) => <option key={x}>{x}</option>)}
            </Select>
          </Field>
          <Field label="Sinyal terukur (dBm)">
            <Input type="number" min={-110} max={-10} value={rssi} onChange={(e) => setRssi(e.target.value)} placeholder="-62" autoFocus />
          </Field>
          <Field label="SSID">
            <Select value={ssid} onChange={(e) => setSsid(e.target.value)}>
              {!ssids.data?.length && <option value="">—</option>}
              {ssids.data?.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
            </Select>
          </Field>
          <Field label="Nama titik">
            <Input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Meja dosen pojok" maxLength={120} />
          </Field>
        </div>
        <p className="text-xs text-muted-foreground">Gunakan nilai RSSI terkuat dari SSID kita di aplikasi WiFi analyzer (mis. WiFiAnalyzer Android) saat berdiri di titik ini.</p>
      </div>
    </Dialog>
  )
}
