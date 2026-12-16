import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Download, FileSpreadsheet, MapPin, Plus, QrCode, Search, Server, Trash2, Upload } from 'lucide-react'
import { PageContainer } from '@/components/layout/AppLayout'
import { EmptyState, PageHeader, PageLoader, tableCls } from '@/components/ui/misc'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { ConfirmDialog, Dialog } from '@/components/ui/dialog'
import { Input, Select } from '@/components/ui/input'
import { useAuth } from '@/features/auth/AuthProvider'
import { useBuildings, useDeleteDevice, useDeviceMonitor, useDevices, useFloors, type DeviceWithRelations } from '@/features/api'
import { DeviceForm } from '@/features/devices/DeviceForm'
import { DeviceDetailDialog } from '@/features/devices/DeviceDetailDialog'
import { ImportDialog } from '@/features/devices/ImportDialog'
import { LabelsDialog } from '@/features/labels/LabelsDialog'
import { MonitorDot } from '@/features/monitor/MonitorDot'
import { DEVICE_TYPE_COLOR, DEVICE_TYPE_LABEL, STATUS_LABEL, STATUS_TONE } from '@/lib/constants'
import { exportInventoryCsv, exportInventoryXlsx } from '@/lib/exporters'
import { Constants } from '@/types/database.types'
import { errorMessage } from '@/lib/utils'

type SortKey = 'name' | 'type' | 'brand' | 'ip_address' | 'location' | 'status'
const PAGE_SIZE = 25

function location(d: DeviceWithRelations) {
  return [d.floors?.buildings?.name, d.floors?.name, d.rooms?.name].filter(Boolean).join(' · ')
}

/** Urutkan IP secara numerik */
function ipKey(ip: unknown) {
  const s = ip ? String(ip) : ''
  const parts = s.split('.')
  return parts.length === 4 ? parts.map((p) => p.padStart(3, '0')).join('.') : s
}

export default function InventoryPage() {
  const navigate = useNavigate()
  const { canWrite, isAdmin } = useAuth()
  const devices = useDevices()
  const monitor = useDeviceMonitor()
  const monMap = new Map((monitor.data ?? []).map((m) => [m.device_id, m]))
  const buildings = useBuildings()
  const floors = useFloors()
  const del = useDeleteDevice()

  const [q, setQ] = useState('')
  const [fBuilding, setFBuilding] = useState('')
  const [fFloor, setFFloor] = useState('')
  const [fType, setFType] = useState('')
  const [fStatus, setFStatus] = useState('')
  const [fBrand, setFBrand] = useState('')
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'name', dir: 1 })
  const [page, setPage] = useState(0)
  const [adding, setAdding] = useState(false)
  const [importing, setImporting] = useState(false)
  const [labelsOpen, setLabelsOpen] = useState(false)
  const [params, setParams] = useSearchParams()
  // Tautan langsung /inventory?device=<id> (dari dashboard, label QR, dll.)
  const detailId = params.get('device')
  const setDetailId = (id: string | null) =>
    setParams((p) => {
      const n = new URLSearchParams(p)
      if (id) n.set('device', id)
      else n.delete('device')
      return n
    })
  const [deleting, setDeleting] = useState<DeviceWithRelations | null>(null)

  const brands = useMemo(() => [...new Set((devices.data ?? []).map((d) => d.brand).filter((b): b is string => !!b))].sort(), [devices.data])

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase()
    const list = (devices.data ?? []).filter((d) => {
      if (fBuilding && d.floors?.building_id !== fBuilding) return false
      if (fFloor && (fFloor === 'none' ? d.floor_id : d.floor_id !== fFloor)) return false
      if (fType && d.type !== fType) return false
      if (fStatus && d.status !== fStatus) return false
      if (fBrand && d.brand !== fBrand) return false
      if (term) {
        const hay = [d.name, d.mac_address, d.ip_address, d.serial_number, d.model, d.brand].map((x) => (x ? String(x).toLowerCase() : '')).join(' ')
        if (!hay.includes(term)) return false
      }
      return true
    })
    const val = (d: DeviceWithRelations): string => {
      switch (sort.key) {
        case 'ip_address': return ipKey(d.ip_address)
        case 'location': return location(d)
        case 'type': return DEVICE_TYPE_LABEL[d.type]
        case 'status': return STATUS_LABEL[d.status]
        default: return String(d[sort.key] ?? '')
      }
    }
    return list.sort((a, b) => val(a).localeCompare(val(b), 'id', { numeric: true }) * sort.dir)
  }, [devices.data, q, fBuilding, fFloor, fType, fStatus, fBrand, sort])

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const current = Math.min(page, pages - 1)
  const visible = filtered.slice(current * PAGE_SIZE, current * PAGE_SIZE + PAGE_SIZE)
  const detail = devices.data?.find((d) => d.id === detailId) ?? null

  const Th = ({ k, children }: { k: SortKey; children: React.ReactNode }) => (
    <th className={tableCls.th}>
      <button
        className="inline-flex items-center gap-1 hover:text-foreground"
        onClick={() => setSort((s) => ({ key: k, dir: s.key === k ? ((-s.dir) as 1 | -1) : 1 }))}
      >
        {children}
        {sort.key === k && (sort.dir === 1 ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}
      </button>
    </th>
  )

  const resetPage = <T,>(fn: (v: T) => void) => (v: T) => {
    fn(v)
    setPage(0)
  }

  return (
    <PageContainer>
      <PageHeader
        title="Inventaris Perangkat"
        description={`${devices.data?.length ?? 0} perangkat terdaftar`}
        actions={
          <>
            <Button variant="outline" onClick={() => setLabelsOpen(true)} disabled={!filtered.length}><QrCode /> Label QR</Button>
            <Button variant="outline" onClick={() => exportInventoryCsv(filtered)} disabled={!filtered.length}><Download /> CSV</Button>
            <Button variant="outline" onClick={() => exportInventoryXlsx(filtered).catch((e) => toast.error(errorMessage(e)))} disabled={!filtered.length}>
              <FileSpreadsheet /> Excel
            </Button>
            {canWrite && <Button variant="outline" onClick={() => setImporting(true)}><Upload /> Import</Button>}
            {canWrite && <Button onClick={() => setAdding(true)}><Plus /> Tambah</Button>}
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-7">
        <div className="relative col-span-2 md:col-span-3 xl:col-span-2">
          <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
          <Input className="pl-8" placeholder="Cari nama, MAC, IP, serial…" value={q} onChange={(e) => resetPage(setQ)(e.target.value)} />
        </div>
        <Select value={fBuilding} onChange={(e) => { resetPage(setFBuilding)(e.target.value); setFFloor('') }}>
          <option value="">Semua gedung</option>
          {buildings.data?.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </Select>
        <Select value={fFloor} onChange={(e) => resetPage(setFFloor)(e.target.value)}>
          <option value="">Semua lantai</option>
          <option value="none">Belum ditempatkan</option>
          {floors.data?.filter((f) => !fBuilding || f.building_id === fBuilding).map((f) => <option key={f.id} value={f.id}>{f.buildings?.name} · {f.name}</option>)}
        </Select>
        <Select value={fType} onChange={(e) => resetPage(setFType)(e.target.value)}>
          <option value="">Semua tipe</option>
          {Constants.public.Enums.device_type.map((t) => <option key={t} value={t}>{DEVICE_TYPE_LABEL[t]}</option>)}
        </Select>
        <Select value={fStatus} onChange={(e) => resetPage(setFStatus)(e.target.value)}>
            <option value="">Semua status</option>
            {Constants.public.Enums.device_status.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </Select>
        <Select value={fBrand} onChange={(e) => resetPage(setFBrand)(e.target.value)}>
          <option value="">Semua merek</option>
          {brands.map((b) => <option key={b}>{b}</option>)}
        </Select>
      </div>

      {devices.isLoading ? (
        <PageLoader />
      ) : devices.error ? (
        <p className="text-sm text-destructive">{errorMessage(devices.error)}</p>
      ) : !filtered.length ? (
        <EmptyState icon={<Server className="size-8" />} title="Tidak ada perangkat" description="Ubah filter, tambah perangkat, atau import dari CSV/Excel." />
      ) : (
        <>
          <div className={tableCls.wrap}>
            <table className={tableCls.tableActions}>
              <thead>
                <tr>
                  <Th k="name">Nama</Th>
                  <Th k="type">Tipe</Th>
                  <Th k="brand">Merek / Model</Th>
                  <th className={tableCls.th}>MAC</th>
                  <Th k="ip_address">IP</Th>
                  <Th k="location">Lokasi</Th>
                  <th className={tableCls.th}>Channel</th>
                  <Th k="status">Status</Th>
                  <th className={tableCls.th}>Jaringan</th>
                  <th className={tableCls.th} />
                </tr>
              </thead>
              <tbody>
                {visible.map((d) => (
                  <tr key={d.id} className="cursor-pointer hover:bg-muted/40" onClick={() => setDetailId(d.id)}>
                    <td className={`${tableCls.td} font-medium`}>{d.name}</td>
                    <td className={tableCls.td}>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="size-2.5 rounded-full" style={{ background: DEVICE_TYPE_COLOR[d.type] }} />
                        {DEVICE_TYPE_LABEL[d.type]}
                      </span>
                    </td>
                    <td className={tableCls.td}>{[d.brand, d.model].filter(Boolean).join(' ') || '—'}</td>
                    <td className={`${tableCls.td} font-mono text-xs`}>{d.mac_address ?? '—'}</td>
                    <td className={`${tableCls.td} font-mono text-xs`}>{d.ip_address ? String(d.ip_address) : '—'}</td>
                    <td className={`${tableCls.td} min-w-48 whitespace-normal`}>{location(d) || <span className="text-muted-foreground">Belum ditempatkan</span>}</td>
                    <td className={tableCls.td}>
                      <div className="flex gap-1">
                        {[...d.ap_radios].sort((a, b) => a.band.localeCompare(b.band)).map((r) => (
                          <Badge key={r.id} tone="blue" title={`${r.band} · ${r.channel_width} MHz`}>{r.band.replace('GHz', '')}:{r.channel}</Badge>
                        ))}
                      </div>
                    </td>
                    <td className={tableCls.td}><Badge tone={STATUS_TONE[d.status]}>{STATUS_LABEL[d.status]}</Badge></td>
                    <td className={tableCls.td}>{d.ip_address ? <MonitorDot row={monMap.get(d.id)} /> : <span className="text-xs text-muted-foreground">—</span>}</td>
                    <td className={`${tableCls.td} text-right`} onClick={(e) => e.stopPropagation()}>
                      <div className="flex justify-end">
                        {d.floor_id && (
                          <Button size="icon" variant="ghost" title="Lihat di denah" onClick={() => navigate(`/floors/${d.floor_id}?highlight=${d.id}`)}>
                            <MapPin />
                          </Button>
                        )}
                        {isAdmin && (
                          <Button size="icon" variant="ghost" className="text-destructive" title="Hapus" onClick={() => setDeleting(d)}>
                            <Trash2 />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex items-center justify-between text-sm text-muted-foreground">
            <span>
              {current * PAGE_SIZE + 1}–{Math.min(filtered.length, (current + 1) * PAGE_SIZE)} dari {filtered.length}
            </span>
            <div className="flex items-center gap-1">
              <Button size="icon" variant="outline" disabled={current === 0} onClick={() => setPage(current - 1)} aria-label="Sebelumnya"><ChevronLeft /></Button>
              <span className="px-2">{current + 1} / {pages}</span>
              <Button size="icon" variant="outline" disabled={current >= pages - 1} onClick={() => setPage(current + 1)} aria-label="Berikutnya"><ChevronRight /></Button>
            </div>
          </div>
        </>
      )}

      {adding && (
        <Dialog open onClose={() => setAdding(false)} title="Tambah perangkat" className="max-w-2xl">
          <DeviceForm onSaved={() => setAdding(false)} onCancel={() => setAdding(false)} />
        </Dialog>
      )}
      {importing && <ImportDialog open onClose={() => setImporting(false)} />}
      <DeviceDetailDialog device={detail} onClose={() => setDetailId(null)} />
      {labelsOpen && <LabelsDialog onClose={() => setLabelsOpen(false)} deviceIds={filtered.map((d) => d.id)} />}
      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Hapus perangkat?"
        message={`"${deleting?.name}" beserta data channel-nya akan dihapus permanen. Kabel yang terhubung tetap ada tanpa ujung perangkat.`}
        loading={del.isPending}
        onConfirm={async () => {
          try {
            await del.mutateAsync(deleting!.id)
            toast.success('Perangkat dihapus')
            setDeleting(null)
          } catch (err) {
            toast.error(errorMessage(err))
          }
        }}
      />
    </PageContainer>
  )
}
