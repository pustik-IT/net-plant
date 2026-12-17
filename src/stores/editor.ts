import { create } from 'zustand'
import type { Enums } from '@/types/database.types'
import type { Point } from '@/lib/geometry'
import type { Material } from '@/lib/walls'

export type Tool = 'select' | 'device' | 'cable' | 'room' | 'wall' | 'survey' | 'measure' | 'calibrate'
export type Selection = { kind: 'device' | 'cable' | 'room' | 'wall' | 'survey'; id: string } | null
export type ColorMode = 'status' | '2.4GHz' | '5GHz' | '6GHz'
export type LayerKey = 'rooms' | 'walls' | 'devices' | 'cables' | 'labels' | 'coverage' | 'survey'

export type HistoryEntry = {
  label: string
  undo: () => Promise<void>
  redo: () => Promise<void>
}

type EditorState = {
  tool: Tool
  newDeviceType: Enums<'device_type'>
  /** model katalog untuk perangkat baru (id ap_models / network_models); null = generik */
  newModelId: string | null
  /** perangkat "belum ditempatkan" yang akan ditaruh di titik yang diketuk berikutnya (untuk layar sentuh) */
  placeDeviceId: string | null
  setPlaceDevice: (id: string | null) => void
  wallMaterial: Material
  setWallMaterial: (m: Material) => void
  selection: Selection
  layers: Record<LayerKey, boolean>
  snap: boolean
  gridM: number
  colorMode: ColorMode
  conflictThresholdM: number
  draft: Point[]
  draftFromDevice: string | null
  past: HistoryEntry[]
  future: HistoryEntry[]
  setTool: (tool: Tool) => void
  setNewDeviceType: (t: Enums<'device_type'>, modelId?: string | null) => void
  select: (s: Selection) => void
  toggleLayer: (k: LayerKey) => void
  setSnap: (v: boolean) => void
  setGridM: (v: number) => void
  setColorMode: (m: ColorMode) => void
  setConflictThreshold: (m: number) => void
  setDraft: (pts: Point[], fromDevice?: string | null) => void
  resetDraft: () => void
  push: (e: HistoryEntry) => void
  undo: () => Promise<void>
  redo: () => Promise<void>
  resetHistory: () => void
}

export const useEditor = create<EditorState>((set, get) => ({
  tool: 'select',
  newDeviceType: 'access_point',
  newModelId: null,
  placeDeviceId: null,
  setPlaceDevice: (placeDeviceId) => set({ placeDeviceId, tool: placeDeviceId ? 'device' : 'select', draft: [], draftFromDevice: null }),
  wallMaterial: 'brick',
  setWallMaterial: (wallMaterial) => set({ wallMaterial }),
  selection: null,
  layers: { rooms: true, walls: true, devices: true, cables: true, labels: true, coverage: false, survey: true },
  snap: true,
  gridM: 0.5,
  colorMode: 'status',
  conflictThresholdM: 15,
  draft: [],
  draftFromDevice: null,
  past: [],
  future: [],
  setTool: (tool) => set({ tool, draft: [], draftFromDevice: null, placeDeviceId: null }),
  setNewDeviceType: (newDeviceType, newModelId = null) => set({ newDeviceType, newModelId, tool: 'device', placeDeviceId: null }),
  select: (selection) => set({ selection }),
  toggleLayer: (k) => set((s) => ({ layers: { ...s.layers, [k]: !s.layers[k] } })),
  setSnap: (snap) => set({ snap }),
  setGridM: (gridM) => set({ gridM }),
  setColorMode: (colorMode) => set({ colorMode, layers: { ...get().layers, coverage: colorMode !== 'status' || get().layers.coverage } }),
  setConflictThreshold: (conflictThresholdM) => set({ conflictThresholdM }),
  setDraft: (draft, fromDevice) => set((s) => ({ draft, draftFromDevice: fromDevice === undefined ? s.draftFromDevice : fromDevice })),
  resetDraft: () => set({ draft: [], draftFromDevice: null }),
  push: (e) => set((s) => ({ past: [...s.past.slice(-49), e], future: [] })),
  undo: async () => {
    const entry = get().past.at(-1)
    if (!entry) return
    set((s) => ({ past: s.past.slice(0, -1) }))
    await entry.undo()
    set((s) => ({ future: [...s.future, entry] }))
  },
  redo: async () => {
    const entry = get().future.at(-1)
    if (!entry) return
    set((s) => ({ future: s.future.slice(0, -1) }))
    await entry.redo()
    set((s) => ({ past: [...s.past, entry] }))
  },
  resetHistory: () => set({ past: [], future: [], selection: null, draft: [], draftFromDevice: null, tool: 'select' }),
}))
