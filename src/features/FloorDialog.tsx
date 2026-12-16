import { useState } from 'react'
import { toast } from 'sonner'
import { ImageUp } from 'lucide-react'
import { Dialog } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/input'
import { useAuth } from '@/features/auth/AuthProvider'
import { useSaveFloor, type Floor } from '@/features/api'
import { removeFile, uploadFile } from '@/lib/storage'
import { errorMessage } from '@/lib/utils'

function imageSize(file: File): Promise<{ w: number; h: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      resolve({ w: img.naturalWidth || 1000, h: img.naturalHeight || 700 })
      URL.revokeObjectURL(url)
    }
    img.onerror = () => reject(new Error('Gambar tidak dapat dibaca'))
    img.src = url
  })
}

export function FloorDialog({ open, onClose, buildingId, floor }: { open: boolean; onClose: () => void; buildingId: string; floor?: Floor | null }) {
  const { organization } = useAuth()
  const save = useSaveFloor()
  const [name, setName] = useState(floor?.name ?? '')
  const [level, setLevel] = useState(String(floor?.level ?? 1))
  const [widthM, setWidthM] = useState(String(floor?.width_m ?? 40))
  const [heightM, setHeightM] = useState(String(floor?.height_m ?? 25))
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!organization) return
    setBusy(true)
    try {
      const w = Number(widthM)
      let h = Number(heightM)
      let scale = floor?.scale_px_per_m ?? 20
      let floorplan_path = floor?.floorplan_path ?? null
      if (file) {
        const size = await imageSize(file)
        // skala awal: lebar gambar dipetakan ke lebar gedung (bisa dikalibrasi ulang di editor)
        scale = size.w / w
        h = Math.round((size.h / scale) * 100) / 100
        floorplan_path = await uploadFile('floorplans', organization.id, buildingId, file)
        if (floor?.floorplan_path) await removeFile('floorplans', floor.floorplan_path)
      } else if (!floorplan_path) {
        scale = 20 // tanpa denah: 20 px per meter
      }
      await save.mutateAsync({
        id: floor?.id,
        building_id: buildingId,
        name: name.trim(),
        level: Number(level),
        width_m: w,
        height_m: h,
        scale_px_per_m: Math.round(scale * 10000) / 10000,
        floorplan_path,
      })
      toast.success(floor ? 'Lantai diperbarui' : 'Lantai ditambahkan')
      onClose()
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title={floor ? 'Edit lantai' : 'Tambah lantai'}>
      <form onSubmit={submit} className="grid grid-cols-2 gap-3">
        <Field label="Nama lantai" className="col-span-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Lantai 1" required autoFocus />
        </Field>
        <Field label="Level">
          <Input type="number" value={level} onChange={(e) => setLevel(e.target.value)} required />
        </Field>
        <div />
        <Field label="Lebar gedung (m)">
          <Input type="number" step="0.1" min="1" value={widthM} onChange={(e) => setWidthM(e.target.value)} required />
        </Field>
        <Field label="Panjang gedung (m)">
          <Input type="number" step="0.1" min="1" value={heightM} onChange={(e) => setHeightM(e.target.value)} disabled={!!file} required />
        </Field>
        <Field label="Gambar denah (PNG/JPG/WEBP/SVG, maks 15 MB)" className="col-span-2">
          <label className="flex cursor-pointer items-center gap-3 rounded-md border border-dashed p-3 text-sm hover:bg-muted">
            <ImageUp className="size-5 text-muted-foreground" />
            <span className="truncate">{file ? file.name : floor?.floorplan_path ? 'Ganti denah…' : 'Pilih file denah…'}</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              className="hidden"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </label>
          <p className="text-xs text-muted-foreground">
            Panjang dihitung otomatis dari rasio gambar. Untuk akurasi, lakukan kalibrasi skala di editor denah.
          </p>
        </Field>
        <div className="col-span-2 flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>Batal</Button>
          <Button type="submit" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan'}</Button>
        </div>
      </form>
    </Dialog>
  )
}
