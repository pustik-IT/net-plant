import { useState } from 'react'
import { toast } from 'sonner'
import { Plus, Trash2 } from 'lucide-react'
import { Dialog } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useAuth } from '@/features/auth/AuthProvider'
import { useDeleteSsid, useSaveSsid, useSsids } from '@/features/api'
import { errorMessage } from '@/lib/utils'

/** Daftar SSID yang dipancarkan AP organisasi — dipakai untuk menandai "jaringan kita" pada hasil scan. */
export function SsidDialog({ onClose, suggestions }: { onClose: () => void; suggestions: string[] }) {
  const { canWrite } = useAuth()
  const ssids = useSsids()
  const save = useSaveSsid()
  const del = useDeleteSsid()
  const [name, setName] = useState('')
  const existing = new Set((ssids.data ?? []).map((s) => s.name))

  async function add(n: string) {
    const v = n.trim()
    if (!v || existing.has(v)) return
    try {
      await save.mutateAsync({ name: v })
      setName('')
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <Dialog open onClose={onClose} title="SSID milik organisasi" description="Jaringan dengan SSID ini ditandai sebagai milik kita. AP juga dikenali otomatis bila MAC-nya terisi di data perangkat.">
      <div className="space-y-3">
        {canWrite && (
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void add(name) }}>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nama SSID" maxLength={32} />
            <Button type="submit" disabled={!name.trim() || save.isPending}><Plus /> Tambah</Button>
          </form>
        )}
        <ul className="divide-y rounded-lg border">
          {(ssids.data ?? []).map((s) => (
            <li key={s.id} className="flex items-center justify-between px-3 py-2 text-sm">
              <span className="font-medium">{s.name}</span>
              {canWrite && (
                <Button size="icon" variant="ghost" className="text-destructive" aria-label={`Hapus ${s.name}`} onClick={() => del.mutate(s.id)}><Trash2 /></Button>
              )}
            </li>
          ))}
          {!ssids.data?.length && <li className="px-3 py-2 text-sm text-muted-foreground">Belum ada SSID.</li>}
        </ul>
        {canWrite && suggestions.filter((s) => !existing.has(s)).length > 0 && (
          <div>
            <div className="mb-1 text-xs text-muted-foreground">SSID terkuat dari scan (klik untuk menambah):</div>
            <div className="flex flex-wrap gap-1.5">
              {suggestions.filter((s) => !existing.has(s)).slice(0, 12).map((s) => (
                <button key={s} type="button" onClick={() => add(s)} className="rounded-full border px-2.5 py-0.5 text-xs hover:bg-muted">+ {s}</button>
              ))}
            </div>
          </div>
        )}
      </div>
    </Dialog>
  )
}
