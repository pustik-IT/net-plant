import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Copy, Upload } from 'lucide-react'
import { Dialog } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Field, Input, Select, Textarea } from '@/components/ui/input'
import { Tabs } from '@/components/ui/misc'
import { useCreateScan, useFloors } from '@/features/api'
import { FORMAT_LABEL, parseScan, type ScanFormat } from '@/lib/wifiScan'
import { errorMessage } from '@/lib/utils'

type Guide = 'android' | 'windows' | 'linux' | 'csv'

const CMD_WINDOWS = 'netsh wlan show networks mode=bssid'
const CMD_LINUX = 'nmcli -t -f SSID,BSSID,CHAN,FREQ,SIGNAL,SECURITY dev wifi list --rescan yes'

function CopyCmd({ cmd }: { cmd: string }) {
  return (
    <div className="flex items-center gap-2 rounded-md bg-muted px-2 py-1.5 font-mono text-xs">
      <span className="flex-1 break-all">{cmd}</span>
      <button
        type="button"
        aria-label="Salin perintah"
        className="rounded p-1 hover:bg-background"
        onClick={() => navigator.clipboard?.writeText(cmd).then(() => toast.success('Perintah disalin'), () => undefined)}
      >
        <Copy className="size-3.5" />
      </button>
    </div>
  )
}

function nowLocal() {
  const d = new Date()
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
  return d.toISOString().slice(0, 16)
}

export function ImportScanDialog({ onClose, onCreated, defaultFloorId, position }: {
  onClose: () => void
  onCreated: (id: string) => void
  defaultFloorId?: string
  /** posisi titik di denah (px) — dipakai saat menambah titik survey dari editor denah */
  position?: { x: number; y: number }
}) {
  const floors = useFloors()
  const create = useCreateScan()
  const [guide, setGuide] = useState<Guide>('android')
  const [text, setText] = useState('')
  const [force, setForce] = useState<ScanFormat | ''>('')
  const [floorId, setFloorId] = useState(defaultFloorId ?? '')
  const [location, setLocation] = useState('')
  const [scannedAt, setScannedAt] = useState(nowLocal())
  const [notes, setNotes] = useState('')

  const parsed = useMemo(() => (text.trim() ? parseScan(text, force || undefined) : null), [text, force])
  const byBand = useMemo(() => {
    const c: Record<string, number> = {}
    parsed?.nets.forEach((n) => (c[n.band] = (c[n.band] ?? 0) + 1))
    return c
  }, [parsed])

  async function onFile(file: File | undefined) {
    if (!file) return
    if (file.size > 2_000_000) return toast.error('Berkas terlalu besar (maks. 2 MB)')
    setText(await file.text())
  }

  async function save() {
    if (!parsed?.nets.length || !parsed.format) return
    try {
      const scan = await create.mutateAsync({
        scan: {
          floor_id: floorId || null,
          pos_x: position ? Math.round(position.x * 100) / 100 : null,
          pos_y: position ? Math.round(position.y * 100) / 100 : null,
          location: location.trim() || null,
          source: parsed.format,
          scanned_at: new Date(scannedAt).toISOString(),
          notes: notes.trim() || null,
        },
        results: parsed.nets.map((n) => ({
          ssid: n.ssid, bssid: n.bssid, band: n.band, channel: n.channel, width: n.width,
          freq_start: n.freqStart, freq_end: n.freqEnd, rssi: n.rssi, security: n.security, standard: n.standard,
        })),
      })
      toast.success(`${parsed.nets.length} jaringan tersimpan`)
      onCreated(scan.id)
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title="Impor hasil scan WiFi"
      description="Browser tidak bisa memindai WiFi sendiri. Scan dengan HP/laptop di lokasi, lalu tempel atau unggah hasilnya di sini."
      className="max-w-2xl"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>Batal</Button>
          <Button disabled={!parsed?.nets.length || create.isPending} onClick={save}>
            Simpan {parsed?.nets.length ? `${parsed.nets.length} jaringan` : ''}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Tabs<Guide>
          value={guide}
          onChange={setGuide}
          items={[
            { value: 'android', label: 'Android' },
            { value: 'windows', label: 'Windows' },
            { value: 'linux', label: 'Linux' },
            { value: 'csv', label: 'CSV' },
          ]}
        />
        <div className="rounded-lg border bg-muted/30 p-3 text-sm">
          {guide === 'android' && (
            <ol className="list-decimal space-y-1 pl-5">
              <li>Pasang aplikasi <b>WiFiAnalyzer (open-source)</b> dari VREM Software (Play Store / F-Droid), izinkan akses lokasi.</li>
              <li>Berdiri di titik yang diperiksa, tunggu 10–20 detik agar daftar stabil.</li>
              <li>Menu ⋮ → <b>Export</b> → simpan sebagai berkas atau salin teksnya.</li>
              <li>Unggah berkas atau tempel teks di kotak bawah.</li>
            </ol>
          )}
          {guide === 'windows' && (
            <div className="space-y-2">
              <p>Buka Command Prompt / PowerShell, jalankan lalu salin seluruh hasilnya:</p>
              <CopyCmd cmd={CMD_WINDOWS} />
              <p className="text-xs text-muted-foreground">Windows hanya memberi sinyal dalam persen; NetPlant mengonversinya ke dBm perkiraan. Lebar channel tidak tersedia (dianggap 20 MHz).</p>
            </div>
          )}
          {guide === 'linux' && (
            <div className="space-y-2">
              <p>Jalankan di terminal lalu salin hasilnya (tabel biasa <code>nmcli dev wifi list</code> juga bisa):</p>
              <CopyCmd cmd={CMD_LINUX} />
            </div>
          )}
          {guide === 'csv' && (
            <div className="space-y-2">
              <p>Baris pertama berisi judul kolom. Wajib: <code>bssid</code>, <code>channel</code>, <code>rssi</code> (dBm, atau persen 0–100). Opsional: <code>ssid</code>, <code>band</code>, <code>width</code>, <code>security</code>.</p>
              <CopyCmd cmd="ssid,bssid,channel,rssi,band,width" />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-muted">
            <Upload className="size-4" /> Pilih berkas
            <input type="file" accept=".txt,.csv,.log,text/plain,text/csv" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
          </label>
          <span className="text-xs text-muted-foreground">atau tempel teks:</span>
        </div>
        <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={6} className="font-mono text-xs" placeholder="Tempel hasil scan di sini…" />

        {parsed && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {parsed.format ? <Badge tone="blue">{FORMAT_LABEL[parsed.format]}</Badge> : <Badge tone="red">Format tidak dikenal</Badge>}
            {Object.entries(byBand).map(([b, c]) => <Badge key={b} tone="gray">{b}: {c}</Badge>)}
            {parsed.skipped > 0 && <span className="text-xs text-muted-foreground">{parsed.skipped} baris dilewati</span>}
            {parsed.error && <span className="text-xs text-destructive">{parsed.error}</span>}
            <Select value={force} onChange={(e) => setForce(e.target.value as ScanFormat | '')} className="ml-auto w-auto" aria-label="Paksa format">
              <option value="">Deteksi otomatis</option>
              {(Object.keys(FORMAT_LABEL) as ScanFormat[]).map((f) => <option key={f} value={f}>{FORMAT_LABEL[f]}</option>)}
            </Select>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Lantai (opsional)">
            <Select value={floorId} onChange={(e) => setFloorId(e.target.value)} disabled={!!position}>
              <option value="">— tidak terkait lantai —</option>
              {floors.data?.map((f) => <option key={f.id} value={f.id}>{f.buildings?.name} · {f.name}</option>)}
            </Select>
          </Field>
          <Field label="Titik / lokasi">
            <Input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Depan Lab 2, koridor timur" maxLength={120} />
          </Field>
          <Field label="Waktu scan">
            <Input type="datetime-local" value={scannedAt} onChange={(e) => setScannedAt(e.target.value)} />
          </Field>
          <Field label="Catatan">
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Keluhan: sinyal putus-putus" />
          </Field>
        </div>
      </div>
    </Dialog>
  )
}
