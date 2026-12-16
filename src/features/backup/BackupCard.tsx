import { useState } from 'react'
import { toast } from 'sonner'
import { DatabaseBackup, Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useAuth } from '@/features/auth/AuthProvider'
import { buildBackup } from '@/lib/backup'
import { downloadBlob, slug } from '@/lib/exporters'
import { errorMessage } from '@/lib/utils'

const LAST_KEY = 'netplant.last-backup'

function lastBackup(): string | null {
  try {
    return localStorage.getItem(LAST_KEY)
  } catch {
    return null
  }
}

export function BackupCard() {
  const { organization } = useAuth()
  const [busy, setBusy] = useState<string | null>(null)
  const [last, setLast] = useState(lastBackup)

  async function run() {
    setBusy('Menyiapkan…')
    try {
      const file = await buildBackup(organization?.name ?? null, (t, i, n) => setBusy(`Mengambil ${t} (${i + 1}/${n})…`))
      const total = Object.values(file.counts).reduce((a, b) => a + b, 0)
      const name = `netplant-backup-${slug(organization?.name ?? 'organisasi')}-${file.exported_at.slice(0, 10)}.json`
      downloadBlob(new Blob([JSON.stringify(file, null, 1)], { type: 'application/json' }), name)
      const stamp = new Date().toLocaleString('id-ID')
      try { localStorage.setItem(LAST_KEY, stamp) } catch { /* abaikan */ }
      setLast(stamp)
      toast.success(`Cadangan diunduh: ${total} baris dari ${Object.keys(file.counts).length} tabel`)
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(null)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><DatabaseBackup className="size-4" /> Cadangan data</CardTitle>
        <CardDescription>
          Unduh seluruh data organisasi (gedung, denah, perangkat, kabel, channel, VLAN, scan, perawatan, harga) dalam satu berkas JSON.
          Simpan di Google Drive/NAS kampus. Gambar denah tidak ikut — simpan berkas aslinya.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center gap-3">
        <Button onClick={run} disabled={!!busy}><Download /> {busy ?? 'Unduh semua data (JSON)'}</Button>
        <span className="text-xs text-muted-foreground">{last ? `Terakhir diunduh dari browser ini: ${last}` : 'Belum pernah diunduh dari browser ini.'}</span>
      </CardContent>
    </Card>
  )
}
