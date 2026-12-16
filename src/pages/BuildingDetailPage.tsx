import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { ArrowLeft, Image as ImageIcon, Layers, Map, Pencil, Plus, Trash2 } from 'lucide-react'
import { PageContainer } from '@/components/layout/AppLayout'
import { EmptyState, PageHeader, PageLoader, tableCls } from '@/components/ui/misc'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/dialog'
import { useAuth } from '@/features/auth/AuthProvider'
import { useBuilding, useDeleteFloor, useDevices, useFloors, type Floor } from '@/features/api'
import { FloorDialog } from '@/features/FloorDialog'
import { BuildingDialog } from '@/pages/BuildingsPage'
import { errorMessage } from '@/lib/utils'

export default function BuildingDetailPage() {
  const { buildingId = '' } = useParams()
  const navigate = useNavigate()
  const { canWrite, isAdmin } = useAuth()
  const building = useBuilding(buildingId)
  const floors = useFloors(buildingId)
  const devices = useDevices()
  const del = useDeleteFloor()
  const [editing, setEditing] = useState<Floor | null | undefined>(undefined)
  const [deleting, setDeleting] = useState<Floor | null>(null)
  const [editBuilding, setEditBuilding] = useState(false)

  if (building.isLoading) return <PageLoader />
  if (building.error || !building.data)
    return <PageContainer><p className="text-sm text-destructive">Gedung tidak ditemukan.</p></PageContainer>

  const countOn = (floorId: string, type?: string) =>
    devices.data?.filter((d) => d.floor_id === floorId && (!type || d.type === type)).length ?? 0

  return (
    <PageContainer>
      <Link to="/buildings" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Semua gedung
      </Link>
      <PageHeader
        title={building.data.name}
        description={building.data.address || undefined}
        actions={
          canWrite && (
            <>
              <Button variant="outline" onClick={() => setEditBuilding(true)}><Pencil /> Edit gedung</Button>
              <Button onClick={() => setEditing(null)}><Plus /> Tambah lantai</Button>
            </>
          )
        }
      />
      {building.data.notes && <p className="-mt-3 mb-6 text-sm text-muted-foreground">{building.data.notes}</p>}
      {floors.isLoading ? (
        <PageLoader />
      ) : !floors.data?.length ? (
        <EmptyState
          icon={<Layers className="size-8" />}
          title="Belum ada lantai"
          description="Tambahkan lantai dan unggah gambar denah untuk mulai memetakan perangkat."
          action={canWrite && <Button onClick={() => setEditing(null)}><Plus /> Tambah lantai</Button>}
        />
      ) : (
        <div className={tableCls.wrap}>
          <table className={tableCls.tableActions}>
            <thead>
              <tr>
                <th className={tableCls.th}>Lantai</th>
                <th className={tableCls.th}>Level</th>
                <th className={tableCls.th}>Ukuran</th>
                <th className={tableCls.th}>Denah</th>
                <th className={tableCls.th}>AP</th>
                <th className={tableCls.th}>Perangkat</th>
                <th className={tableCls.th} />
              </tr>
            </thead>
            <tbody>
              {floors.data.map((f) => (
                <tr key={f.id} className="hover:bg-muted/40">
                  <td className={tableCls.td}>
                    <button className="font-medium hover:text-primary" onClick={() => navigate(`/floors/${f.id}`)}>{f.name}</button>
                  </td>
                  <td className={tableCls.td}>{f.level}</td>
                  <td className={tableCls.td}>{f.width_m} × {f.height_m} m</td>
                  <td className={tableCls.td}>
                    {f.floorplan_path ? <ImageIcon className="size-4 text-primary" /> : <span className="text-xs text-muted-foreground">Grid</span>}
                  </td>
                  <td className={tableCls.td}>{countOn(f.id, 'access_point')}</td>
                  <td className={tableCls.td}>{countOn(f.id)}</td>
                  <td className={`${tableCls.td} text-right`}>
                    <div className="flex justify-end gap-1">
                      <Button size="sm" onClick={() => navigate(`/floors/${f.id}`)}><Map /> Buka denah</Button>
                      {canWrite && <Button size="icon" variant="ghost" onClick={() => setEditing(f)} aria-label="Edit"><Pencil /></Button>}
                      {isAdmin && <Button size="icon" variant="ghost" className="text-destructive" onClick={() => setDeleting(f)} aria-label="Hapus"><Trash2 /></Button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing !== undefined && <FloorDialog open onClose={() => setEditing(undefined)} buildingId={buildingId} floor={editing} />}
      {editBuilding && <BuildingDialog open onClose={() => setEditBuilding(false)} building={building.data} />}
      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Hapus lantai?"
        message={`Lantai "${deleting?.name}" beserta ruangan dan kabelnya akan dihapus. Perangkat tetap ada di inventaris tanpa lokasi.`}
        loading={del.isPending}
        onConfirm={async () => {
          try {
            await del.mutateAsync(deleting!.id)
            toast.success('Lantai dihapus')
            setDeleting(null)
          } catch (err) {
            toast.error(errorMessage(err))
          }
        }}
      />
    </PageContainer>
  )
}
