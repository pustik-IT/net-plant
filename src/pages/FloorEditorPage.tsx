import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  ArrowLeft, Cable as CableIcon, Check, Download, FileText, Hand, Loader2, Magnet, Maximize, MousePointer2, Redo2,
  Ruler, Scaling, Square, Undo2, ZoomIn, ZoomOut, PanelLeft, BrickWall, Crosshair, X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/input'
import { PageLoader } from '@/components/ui/misc'
import { useAuth } from '@/features/auth/AuthProvider'
import { useApModels, useCables, useDevices, useFloor, useFloorRealtime, useNetworkModels, useRooms, useSaveFloor, useWalls } from '@/features/api'
import { FloorCanvas, type FloorCanvasHandle } from '@/features/editor/FloorCanvas'
import { useFloorActions, useSavingState } from '@/features/editor/actions'
import { CablePanel, CalibrateDialog, DevicePanel, NewCableDialog, NewRoomDialog, RoomPanel, WallPanel } from '@/features/editor/Panels'
import { useEditor, type ColorMode, type LayerKey, type Tool } from '@/stores/editor'
import { signedUrl } from '@/lib/storage'
import { CABLE_COLOR, DEVICE_TYPE_COLOR, DEVICE_TYPE_LABEL, STATUS_COLOR, STATUS_LABEL } from '@/lib/constants'
import { channelColor, conflictedRadioIds, findConflicts, type Band, type RadioForConflict } from '@/lib/channel-utils'
import { downloadDataUrl, exportFloorPdf, slug } from '@/lib/exporters'
import { cn, errorMessage } from '@/lib/utils'
import type { Point } from '@/lib/geometry'
import { Constants, type Enums } from '@/types/database.types'
import { ENVIRONMENTS, SIGNAL_LEVELS, type Environment } from '@/lib/coverage'
import { useModelMap } from '@/features/coverage/useCoverage'
import { CATALOG_TYPES, CatalogPicker } from '@/features/editor/CatalogPicker'
import { useCoverageSettings } from '@/stores/coverage'
import { MATERIALS, type Material } from '@/lib/walls'
import { useSurvey } from '@/features/survey/useSurvey'
import { SurveyPointDialog } from '@/features/survey/SurveyPointDialog'
import { SurveyPanel } from '@/features/survey/SurveyPanel'
import { advice } from '@/lib/survey'

const TOOLS: { tool: Tool; label: string; icon: typeof Hand; key: string; write?: boolean }[] = [
  { tool: 'select', label: 'Pilih / geser', icon: MousePointer2, key: 'V' },
  { tool: 'cable', label: 'Gambar kabel', icon: CableIcon, key: 'C', write: true },
  { tool: 'room', label: 'Gambar ruangan', icon: Square, key: 'R', write: true },
  { tool: 'wall', label: 'Gambar dinding', icon: BrickWall, key: 'W', write: true },
  { tool: 'survey', label: 'Titik survey', icon: Crosshair, key: 'S', write: true },
  { tool: 'measure', label: 'Ukur jarak', icon: Ruler, key: 'M' },
  { tool: 'calibrate', label: 'Kalibrasi skala', icon: Scaling, key: 'K', write: true },
]

const TOOL_HINT: Record<Tool, string> = {
  select: 'Klik objek untuk melihat detail. Seret perangkat untuk memindahkan, seret area kosong untuk menggeser denah, scroll untuk zoom.',
  device: 'Klik/ketuk di denah untuk menaruh perangkat baru, atau seret dari panel kiri.',
  cable: 'Klik perangkat asal → klik titik belok → klik perangkat tujuan. Klik ganda untuk selesai tanpa tujuan. Esc untuk batal.',
  room: 'Klik sudut-sudut ruangan. Klik titik pertama atau klik ganda untuk menutup. Esc untuk batal.',
  wall: 'Pilih material, klik titik-titik sepanjang dinding, klik ganda untuk selesai. Dinding dipakai menghitung redaman sinyal. Esc untuk batal.',
  survey: 'Klik titik tempat Anda mengukur sinyal di lapangan, lalu isi dBm terukur atau impor hasil scan. Hasilnya dibandingkan dengan prediksi heatmap.',
  measure: 'Klik dua titik untuk mengukur jarak.',
  calibrate: 'Klik dua titik yang jarak sebenarnya Anda ketahui (mis. panjang dinding).',
}

const LAYER_LABEL: Record<LayerKey, string> = { rooms: 'Ruangan', walls: 'Dinding', survey: 'Titik survey', devices: 'Perangkat', cables: 'Kabel', labels: 'Label', coverage: 'Coverage AP' }

export default function FloorEditorPage() {
  const { floorId = '' } = useParams()
  const [params] = useSearchParams()
  const highlightId = params.get('highlight')
  const { canWrite } = useAuth()
  const floorQ = useFloor(floorId)
  const devicesQ = useDevices()
  const cablesQ = useCables(floorId)
  const roomsQ = useRooms(floorId)
  const saveFloor = useSaveFloor()
  useFloorRealtime(floorId)

  const canvasRef = useRef<FloorCanvasHandle>(null)
  const [cableDraft, setCableDraft] = useState<{ path: Point[]; from: string | null; to: string | null } | null>(null)
  const [roomDraft, setRoomDraft] = useState<Point[] | null>(null)
  const [calibratePx, setCalibratePx] = useState<number | null>(null)
  const [surveyPos, setSurveyPos] = useState<Point | null>(null)
  const isNarrow = () => typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches
  const [showPalette, setShowPalette] = useState(() => !isNarrow())
  const closePaletteOnMobile = () => { if (isNarrow()) setShowPalette(false) }
  const saving = useSavingState()
  const modelMap = useModelMap()
  const { band: covBand, setBand: setCovBand } = useCoverageSettings()

  const ed = useEditor()
  const { tool, setTool, selection, select, layers, toggleLayer, snap, setSnap, gridM, setGridM, colorMode, setColorMode,
    conflictThresholdM, past, future, undo, redo, resetDraft, resetHistory, newDeviceType, setNewDeviceType, newModelId, placeDeviceId, setPlaceDevice } = ed
  const apCatalog = useApModels()
  const netCatalog = useNetworkModels()
  const catalog = useMemo(() => ({ ap: apCatalog.data ?? [], net: netCatalog.data ?? [] }), [apCatalog.data, netCatalog.data])
  const pickedModel = newModelId ? [...catalog.ap, ...catalog.net].find((m) => m.id === newModelId) : undefined

  const cableParam = params.get('cable')
  useEffect(() => {
    resetHistory()
    if (highlightId) select({ kind: 'device', id: highlightId })
    else if (cableParam) select({ kind: 'cable', id: cableParam }) // tautan dari label QR kabel
  }, [floorId, highlightId, cableParam, resetHistory, select])

  const imageQ = useQuery({
    queryKey: ['floorplan', floorQ.data?.floorplan_path],
    enabled: !!floorQ.data?.floorplan_path,
    staleTime: 50 * 60_000,
    queryFn: () => signedUrl('floorplans', floorQ.data?.floorplan_path, 3600),
  })

  const floor = floorQ.data
  const devices = useMemo(() => (devicesQ.data ?? []).filter((d) => d.floor_id === floorId), [devicesQ.data, floorId])
  const unplaced = useMemo(
    () => (devicesQ.data ?? []).filter((d) => !d.floor_id || (d.floor_id === floorId && (d.pos_x == null || d.pos_y == null))),
    [devicesQ.data, floorId],
  )
  const cables = useMemo(() => cablesQ.data ?? [], [cablesQ.data])
  const rooms = useMemo(() => roomsQ.data ?? [], [roomsQ.data])
  const wallsQ = useWalls(floorId)
  const walls = useMemo(() => wallsQ.data ?? [], [wallsQ.data])

  // Dinding pertama digambar → tawarkan mode "Dinding digambar" agar redaman tidak dihitung dua kali
  const prevWalls = useRef<number | null>(null)
  useEffect(() => {
    if (!wallsQ.isSuccess) return
    const env = floorQ.data?.environment
    if (prevWalls.current === 0 && walls.length > 0 && env && env !== 'walls' && canWrite) {
      toast('Dinding pertama digambar', {
        description: 'Gunakan lingkungan "Dinding digambar" agar redaman dihitung dari dinding, bukan perkiraan umum.',
        action: { label: 'Gunakan', onClick: () => saveFloor.mutate({ id: floorId, environment: 'walls' }) },
        duration: 10000,
      })
    }
    prevWalls.current = walls.length
  }, [walls.length, wallsQ.isSuccess, floorQ.data?.environment, floorId, canWrite, saveFloor])

  const surveyBand: Band = colorMode === 'status' ? covBand : (colorMode as Band)
  const survey = useSurvey(floorQ.data, devices, walls, modelMap, surveyBand, (floorQ.data?.environment ?? 'office') as Environment)
  const actions = useFloorActions(
    floor ?? ({ id: floorId, name: '', scale_px_per_m: 20 } as never),
    devices,
    cables,
    rooms,
  )

  // Deteksi bentrok channel di lantai ini
  const { conflictDeviceIds, conflictRadioIds, conflictCount } = useMemo(() => {
    const radios: RadioForConflict[] = devices.flatMap((d) =>
      d.ap_radios.map((r) => ({
        id: r.id, deviceId: d.id, deviceName: d.name, floorId: d.floor_id,
        position: d.pos_x != null && d.pos_y != null ? { x: Number(d.pos_x), y: Number(d.pos_y) } : null,
        band: r.band as Band, channel: r.channel, width: r.channel_width,
      })),
    )
    const conflicts = findConflicts(radios, conflictThresholdM, { [floorId]: Number(floor?.scale_px_per_m ?? 20) })
    const devIds = new Set<string>()
    conflicts.forEach((c) => {
      devIds.add(c.a.deviceId)
      devIds.add(c.b.deviceId)
    })
    return { conflictDeviceIds: devIds, conflictRadioIds: conflictedRadioIds(conflicts), conflictCount: conflicts.length }
  }, [devices, conflictThresholdM, floorId, floor?.scale_px_per_m])

  // Shortcut keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable) return
      if (document.querySelector('[role="dialog"]')) return
      const mod = e.ctrlKey || e.metaKey
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault()
        if (canWrite) void undo()
      } else if (mod && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) {
        e.preventDefault()
        if (canWrite) void redo()
      } else if (e.key === 'Escape') {
        resetDraft()
        select(null)
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selection && canWrite) {
        if (selection.kind === 'device') {
          const d = devices.find((x) => x.id === selection.id)
          if (d) void actions.unplaceDevice(d)
        } else if (selection.kind === 'cable') {
          const c = cables.find((x) => x.id === selection.id)
          if (c) void actions.deleteCable(c)
        } else if (selection.kind === 'wall') {
          const w = walls.find((x) => x.id === selection.id)
          if (w) void actions.deleteWall(w)
        }
      } else if (!mod) {
        const t = TOOLS.find((x) => x.key.toLowerCase() === e.key.toLowerCase())
        if (t && (!t.write || canWrite)) setTool(t.tool)
        if (e.key.toLowerCase() === 'a' && canWrite) setNewDeviceType('access_point')
        if (e.key === '0') canvasRef.current?.fit()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [canWrite, undo, redo, resetDraft, select, selection, devices, cables, walls, actions, setTool, setNewDeviceType])

  if (floorQ.isLoading || devicesQ.isLoading) return <PageLoader />
  if (!floor) return <div className="p-6 text-sm text-destructive">Lantai tidak ditemukan.</div>

  const selDevice = selection?.kind === 'device' ? devices.find((d) => d.id === selection.id) : undefined
  const selCable = selection?.kind === 'cable' ? cables.find((c) => c.id === selection.id) : undefined
  const selRoom = selection?.kind === 'room' ? rooms.find((r) => r.id === selection.id) : undefined
  const selWall = selection?.kind === 'wall' ? walls.find((w) => w.id === selection.id) : undefined
  const selSurvey = selection?.kind === 'survey' ? survey?.results.find((r) => r.id === selection.id) : undefined
  const totalCable = cables.reduce((s, c) => s + Number(c.length_m ?? 0), 0)

  function exportPng() {
    const url = canvasRef.current?.exportDataURL(2)
    if (url) downloadDataUrl(url, `denah-${slug(floor!.buildings?.name ?? 'gedung')}-${slug(floor!.name)}.png`)
  }
  function exportPdf() {
    const url = canvasRef.current?.exportDataURL(2)
    if (!url) return
    exportFloorPdf({ buildingName: floor!.buildings?.name ?? 'Gedung', floor: floor!, imageDataUrl: url, devices, cables })
  }

  const coverageBand: Band = colorMode === 'status' ? covBand : (colorMode as Band)
  const environment = floor.environment as Environment
  async function setEnvironment(env: Environment) {
    try {
      await saveFloor.mutateAsync({ id: floor!.id, environment: env })
      toast.success(`Lingkungan lantai: ${ENVIRONMENTS[env].label}`)
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  const usedChannels =
    colorMode !== 'status'
      ? [...new Set(devices.flatMap((d) => d.ap_radios.filter((r) => r.band === colorMode).map((r) => r.channel)))].sort((a, b) => a - b)
      : []

  return (
    <div className="flex h-full flex-col">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 border-b bg-card px-3 py-2">
        <Link to={`/buildings/${floor.building_id}`} className="flex items-center gap-1 rounded-md px-2 py-1 text-sm text-muted-foreground hover:bg-muted" title="Kembali">
          <ArrowLeft className="size-4" />
        </Link>
        <div className="mr-2 min-w-0">
          <p className="truncate text-sm font-semibold leading-tight">{floor.name}</p>
          <p className="truncate text-xs text-muted-foreground">{floor.buildings?.name}</p>
        </div>
        <button
          onClick={() => setShowPalette((v) => !v)}
          className={cn('flex items-center gap-1 rounded-md border px-2 py-1 text-xs hover:bg-muted md:border-0 md:p-1.5', showPalette && 'bg-accent')}
          title="Panel kiri: tambah perangkat, layer, coverage, survey"
          aria-label="Panel kiri"
        >
          <PanelLeft className="size-4" /><span className="md:hidden">Panel</span>
        </button>
        <div className="flex rounded-lg border p-0.5">
          {TOOLS.filter((t) => !t.write || canWrite).map((t) => (
            <button
              key={t.tool}
              title={`${t.label} (${t.key})`}
              onClick={() => setTool(t.tool)}
              className={cn('rounded-md p-1.5', tool === t.tool ? 'bg-primary text-primary-foreground' : 'hover:bg-muted')}
            >
              <t.icon className="size-4" />
            </button>
          ))}
        </div>
        {canWrite && (
          <div className="flex rounded-lg border p-0.5">
            <button title="Undo (Ctrl+Z)" disabled={!past.length} onClick={() => undo()} className="rounded-md p-1.5 hover:bg-muted disabled:opacity-30"><Undo2 className="size-4" /></button>
            <button title="Redo (Ctrl+Y)" disabled={!future.length} onClick={() => redo()} className="rounded-md p-1.5 hover:bg-muted disabled:opacity-30"><Redo2 className="size-4" /></button>
          </div>
        )}
        <div className="flex rounded-lg border p-0.5">
          <button title="Perkecil" onClick={() => canvasRef.current?.zoom(1 / 1.25)} className="rounded-md p-1.5 hover:bg-muted"><ZoomOut className="size-4" /></button>
          <button title="Perbesar" onClick={() => canvasRef.current?.zoom(1.25)} className="rounded-md p-1.5 hover:bg-muted"><ZoomIn className="size-4" /></button>
          <button title="Sesuaikan layar (0)" onClick={() => canvasRef.current?.fit()} className="rounded-md p-1.5 hover:bg-muted"><Maximize className="size-4" /></button>
        </div>
        <button
          title="Snap ke grid"
          onClick={() => setSnap(!snap)}
          className={cn('flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs', snap ? 'border-primary bg-accent text-primary' : 'hover:bg-muted')}
        >
          <Magnet className="size-4" /> Snap
        </button>
        <Select value={String(gridM)} onChange={(e) => setGridM(Number(e.target.value))} className="h-8 w-[5.5rem] text-xs" title="Ukuran grid snap">
          {[0.25, 0.5, 1, 2].map((g) => <option key={g} value={g}>{g} m</option>)}
        </Select>
        {tool === 'wall' && (
          <Select value={ed.wallMaterial} onChange={(e) => ed.setWallMaterial(e.target.value as Material)} className="h-8 w-48 text-xs" title="Material dinding">
            {(Object.keys(MATERIALS) as Material[]).map((m) => (
              <option key={m} value={m}>{MATERIALS[m].label} (−{MATERIALS[m].loss['2.4GHz']}/{MATERIALS[m].loss['5GHz']} dB)</option>
            ))}
          </Select>
        )}
        <Select value={colorMode} onChange={(e) => setColorMode(e.target.value as ColorMode)} className="h-8 w-56 text-xs" title="Mode warna">
          <option value="status">Warna: tipe perangkat</option>
          <option value="2.4GHz">Warna per channel 2.4 GHz</option>
          <option value="5GHz">Warna per channel 5 GHz</option>
          <option value="6GHz">Warna per channel 6 GHz</option>
        </Select>
        <div className="ml-auto flex items-center gap-2">
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            {saving ? <><Loader2 className="size-3.5 animate-spin" /> Menyimpan…</> : <><Check className="size-3.5 text-emerald-600" /> Tersimpan</>}
          </span>
          <Button size="sm" variant="outline" onClick={exportPng}><Download /> PNG</Button>
          <Button size="sm" variant="outline" onClick={exportPdf}><FileText /> PDF</Button>
        </div>
      </div>
      <div className="border-b bg-muted/40 px-4 py-1.5 text-xs text-muted-foreground">
        {placeDeviceId ? (
          <span className="flex flex-wrap items-center gap-2">
            Ketuk lokasi di denah untuk menaruh <b>{devicesQ.data?.find((d) => d.id === placeDeviceId)?.name}</b>.
            <button className="underline" onClick={() => setPlaceDevice(null)}>Batal</button>
          </span>
        ) : tool === 'device' ? (
          <>Klik/ketuk di denah untuk menaruh <b>{pickedModel ? `${pickedModel.brand} ${pickedModel.model}` : `${DEVICE_TYPE_LABEL[newDeviceType]} (generik)`}</b>{pickedModel && 'ports_rj45' in pickedModel ? ' — port dibuat otomatis dari spesifikasi' : ''}, atau seret dari panel kiri.</>
        ) : (
          TOOL_HINT[tool]
        )}
      </div>

      <div className="relative flex min-h-0 flex-1">
        {/* Palet kiri — panel tetap di desktop, laci geser di HP */}
        {showPalette && (
          <div className="absolute inset-0 z-20 bg-black/30 md:hidden" onClick={() => setShowPalette(false)} aria-hidden />
        )}
        {showPalette && (
          <aside className="absolute inset-y-0 left-0 z-30 w-72 max-w-[85vw] shrink-0 overflow-y-auto border-r bg-card p-3 shadow-xl md:static md:z-auto md:w-64 md:shadow-none">
            <div className="mb-3 flex items-center justify-between md:hidden">
              <span className="text-sm font-semibold">Panel denah</span>
              <button onClick={() => setShowPalette(false)} className="rounded-md p-1.5 hover:bg-muted" aria-label="Tutup panel"><X className="size-4" /></button>
            </div>
            {canWrite && (
              <section className="mb-5">
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Tambah perangkat</h4>
                <div className="grid grid-cols-2 gap-1.5">
                  {Constants.public.Enums.device_type.map((t) => (
                    <button
                      key={t}
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData('application/x-device-type', t)}
                      onClick={() => {
                        setNewDeviceType(t)
                        // switch/router/AP: biarkan panel terbuka agar model katalog bisa dipilih
                        if (!CATALOG_TYPES.includes(t)) closePaletteOnMobile()
                      }}
                      className={cn(
                        'flex items-center gap-1.5 rounded-md border px-2 py-1.5 text-left text-xs',
                        tool === 'device' && newDeviceType === t ? 'border-primary bg-accent' : 'hover:bg-muted',
                      )}
                      title="Klik lalu klik di denah, atau seret ke denah"
                    >
                      <span className="size-3 shrink-0 rounded-sm" style={{ background: DEVICE_TYPE_COLOR[t] }} />
                      <span className="truncate">{DEVICE_TYPE_LABEL[t]}</span>
                    </button>
                  ))}
                </div>
                {tool === 'device' && !placeDeviceId && CATALOG_TYPES.includes(newDeviceType) && (
                  <CatalogPicker
                    type={newDeviceType}
                    selectedId={newModelId}
                    onPick={(id) => {
                      setNewDeviceType(newDeviceType, id)
                      closePaletteOnMobile()
                    }}
                  />
                )}
              </section>
            )}
            {canWrite && unplaced.length > 0 && (
              <section className="mb-5">
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Belum ditempatkan ({unplaced.length})</h4>
                <div className="flex max-h-40 flex-col gap-1 overflow-y-auto">
                  {unplaced.map((d) => (
                    <div
                      key={d.id}
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData('application/x-device-id', d.id)}
                      onClick={() => { setPlaceDevice(placeDeviceId === d.id ? null : d.id); closePaletteOnMobile() }}
                      className={cn('flex cursor-grab items-center gap-1.5 rounded border px-2 py-1 text-xs hover:bg-muted', placeDeviceId === d.id && 'border-primary bg-accent')}
                      title="Seret ke denah, atau ketuk lalu ketuk lokasinya di denah"
                    >
                      <span className="size-2.5 rounded-full" style={{ background: DEVICE_TYPE_COLOR[d.type] }} />
                      <span className="truncate">{d.name}</span>
                    </div>
                  ))}
                </div>
              </section>
            )}
            <section className="mb-5">
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Layer</h4>
              {(Object.keys(LAYER_LABEL) as LayerKey[]).map((k) => (
                <label key={k} className="flex cursor-pointer items-center gap-2 py-0.5 text-sm">
                  <input type="checkbox" checked={layers[k]} onChange={() => toggleLayer(k)} className="accent-[var(--primary)]" />
                  {LAYER_LABEL[k]}
                </label>
              ))}
            </section>
            <section className="mb-5">
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Coverage sinyal</h4>
              <div className="flex flex-col gap-2 text-xs">
                <label className="flex flex-col gap-1">
                  <span className="text-muted-foreground">Lingkungan lantai</span>
                  <Select
                    className="h-8 text-xs"
                    value={environment}
                    disabled={!canWrite || saveFloor.isPending}
                    onChange={(e) => setEnvironment(e.target.value as Environment)}
                    title={ENVIRONMENTS[environment].description}
                  >
                    {(Object.keys(ENVIRONMENTS) as Environment[]).map((k) => (
                      <option key={k} value={k}>{ENVIRONMENTS[k].label} — {ENVIRONMENTS[k].description}</option>
                    ))}
                  </Select>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-muted-foreground">Band</span>
                  <Select className="h-8 text-xs" value={coverageBand} disabled={colorMode !== 'status'} onChange={(e) => setCovBand(e.target.value as Band)}>
                    <option value="2.4GHz">2.4 GHz</option>
                    <option value="5GHz">5 GHz</option>
                    <option value="6GHz">6 GHz</option>
                  </Select>
                  {colorMode !== 'status' && <span className="text-muted-foreground">Mengikuti mode warna channel</span>}
                </label>
                {!layers.coverage && (
                  <button className="self-start text-primary hover:underline" onClick={() => toggleLayer('coverage')}>Tampilkan coverage</button>
                )}
                <div className="space-y-1 pt-1">
                  {SIGNAL_LEVELS.map((l) => (
                    <div key={l.key} className="flex items-center gap-2">
                      <span className="size-3 rounded-full border" style={{ background: l.color, opacity: 0.6, borderColor: l.color }} /> {l.label}
                    </div>
                  ))}
                </div>
              </div>
            </section>
            <section className="mb-5">
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Validasi survey · {coverageBand}</h4>
              {!survey?.results.length ? (
                <p className="text-xs text-muted-foreground">
                  Belum ada titik survey{survey?.withoutOwn.length ? ` (${survey.withoutOwn.length} scan tanpa jaringan kita — daftarkan SSID di IP & VLAN)` : ''}.
                  {canWrite && <> Pilih alat <b>Titik survey</b> (S) lalu klik lokasi pengukuran.</>}
                </p>
              ) : (
                <div className="space-y-2 text-xs">
                  {survey.summary ? (
                    <dl className="grid grid-cols-2 gap-y-1">
                      <dt className="text-muted-foreground">Titik</dt><dd className="text-right">{survey.summary.n}</dd>
                      <dt className="text-muted-foreground">Rata-rata selisih</dt><dd className="text-right tabular-nums">{survey.summary.meanError > 0 ? '+' : ''}{survey.summary.meanError} dB</dd>
                      <dt className="text-muted-foreground">Selisih absolut (MAE)</dt><dd className={cn('text-right tabular-nums', survey.summary.mae > 8 && 'font-semibold text-destructive')}>{survey.summary.mae} dB</dd>
                    </dl>
                  ) : <p className="text-muted-foreground">Tidak ada AP di band ini untuk dibandingkan.</p>}
                  {survey.summary && <p className="text-muted-foreground">{advice(survey.summary)}</p>}
                  {survey.ranking.length > 0 && survey.ranking[0].env !== environment && survey.ranking[0].mae + 1 < (survey.ranking.find((r) => r.env === environment)?.mae ?? Infinity) && (
                    <div className="rounded-md border bg-accent/40 p-2">
                      Paling cocok: <b>{ENVIRONMENTS[survey.ranking[0].env].label}</b> (MAE {survey.ranking[0].mae} dB)
                      {canWrite && <button className="ml-1 text-primary hover:underline" onClick={() => setEnvironment(survey.ranking[0].env)}>Terapkan</button>}
                    </div>
                  )}
                </div>
              )}
            </section>
            <section className="mb-5">
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Ringkasan</h4>
              <dl className="grid grid-cols-2 gap-y-1 text-xs">
                <dt className="text-muted-foreground">Perangkat</dt><dd className="text-right">{devices.length}</dd>
                <dt className="text-muted-foreground">Access point</dt><dd className="text-right">{devices.filter((d) => d.type === 'access_point').length}</dd>
                <dt className="text-muted-foreground">Kabel</dt><dd className="text-right">{cables.length} · {totalCable.toFixed(1)} m</dd>
                <dt className="text-muted-foreground">Ruangan</dt><dd className="text-right">{rooms.length}</dd>
                <dt className="text-muted-foreground">Dinding</dt><dd className="text-right">{walls.length}</dd>
                <dt className="text-muted-foreground">Bentrok channel</dt>
                <dd className={cn('text-right', conflictCount ? 'font-semibold text-destructive' : '')}>{conflictCount}</dd>
              </dl>
            </section>
            <section>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Legenda</h4>
              {colorMode === 'status' ? (
                <div className="space-y-1 text-xs">
                  {(Object.keys(STATUS_COLOR) as Enums<'device_status'>[]).map((s) => (
                    <div key={s} className="flex items-center gap-2"><span className="size-3 rounded-full border-[3px]" style={{ borderColor: STATUS_COLOR[s] }} /> {STATUS_LABEL[s]}</div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-wrap gap-1 text-xs">
                  {usedChannels.length === 0 && <span className="text-muted-foreground">Tidak ada radio {colorMode}</span>}
                  {usedChannels.map((c) => (
                    <span key={c} className="rounded px-1.5 py-0.5 text-white" style={{ background: channelColor(colorMode as Band, c) }}>CH {c}</span>
                  ))}
                </div>
              )}
              <div className="mt-2 space-y-1 text-xs">
                {(Object.keys(CABLE_COLOR) as Enums<'cable_type'>[]).map((t) => (
                  <div key={t} className="flex items-center gap-2">
                    <span className="h-0.5 w-5" style={{ background: CABLE_COLOR[t], borderTop: t.startsWith('Fiber') ? `2px dashed ${CABLE_COLOR[t]}` : undefined }} /> {t}
                  </div>
                ))}
                <div className="flex items-center gap-2"><span className="size-3 rounded-full border-2 border-dashed border-red-600" /> Bentrok channel</div>
                {walls.length > 0 && (Object.keys(MATERIALS) as Material[]).filter((m) => walls.some((w) => w.material === m)).map((m) => (
                  <div key={m} className="flex items-center gap-2">
                    <span className="h-1.5 w-5 rounded-full" style={{ background: MATERIALS[m].color }} /> Dinding {MATERIALS[m].label.toLowerCase()} (−{MATERIALS[m].loss['2.4GHz']}/{MATERIALS[m].loss['5GHz']} dB)
                  </div>
                ))}
              </div>
            </section>
          </aside>
        )}

        {/* Kanvas */}
        <div className="relative min-w-0 flex-1">
          <FloorCanvas
            ref={canvasRef}
            floor={floor}
            imageUrl={imageQ.data ?? null}
            devices={devices}
            cables={cables}
            rooms={rooms}
            walls={walls}
            survey={survey?.results}
            onSurveyPoint={setSurveyPos}
            canWrite={canWrite}
            actions={actions}
            highlightId={highlightId}
            conflictedDeviceIds={conflictDeviceIds}
            unplacedDevices={unplaced}
            catalog={catalog}
            onCableDrawn={setCableDraft}
            onRoomDrawn={setRoomDraft}
            onCalibrate={setCalibratePx}
            coverageBand={coverageBand}
            environment={environment}
            modelMap={modelMap}
          />
        </div>

        {/* Panel kanan */}
        {(selDevice || selCable || selRoom || selWall || selSurvey) && (
          <aside className="absolute inset-y-0 right-0 z-20 w-full max-w-sm border-l bg-card shadow-xl md:static md:w-96 md:shadow-none">
            {selDevice && <DevicePanel device={selDevice} actions={actions} conflictedRadioIds={conflictRadioIds} environment={environment} onClose={() => select(null)} />}
            {selCable && <CablePanel cable={selCable} devices={devices} actions={actions} onClose={() => select(null)} />}
            {selRoom && <RoomPanel room={selRoom} actions={actions} onClose={() => select(null)} />}
            {selSurvey && <SurveyPanel point={selSurvey} onClose={() => select(null)} />}
            {selWall && <WallPanel wall={selWall} scale={Number(floor.scale_px_per_m)} actions={actions} onClose={() => select(null)} />}
          </aside>
        )}
      </div>

      <NewCableDialog
        draft={cableDraft}
        devices={devices}
        scale={Number(floor.scale_px_per_m)}
        onClose={() => setCableDraft(null)}
        onCreate={({ path, ...values }) => {
          void actions.createCable({ ...values, path: path as never })
          setCableDraft(null)
        }}
      />
      <NewRoomDialog
        polygon={roomDraft}
        onClose={() => setRoomDraft(null)}
        onCreate={({ polygon, ...v }) => {
          void actions.createRoom({ ...v, polygon: polygon as never })
          setRoomDraft(null)
          setTool('select')
        }}
      />
      {surveyPos && <SurveyPointDialog floorId={floor.id} position={surveyPos} band={coverageBand} onClose={() => setSurveyPos(null)} />}
      <CalibrateDialog
        pxDistance={calibratePx}
        currentScale={Number(floor.scale_px_per_m)}
        onClose={() => setCalibratePx(null)}
        onApply={async (scale) => {
          try {
            const imgW = Number(floor.width_m) * Number(floor.scale_px_per_m)
            const imgH = Number(floor.height_m) * Number(floor.scale_px_per_m)
            await saveFloor.mutateAsync({
              id: floor.id,
              scale_px_per_m: Math.round(scale * 10000) / 10000,
              width_m: Math.round((imgW / scale) * 100) / 100,
              height_m: Math.round((imgH / scale) * 100) / 100,
            })
            toast.success('Skala diperbarui, panjang kabel dihitung ulang')
            setCalibratePx(null)
            setTool('select')
          } catch (err) {
            toast.error(errorMessage(err))
          }
        }}
      />
    </div>
  )
}
