import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { Circle, Group, Image as KImage, Layer, Line, Rect, RegularPolygon, Shape, Stage, Text } from 'react-konva'
import type Konva from 'konva'
import useImage from 'use-image'
import { useEditor } from '@/stores/editor'
import { distance, flatten, pxToMeters, snapPoint, toPoints, type Point } from '@/lib/geometry'
import { channelColor, type Band } from '@/lib/channel-utils'
import { CABLE_COLOR, DEVICE_TYPE_COLOR, DEVICE_TYPE_SHORT, STATUS_COLOR } from '@/lib/constants'
import type { Cable, DeviceWithRelations, Floor, Room, Wall } from '@/features/api'
import type { FloorActions } from './actions'
import type { Enums } from '@/types/database.types'
import type { ApModel, NetworkModel } from '@/features/api'
import { SIGNAL_LEVELS, rssiAt, type CoverageResult, type Environment } from '@/lib/coverage'
import { coverageFor } from '@/features/coverage/useCoverage'
import { MATERIALS, isMaterial, wallLoss, wallSegments } from '@/lib/walls'
import type { SurveyResult } from '@/lib/survey'

export type FloorCanvasHandle = {
  fit: () => void
  zoom: (factor: number) => void
  focus: (deviceId: string) => void
  exportDataURL: (pixelRatio?: number) => string | null
}

type Props = {
  floor: Floor
  imageUrl: string | null
  devices: DeviceWithRelations[]
  cables: Cable[]
  rooms: Room[]
  walls: Wall[]
  canWrite: boolean
  actions: FloorActions
  highlightId?: string | null
  conflictedDeviceIds: Set<string>
  unplacedDevices: DeviceWithRelations[]
  /** katalog model untuk perangkat baru dari panel */
  catalog?: { ap: ApModel[]; net: NetworkModel[] }
  onCableDrawn: (draft: { path: Point[]; from: string | null; to: string | null }) => void
  onRoomDrawn: (polygon: Point[]) => void
  onCalibrate: (pxDistance: number) => void
  /** Band yang dipakai untuk coverage (mengikuti mode warna bila mode warna = band) */
  coverageBand: Band
  environment: Environment
  modelMap: Map<string, ApModel>
  survey?: SurveyResult[]
  onSurveyPoint?: (p: Point) => void
}

const ICON_R = 13

export const FloorCanvas = forwardRef<FloorCanvasHandle, Props>(function FloorCanvas(props, ref) {
  const { floor, imageUrl, devices, cables, rooms, canWrite, actions, highlightId, conflictedDeviceIds, unplacedDevices, catalog } = props
  const modelById = (id: string | null) =>
    id ? { ap: catalog?.ap.find((m) => m.id === id) ?? null, net: catalog?.net.find((m) => m.id === id) ?? null } : undefined
  const containerRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<Konva.Stage>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [view, setView] = useState({ scale: 1, x: 0, y: 0 })
  const [cursor, setCursor] = useState<Point | null>(null)
  const [measure, setMeasure] = useState<Point[]>([])
  const [anchorEdit, setAnchorEdit] = useState<{ id: string; pts: Point[] } | null>(null)
  const [image] = useImage(imageUrl ?? '', 'anonymous')

  const { tool, selection, select, layers, snap, gridM, colorMode, draft, setDraft, resetDraft, newDeviceType, wallMaterial } = useEditor()
  const walls = props.walls

  const W = Number(floor.width_m) * Number(floor.scale_px_per_m)
  const H = Number(floor.height_m) * Number(floor.scale_px_per_m)
  const scalePx = Number(floor.scale_px_per_m)
  const gridPx = gridM * scalePx
  const inv = 1 / view.scale // ukuran tetap di layar

  // ---------- Ukuran kontainer ----------
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    setSize({ w: r.width, h: r.height })
    const ro = new ResizeObserver(([entry]) => setSize({ w: entry.contentRect.width, h: entry.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const fit = useCallback(() => {
    if (!W || !H) return
    const s = Math.min(size.w / W, size.h / H) * 0.92
    setView({ scale: s, x: (size.w - W * s) / 2, y: (size.h - H * s) / 2 })
  }, [W, H, size.w, size.h])

  // fit otomatis saat lantai/ukuran denah berubah, setelah ukuran kontainer sebenarnya diketahui
  const fittedFor = useRef<string>('')
  useEffect(() => {
    const key = `${floor.id}-${W}-${H}`
    if (size.w > 0 && size.h > 0 && fittedFor.current !== key) {
      fittedFor.current = key
      fit()
    }
  }, [floor.id, W, H, size.w, size.h, fit])

  const zoomAt = useCallback((factor: number, center?: Point) => {
    setView((v) => {
      const c = center ?? { x: size.w / 2, y: size.h / 2 }
      const scale = Math.min(8, Math.max(0.05, v.scale * factor))
      const wx = (c.x - v.x) / v.scale
      const wy = (c.y - v.y) / v.scale
      return { scale, x: c.x - wx * scale, y: c.y - wy * scale }
    })
  }, [size.w, size.h])

  const focus = useCallback((id: string) => {
    const d = devices.find((x) => x.id === id)
    if (!d || d.pos_x == null || d.pos_y == null) return
    setView((v) => {
      const scale = Math.max(v.scale, 1.5)
      return { scale, x: size.w / 2 - Number(d.pos_x) * scale, y: size.h / 2 - Number(d.pos_y) * scale }
    })
  }, [devices, size.w, size.h])

  useImperativeHandle(ref, () => ({
    fit,
    zoom: (f) => zoomAt(f),
    focus,
    exportDataURL: (pixelRatio = 2) => {
      const stage = stageRef.current
      if (!stage) return null
      const prev = { scale: stage.scaleX(), x: stage.x(), y: stage.y() }
      stage.scale({ x: 1, y: 1 })
      stage.position({ x: 0, y: 0 })
      // ikon perangkat dibuat ukuran 1:1 saat ekspor
      stage.find('.device-icon').forEach((n) => n.scale({ x: 1, y: 1 }))
      stage.find('.transient').forEach((n) => n.hide())
      const url = stage.toDataURL({ x: 0, y: 0, width: W, height: H, pixelRatio })
      stage.find('.transient').forEach((n) => n.show())
      stage.find('.device-icon').forEach((n) => n.scale({ x: 1 / prev.scale, y: 1 / prev.scale }))
      stage.scale({ x: prev.scale, y: prev.scale })
      stage.position({ x: prev.x, y: prev.y })
      stage.batchDraw()
      return url
    },
  }), [fit, zoomAt, focus, W, H])

  useEffect(() => {
    if (highlightId) {
      const t = setTimeout(() => focus(highlightId), 300)
      return () => clearTimeout(t)
    }
  }, [highlightId, focus])

  useEffect(() => {
    setMeasure([])
  }, [tool])

  useEffect(() => {
    setAnchorEdit(null)
  }, [selection?.id])

  // ---------- Helpers ----------
  const worldPointer = (): Point | null => {
    const stage = stageRef.current
    const p = stage?.getRelativePointerPosition()
    return p ? { x: p.x, y: p.y } : null
  }
  const snapped = (p: Point) => snapPoint(p, gridPx, snap)
  const clamp = (p: Point): Point => ({ x: Math.min(W, Math.max(0, p.x)), y: Math.min(H, Math.max(0, p.y)) })

  const deviceColor = useCallback(
    (d: DeviceWithRelations) => {
      if (colorMode !== 'status' && d.type === 'access_point') {
        const r = d.ap_radios.find((x) => x.band === colorMode)
        return r ? channelColor(r.band as Band, r.channel) : '#94a3b8'
      }
      return DEVICE_TYPE_COLOR[d.type]
    },
    [colorMode],
  )

  const placed = useMemo(() => devices.filter((d) => d.pos_x != null && d.pos_y != null), [devices])
  const coverages = useMemo(
    () =>
      placed
        .filter((d) => d.type === 'access_point' && d.status !== 'inactive' && d.status !== 'broken')
        .map((d) => ({
          id: d.id,
          device: d,
          x: Number(d.pos_x),
          y: Number(d.pos_y),
          cov: coverageFor(d, props.modelMap.get(d.ap_model_id ?? ''), props.coverageBand, props.environment),
        }))
        .filter((c): c is { id: string; device: DeviceWithRelations; x: number; y: number; cov: CoverageResult } => c.cov !== null),
    [placed, props.modelMap, props.coverageBand, props.environment],
  )

  const segments = useMemo(
    () => wallSegments(walls.map((w) => ({ points: toPoints(w.points), material: isMaterial(w.material) ? w.material : 'brick' }))),
    [walls],
  )

  /**
   * Heatmap dihitung sekali ke kanvas tersembunyi (1 piksel = 1 sel), lalu digambar sebagai gambar.
   * Tiap sel = sinyal terkuat dari AP mana pun, dikurangi redaman dinding yang ditembus.
   */
  const heatmap = useMemo(() => {
    if (!layers.coverage || colorMode !== 'status' || !W || !H) return null
    const sources = coverages.flatMap((c) =>
      c.cov.mode === 'auto' ? [{ x: c.x, y: c.y, eirp: c.cov.budget.eirpDbm, f: c.cov.budget.frequencyMHz, N: c.cov.N }] : [],
    )
    if (!sources.length) return null
    const maxCells = segments.length ? 220 : 320
    const cell = Math.max(scalePx * 0.25, W / maxCells, H / maxCells)
    const cols = Math.ceil(W / cell)
    const rows = Math.ceil(H / cell)
    const canvas = document.createElement('canvas')
    canvas.width = cols
    canvas.height = rows
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        const px = (i + 0.5) * cell
        const py = (j + 0.5) * cell
        let best = -Infinity
        for (const s of sources) {
          let r = rssiAt(s.eirp, s.f, Math.hypot(px - s.x, py - s.y) / scalePx, s.N)
          if (r <= best) continue // dinding hanya bisa menurunkan sinyal
          if (segments.length) r -= wallLoss(s.x, s.y, px, py, segments, props.coverageBand)
          if (r > best) best = r
        }
        const level = SIGNAL_LEVELS.find((l) => best >= l.rssi)
        if (!level) continue
        ctx.fillStyle = level.color
        ctx.fillRect(i, j, 1, 1)
      }
    }
    return { canvas, w: cols * cell, h: rows * cell }
  }, [layers.coverage, colorMode, coverages, segments, W, H, scalePx, props.coverageBand])

  // ---------- Event kanvas ----------
  function handleWheel(e: Konva.KonvaEventObject<WheelEvent>) {
    e.evt.preventDefault()
    const pointer = stageRef.current?.getPointerPosition()
    if (!pointer) return
    zoomAt(e.evt.deltaY > 0 ? 1 / 1.12 : 1.12, pointer)
  }

  function finishRoom(pts: Point[]) {
    if (pts.length >= 3) props.onRoomDrawn(pts)
    resetDraft()
  }

  function handleStageClick(e: Konva.KonvaEventObject<MouseEvent>) {
    if (e.evt.button !== 0) return
    const raw = worldPointer()
    if (!raw) return
    const p = clamp(snapped(raw))
    const onEmpty = e.target === e.target.getStage() || e.target.name() === 'background'
    const draft = useEditor.getState().draft // selalu ambil draft terbaru (hindari state lama)

    switch (tool) {
      case 'select':
        if (onEmpty) select(null)
        break
      case 'device': {
        if (!canWrite) break
        const placeId = useEditor.getState().placeDeviceId
        const pending = placeId ? unplacedDevices.find((x) => x.id === placeId) : null
        if (pending) {
          void actions.placeDevice(pending, p)
          useEditor.getState().setPlaceDevice(null)
        } else void actions.createDevice(newDeviceType, p, modelById(useEditor.getState().newModelId))
        break
      }
      case 'cable':
        // klik pada ruangan/kabel lain tetap menambah titik; klik perangkat ditangani handleDeviceClick
        if (!canWrite) return
        setDraft([...draft, p], draft.length === 0 ? null : undefined)
        break
      case 'wall':
        if (!canWrite) return
        setDraft([...draft, p])
        break
      case 'survey':
        if (canWrite) props.onSurveyPoint?.(p)
        break
      case 'room': {
        if (!canWrite) return
        if (draft.length >= 3 && distance(p, draft[0]) < 12 * inv) return finishRoom(draft)
        setDraft([...draft, p])
        break
      }
      case 'measure':
        setMeasure((m) => (m.length >= 2 ? [p] : [...m, p]))
        break
      case 'calibrate':
        setMeasure((m) => {
          const next = m.length >= 2 ? [raw] : [...m, raw]
          if (next.length === 2) props.onCalibrate(distance(next[0], next[1]))
          return next
        })
        break
    }
  }

  function handleDblClick() {
    if (tool === 'cable' || tool === 'room' || tool === 'wall') {
      // Konva memicu dblclick untuk 2 klik cepat walau berjauhan: hanya anggap "selesai"
      // bila klik ganda terjadi di titik terakhir, lalu buang titik duplikatnya.
      const raw = worldPointer()
      const latest = useEditor.getState().draft
      const last = latest[latest.length - 1]
      if (!raw || !last || distance(clamp(snapped(raw)), last) > 8 * inv) return
      const pts = latest.filter((p, i) => i === 0 || distance(p, latest[i - 1]) > 1)
      if (tool === 'cable' && pts.length >= 2) {
        props.onCableDrawn({ path: pts, from: useEditor.getState().draftFromDevice, to: null })
        resetDraft()
      } else if (tool === 'room' && pts.length >= 3) {
        finishRoom(pts)
      } else if (tool === 'wall' && pts.length >= 2) {
        void actions.createWall(pts, wallMaterial)
        resetDraft()
      }
    } else if (tool === 'select' && selection?.kind === 'cable' && canWrite) {
      // sisipkan titik belok pada segmen terdekat
      const cable = cables.find((c) => c.id === selection.id)
      const raw = worldPointer()
      if (!cable || !raw) return
      const pts = toPoints(cable.path)
      let best = 0
      let bestD = Infinity
      for (let i = 1; i < pts.length; i++) {
        const mid = { x: (pts[i - 1].x + pts[i].x) / 2, y: (pts[i - 1].y + pts[i].y) / 2 }
        const d = distance(raw, mid)
        if (d < bestD) {
          bestD = d
          best = i
        }
      }
      const next = [...pts.slice(0, best), snapped(raw), ...pts.slice(best)]
      void actions.updateCablePath(cable, next)
    }
  }

  function handleDeviceClick(d: DeviceWithRelations, e: Konva.KonvaEventObject<MouseEvent>) {
    e.cancelBubble = true
    const pos = { x: Number(d.pos_x), y: Number(d.pos_y) }
    const { draft, draftFromDevice } = useEditor.getState()
    if (tool === 'cable' && canWrite) {
      if (draft.length === 0) setDraft([pos], d.id)
      else {
        if (draftFromDevice === d.id && draft.length === 1) return
        props.onCableDrawn({ path: [...draft, pos], from: draftFromDevice, to: d.id })
        resetDraft()
      }
      return
    }
    if (tool === 'select' || tool === 'device') select({ kind: 'device', id: d.id })
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault()
    if (!canWrite) return
    const stage = stageRef.current
    if (!stage) return
    stage.setPointersPositions(e.nativeEvent)
    const raw = stage.getRelativePointerPosition()
    if (!raw) return
    const p = clamp(snapped(raw))
    const type = e.dataTransfer.getData('application/x-device-type') as Enums<'device_type'>
    const existing = e.dataTransfer.getData('application/x-device-id')
    if (existing) {
      const d = unplacedDevices.find((x) => x.id === existing)
      if (d) void actions.placeDevice(d, p)
    } else if (type) {
      void actions.createDevice(type, p, modelById(e.dataTransfer.getData('application/x-device-model') || null))
    }
  }

  // ---------- Grid ----------
  const gridShape = (
    <Shape
      listening={false}
      sceneFunc={(ctx) => {
        const minor = scalePx
        const step = minor * view.scale < 6 ? minor * 5 : minor
        ctx.beginPath()
        for (let x = 0; x <= W + 0.1; x += step) {
          ctx.moveTo(x, 0)
          ctx.lineTo(x, H)
        }
        for (let y = 0; y <= H + 0.1; y += step) {
          ctx.moveTo(0, y)
          ctx.lineTo(W, y)
        }
        ctx.strokeStyle = image ? 'rgba(15,118,110,0.10)' : 'rgba(100,116,139,0.18)'
        ctx.lineWidth = 0.5 * inv
        ctx.stroke()
        ctx.beginPath()
        for (let x = 0; x <= W + 0.1; x += minor * 5) {
          ctx.moveTo(x, 0)
          ctx.lineTo(x, H)
        }
        for (let y = 0; y <= H + 0.1; y += minor * 5) {
          ctx.moveTo(0, y)
          ctx.lineTo(W, y)
        }
        ctx.strokeStyle = image ? 'rgba(15,118,110,0.18)' : 'rgba(100,116,139,0.35)'
        ctx.lineWidth = 1 * inv
        ctx.stroke()
      }}
    />
  )

  const cursorStyle = tool === 'select' ? 'default' : tool === 'device' ? 'copy' : 'crosshair'
  const preview = draft.length && cursor ? [...draft, clamp(snapped(cursor))] : draft

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full overflow-hidden bg-slate-200 dark:bg-slate-800"
      style={{ cursor: cursorStyle }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
    >
      {size.w > 0 && <Stage
        ref={stageRef}
        width={size.w}
        height={size.h}
        scaleX={view.scale}
        scaleY={view.scale}
        x={view.x}
        y={view.y}
        draggable
        dragDistance={4}
        onDragEnd={(e) => {
          if (e.target === stageRef.current) setView((v) => ({ ...v, x: e.target.x(), y: e.target.y() }))
        }}
        onWheel={handleWheel}
        onClick={handleStageClick}
        onTap={handleStageClick as never}
        onDblClick={handleDblClick}
        onMouseMove={() => {
          if (draft.length || tool === 'measure' || tool === 'calibrate') setCursor(worldPointer())
        }}
      >
        {/* Latar & denah */}
        <Layer>
          <Rect name="background" x={0} y={0} width={W} height={H} fill="#ffffff" shadowColor="black" shadowBlur={12 * inv} shadowOpacity={0.15} />
          {image && <KImage name="background" image={image} x={0} y={0} width={W} height={H} />}
          {gridShape}
        </Layer>

        {/* Ruangan */}
        {layers.rooms && (
          <Layer>
            {rooms.map((r) => {
              const pts = toPoints(r.polygon)
              if (pts.length < 3) return null
              const minX = Math.min(...pts.map((p) => p.x))
              const minY = Math.min(...pts.map((p) => p.y))
              const selected = selection?.kind === 'room' && selection.id === r.id
              return (
                <Group key={r.id}>
                  <Line
                    points={flatten(pts)}
                    closed
                    fill={r.color ?? '#e5e7eb'}
                    opacity={image ? 0.35 : 0.55}
                    stroke={selected ? '#0f766e' : '#475569'}
                    strokeWidth={(selected ? 2.5 : 1) * inv}
                    dash={selected ? [6 * inv, 4 * inv] : undefined}
                    onClick={(e) => {
                      if (tool !== 'select') return
                      e.cancelBubble = true
                      select({ kind: 'room', id: r.id })
                    }}
                  />
                  {layers.labels && (
                    <Text
                      listening={false}
                      x={minX + 5 * inv}
                      y={minY + 5 * inv}
                      text={r.name}
                      fontSize={11 * inv}
                      fontStyle="600"
                      fill="#334155"
                    />
                  )}
                </Group>
              )
            })}
          </Layer>
        )}

        {/* Dinding */}
        {layers.walls && walls.length > 0 && (
          <Layer>
            {walls.map((w) => {
              const pts = toPoints(w.points)
              const mat = isMaterial(w.material) ? MATERIALS[w.material] : MATERIALS.brick
              const selected = selection?.kind === 'wall' && selection.id === w.id
              return (
                <Line
                  key={w.id}
                  points={flatten(pts)}
                  stroke={mat.color}
                  strokeWidth={(selected ? 7 : 5) * inv}
                  hitStrokeWidth={14 * inv}
                  lineCap="round"
                  lineJoin="round"
                  shadowColor={selected ? '#0f766e' : undefined}
                  shadowBlur={selected ? 8 * inv : 0}
                  onClick={(e) => {
                    if (tool !== 'select') return
                    e.cancelBubble = true
                    select({ kind: 'wall', id: w.id })
                  }}
                  onMouseEnter={(e) => {
                    const c = e.target.getStage()?.container()
                    if (c && tool === 'select') c.style.cursor = 'pointer'
                  }}
                  onMouseLeave={(e) => {
                    const c = e.target.getStage()?.container()
                    if (c) c.style.cursor = cursorStyle
                  }}
                />
              )
            })}
          </Layer>
        )}

        {/* Coverage AP */}
        {layers.coverage && (
          <Layer listening={false} clipX={0} clipY={0} clipWidth={W} clipHeight={H}>
            {colorMode === 'status' ? (
              <>
                {/* Heatmap: tiap sel diwarnai sesuai sinyal terkuat dari AP mana pun (memperhitungkan dinding) */}
                {heatmap && <KImage image={heatmap.canvas} x={0} y={0} width={heatmap.w} height={heatmap.h} opacity={0.28} imageSmoothingEnabled={false} />}
                {props.environment !== 'walls' && coverages.map((c) =>
                  c.cov.mode === 'auto' ? (
                    <Circle key={c.id} x={c.x} y={c.y} radius={c.cov.rings.good * scalePx} stroke="#a16207" strokeWidth={1 * inv} dash={[5 * inv, 4 * inv]} opacity={0.55} />
                  ) : (
                    <Circle key={c.id} x={c.x} y={c.y} radius={c.cov.radiusM * scalePx} fill="#0d9488" opacity={0.15} stroke="#0d9488" strokeWidth={1 * inv} dash={[6 * inv, 4 * inv]} />
                  ),
                )}
              </>
            ) : (
              /* Mode warna per channel: area sinyal baik diwarnai channel agar tumpang tindih terlihat */
              coverages.map((c) => {
                const color = deviceColor(c.device)
                const r = c.cov.mode === 'auto' ? c.cov.rings.good : c.cov.radiusM
                return <Circle key={c.id} x={c.x} y={c.y} radius={r * scalePx} fill={color} opacity={0.18} stroke={color} strokeWidth={1.5 * inv} />
              })
            )}
          </Layer>
        )}

        {/* Kabel */}
        {layers.cables && (
          <Layer>
            {cables.map((c) => {
              const editing = anchorEdit?.id === c.id
              const pts = editing ? anchorEdit.pts : toPoints(c.path)
              if (pts.length < 2) return null
              const selected = selection?.kind === 'cable' && selection.id === c.id
              const color = c.color || CABLE_COLOR[c.cable_type]
              const fiber = c.cable_type.startsWith('Fiber')
              // label di tengah segmen terakhir (dekat tujuan) agar kabel sejalur tidak bertumpuk
              const mid = pts[pts.length - 2]
              const midNext = pts[pts.length - 1]
              return (
                <Group key={c.id}>
                  {selected && <Line points={flatten(pts)} stroke="#facc15" strokeWidth={8 * inv} opacity={0.6} lineCap="round" lineJoin="round" listening={false} />}
                  <Line
                    points={flatten(pts)}
                    stroke={color}
                    strokeWidth={(selected ? 3.5 : 2.5) * inv}
                    hitStrokeWidth={14 * inv}
                    lineCap="round"
                    lineJoin="round"
                    dash={fiber ? [8 * inv, 5 * inv] : undefined}
                    onClick={(e) => {
                      if (tool !== 'select') return
                      e.cancelBubble = true
                      select({ kind: 'cable', id: c.id })
                    }}
                  />
                  {layers.labels && c.label && (
                    <Text
                      listening={false}
                      x={(mid.x + midNext.x) / 2}
                      y={(mid.y + midNext.y) / 2}
                      text={`${c.label}${c.length_m ? ` · ${c.length_m}m` : ''}`}
                      fontSize={10 * inv}
                      fill={color}
                      padding={2 * inv}
                      offsetY={14 * inv}
                    />
                  )}
                  {selected && canWrite && tool === 'select' &&
                    pts.map((p, i) => (
                      <Circle
                        key={i}
                        name="transient"
                        x={p.x}
                        y={p.y}
                        radius={5 * inv}
                        fill="#ffffff"
                        stroke="#0f766e"
                        strokeWidth={2 * inv}
                        draggable
                        onDragStart={() => setAnchorEdit({ id: c.id, pts: [...pts] })}
                        onDragMove={(e) => {
                          const np = snapped({ x: e.target.x(), y: e.target.y() })
                          setAnchorEdit((a) => (a ? { ...a, pts: a.pts.map((q, j) => (j === i ? np : q)) } : a))
                        }}
                        onDragEnd={(e) => {
                          const np = clamp(snapped({ x: e.target.x(), y: e.target.y() }))
                          const next = pts.map((q, j) => (j === i ? np : q))
                          void actions.updateCablePath(c, next).then(() => setAnchorEdit(null))
                        }}
                        onDblClick={(e) => {
                          e.cancelBubble = true
                          if (pts.length > 2) void actions.updateCablePath(c, pts.filter((_, j) => j !== i))
                        }}
                      />
                    ))}
                </Group>
              )
            })}
          </Layer>
        )}

        {/* Titik survey: warna = sinyal terukur, angka bawah = selisih terhadap prediksi */}
        {layers.survey && props.survey && props.survey.length > 0 && (
          <Layer>
            {props.survey.map((r) => {
              const level = SIGNAL_LEVELS.find((l) => r.measured >= l.rssi)
              const selected = selection?.kind === 'survey' && selection.id === r.id
              const err = r.error == null ? '' : `${r.error > 0 ? '+' : ''}${r.error}`
              return (
                <Group
                  key={r.id}
                  x={r.x}
                  y={r.y}
                  onClick={(e) => {
                    if (tool !== 'select') return
                    e.cancelBubble = true
                    select({ kind: 'survey', id: r.id })
                  }}
                >
                  <RegularPolygon sides={4} radius={14 * inv} fill={level?.color ?? '#94a3b8'} stroke={selected ? '#0f766e' : '#ffffff'} strokeWidth={(selected ? 3 : 2) * inv} />
                  <Text text={String(r.measured)} fontSize={10 * inv} fontStyle="bold" fill="#0f172a" x={-14 * inv} y={-5 * inv} width={28 * inv} align="center" listening={false} />
                  {err && (
                    <Text text={`Δ${err}`} fontSize={10 * inv} fill={Math.abs(r.error!) > 8 ? '#b91c1c' : '#334155'} x={-20 * inv} y={16 * inv} width={40 * inv} align="center" listening={false} />
                  )}
                </Group>
              )
            })}
          </Layer>
        )}

        {/* Perangkat */}
        {layers.devices && (
          <Layer>
            {placed.map((d) => {
              const selected = selection?.kind === 'device' && selection.id === d.id
              const conflict = conflictedDeviceIds.has(d.id)
              const color = deviceColor(d)
              const isAp = d.type === 'access_point'
              return (
                <Group
                  key={d.id}
                  x={Number(d.pos_x)}
                  y={Number(d.pos_y)}
                  draggable={canWrite && tool === 'select'}
                  onClick={(e) => handleDeviceClick(d, e)}
                  onTap={(e) => handleDeviceClick(d, e as never)}
                  onDragStart={() => select({ kind: 'device', id: d.id })}
                  onDragEnd={(e) => {
                    const p = clamp(snapped({ x: e.target.x(), y: e.target.y() }))
                    e.target.position(p)
                    void actions.moveDevice(d, p)
                  }}
                  onMouseEnter={(e) => {
                    const c = e.target.getStage()?.container()
                    if (c && tool === 'select') c.style.cursor = canWrite ? 'move' : 'pointer'
                  }}
                  onMouseLeave={(e) => {
                    const c = e.target.getStage()?.container()
                    if (c) c.style.cursor = cursorStyle
                  }}
                >
                  <Group name="device-icon" scaleX={inv} scaleY={inv}>
                    {highlightId === d.id && <Circle radius={ICON_R + 12} stroke="#f43f5e" strokeWidth={3} dash={[6, 4]} listening={false} />}
                    {conflict && <Circle radius={ICON_R + 6} stroke="#dc2626" strokeWidth={2.5} dash={[4, 3]} listening={false} />}
                    {selected && <Circle radius={ICON_R + 5} fill="#facc15" opacity={0.5} listening={false} />}
                    {isAp ? (
                      <Circle radius={ICON_R} fill={color} stroke={STATUS_COLOR[d.status]} strokeWidth={3} shadowColor="black" shadowBlur={4} shadowOpacity={0.25} />
                    ) : (
                      <Rect
                        x={-ICON_R}
                        y={-ICON_R}
                        width={ICON_R * 2}
                        height={ICON_R * 2}
                        cornerRadius={4}
                        fill={color}
                        stroke={STATUS_COLOR[d.status]}
                        strokeWidth={3}
                        shadowColor="black"
                        shadowBlur={4}
                        shadowOpacity={0.25}
                      />
                    )}
                    <Text
                      listening={false}
                      text={DEVICE_TYPE_SHORT[d.type]}
                      fontSize={d.type === 'lan_port' ? 8 : 10}
                      fontStyle="bold"
                      fill="#ffffff"
                      width={ICON_R * 2}
                      align="center"
                      offsetX={ICON_R}
                      offsetY={d.type === 'lan_port' ? 4 : 5}
                    />
                    {layers.labels && (
                      <Text
                        listening={false}
                        text={d.name}
                        fontSize={10}
                        fill="#0f172a"
                        y={ICON_R + 4}
                        width={140}
                        offsetX={70}
                        align="center"
                        stroke="#ffffff"
                        strokeWidth={3}
                        fillAfterStrokeEnabled
                      />
                    )}
                  </Group>
                </Group>
              )
            })}
          </Layer>
        )}

        {/* Draft gambar & pengukuran */}
        <Layer listening={false}>
          {preview.length >= 1 && tool === 'cable' && (
            <Line points={flatten(preview)} stroke="#0f766e" strokeWidth={2.5 * inv} dash={[6 * inv, 4 * inv]} lineCap="round" />
          )}
          {preview.length >= 1 && tool === 'wall' && (
            <Line points={flatten(preview)} stroke={MATERIALS[wallMaterial].color} strokeWidth={5 * inv} lineCap="round" lineJoin="round" opacity={0.7} />
          )}
          {preview.length >= 1 && tool === 'room' && (
            <Line points={flatten(preview)} closed={preview.length > 2} fill="rgba(15,118,110,0.15)" stroke="#0f766e" strokeWidth={2 * inv} dash={[6 * inv, 4 * inv]} />
          )}
          {draft.map((p, i) => (
            <Circle key={i} x={p.x} y={p.y} radius={4 * inv} fill="#0f766e" />
          ))}
          {(tool === 'measure' || tool === 'calibrate') && measure.length > 0 && (() => {
            const end = measure.length === 2 ? measure[1] : cursor ?? measure[0]
            const meters = pxToMeters(distance(measure[0], end), scalePx)
            return (
              <Group>
                <Line points={[measure[0].x, measure[0].y, end.x, end.y]} stroke={tool === 'calibrate' ? '#dc2626' : '#7c3aed'} strokeWidth={2 * inv} dash={[6 * inv, 4 * inv]} />
                <Circle x={measure[0].x} y={measure[0].y} radius={4 * inv} fill="#7c3aed" />
                <Circle x={end.x} y={end.y} radius={4 * inv} fill="#7c3aed" />
                {tool === 'measure' && (
                  <Text x={(measure[0].x + end.x) / 2} y={(measure[0].y + end.y) / 2} text={`${meters} m`} fontSize={13 * inv} fontStyle="bold" fill="#7c3aed" offsetY={18 * inv} />
                )}
              </Group>
            )
          })()}
        </Layer>
      </Stage>}
      <div className="pointer-events-none absolute bottom-2 left-2 rounded bg-black/60 px-2 py-1 text-xs text-white">
        {Math.round(view.scale * 100)}% · {floor.width_m}×{floor.height_m} m · grid {gridM} m
      </div>
    </div>
  )
})
