import { useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { Building2, Layers, Pencil, Plus, Trash2 } from 'lucide-react'
import { PageContainer } from '@/components/layout/AppLayout'
import { EmptyState, PageHeader, PageLoader } from '@/components/ui/misc'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ConfirmDialog, Dialog } from '@/components/ui/dialog'
import { Field, Input, Textarea } from '@/components/ui/input'
import { useAuth } from '@/features/auth/AuthProvider'
import { useBuildings, useDeleteBuilding, useSaveBuilding, type Building } from '@/features/api'
import { errorMessage } from '@/lib/utils'

export function BuildingDialog({ open, onClose, building }: { open: boolean; onClose: () => void; building?: Building | null }) {
  const save = useSaveBuilding()
  const [name, setName] = useState(building?.name ?? '')
  const [address, setAddress] = useState(building?.address ?? '')
  const [notes, setNotes] = useState(building?.notes ?? '')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    try {
      await save.mutateAsync({ id: building?.id, name: name.trim(), address: address || null, notes: notes || null })
      toast.success(building ? 'Gedung diperbarui' : 'Gedung ditambahkan')
      onClose()
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title={building ? 'Edit gedung' : 'Tambah gedung'}>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <Field label="Nama gedung">
          <Input value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
        </Field>
        <Field label="Alamat">
          <Input value={address} onChange={(e) => setAddress(e.target.value)} />
        </Field>
        <Field label="Catatan">
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>Batal</Button>
          <Button type="submit" disabled={save.isPending}>{save.isPending ? 'Menyimpan…' : 'Simpan'}</Button>
        </div>
      </form>
    </Dialog>
  )
}

export default function BuildingsPage() {
  const { canWrite, isAdmin } = useAuth()
  const { data, isLoading, error } = useBuildings()
  const del = useDeleteBuilding()
  const [editing, setEditing] = useState<Building | null | undefined>(undefined)
  const [deleting, setDeleting] = useState<Building | null>(null)

  return (
    <PageContainer>
      <PageHeader
        title="Gedung & Denah"
        description="Kelola gedung, lantai, dan denah jaringan."
        actions={canWrite && <Button onClick={() => setEditing(null)}><Plus /> Tambah gedung</Button>}
      />
      {isLoading ? (
        <PageLoader />
      ) : error ? (
        <p className="text-sm text-destructive">{errorMessage(error)}</p>
      ) : !data?.length ? (
        <EmptyState
          icon={<Building2 className="size-8" />}
          title="Belum ada gedung"
          description="Tambahkan gedung pertama, lalu buat lantai dan unggah denahnya."
          action={canWrite && <Button onClick={() => setEditing(null)}><Plus /> Tambah gedung</Button>}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.map((b) => (
            <Card key={b.id} className="group flex flex-col p-5 transition-shadow hover:shadow-md">
              <Link to={`/buildings/${b.id}`} className="flex-1">
                <div className="flex items-start gap-3">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-primary">
                    <Building2 className="size-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="truncate font-semibold">{b.name}</h3>
                    <p className="truncate text-sm text-muted-foreground">{b.address || 'Tanpa alamat'}</p>
                  </div>
                </div>
                <p className="mt-4 flex items-center gap-1.5 text-sm text-muted-foreground">
                  <Layers className="size-4" /> {b.floors?.[0]?.count ?? 0} lantai
                </p>
              </Link>
              {(canWrite || isAdmin) && (
                <div className="mt-4 flex gap-2 border-t pt-3">
                  {canWrite && <Button size="sm" variant="ghost" onClick={() => setEditing(b)}><Pencil /> Edit</Button>}
                  {isAdmin && <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setDeleting(b)}><Trash2 /> Hapus</Button>}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
      {editing !== undefined && <BuildingDialog open onClose={() => setEditing(undefined)} building={editing} />}
      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Hapus gedung?"
        message={`Gedung "${deleting?.name}" beserta semua lantai, ruangan, dan kabelnya akan dihapus. Perangkat tetap ada di inventaris tanpa lokasi. Tindakan ini tidak bisa dibatalkan.`}
        loading={del.isPending}
        onConfirm={async () => {
          try {
            await del.mutateAsync(deleting!.id)
            toast.success('Gedung dihapus')
            setDeleting(null)
          } catch (err) {
            toast.error(errorMessage(err))
          }
        }}
      />
    </PageContainer>
  )
}
