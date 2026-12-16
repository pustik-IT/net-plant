import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Camera, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/AuthProvider'
import { useSaveDevice, type Device } from '@/features/api'
import { removeFile, signedUrl, uploadFile } from '@/lib/storage'
import { errorMessage } from '@/lib/utils'

export function DevicePhoto({ device }: { device: Device }) {
  const { canWrite, organization } = useAuth()
  const save = useSaveDevice()
  const qc = useQueryClient()
  const url = useQuery({
    queryKey: ['photo', device.photo_path],
    enabled: !!device.photo_path,
    staleTime: 50 * 60_000,
    queryFn: () => signedUrl('device-photos', device.photo_path),
  })

  async function onFile(file: File | undefined) {
    if (!file || !organization) return
    if (file.size > 5 * 1024 * 1024) return toast.error('Ukuran foto maksimal 5 MB')
    try {
      const path = await uploadFile('device-photos', organization.id, device.id, file)
      await save.mutateAsync({ id: device.id, photo_path: path })
      await removeFile('device-photos', device.photo_path)
      qc.invalidateQueries({ queryKey: ['photo'] })
      toast.success('Foto diunggah')
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {device.photo_path && url.data ? (
        <img src={url.data} alt={device.name} className="max-h-56 w-full rounded-lg border object-cover" />
      ) : (
        <div className="flex h-32 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">Belum ada foto</div>
      )}
      {canWrite && (
        <div className="flex gap-2">
          <label className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-md border px-3 text-xs hover:bg-muted">
            <Camera className="size-4" /> {device.photo_path ? 'Ganti foto' : 'Unggah foto'}
            <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
          </label>
          {device.photo_path && (
            <Button
              size="sm"
              variant="ghost"
              className="text-destructive"
              onClick={async () => {
                await removeFile('device-photos', device.photo_path)
                await save.mutateAsync({ id: device.id, photo_path: null })
              }}
            >
              <Trash2 /> Hapus
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
