import { useCallback } from 'react'
import { useIsMutating, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase'
import { unwrap } from '@/lib/query'
import { pointInPolygon, toPoints, type Point } from '@/lib/geometry'
import { DEVICE_TYPE_SHORT } from '@/lib/constants'
import { errorMessage } from '@/lib/utils'
import { useEditor } from '@/stores/editor'
import type { ApModel, Cable, Device, DeviceWithRelations, Floor, NetworkModel, Room, Wall } from '@/features/api'
import { portsFromModel } from '@/lib/ports'
import type { Enums, Json, TablesInsert } from '@/types/database.types'

const round = (n: number) => Math.round(n * 100) / 100

/** Strip kolom relasi agar baris bisa dimasukkan ulang (undo hapus) */
function deviceRow(d: DeviceWithRelations | Device): TablesInsert<'devices'> {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { floors, rooms, ap_radios, ...row } = d as DeviceWithRelations
  return row
}

export function roomAt(point: Point, rooms: Room[]): string | null {
  const hit = rooms.find((r) => pointInPolygon(point, toPoints(r.polygon)))
  return hit?.id ?? null
}

export function useSavingState() {
  return useIsMutating() > 0
}

/** Semua aksi editor yang tercatat di riwayat undo/redo */
export function useFloorActions(floor: Floor, devices: DeviceWithRelations[], cables: Cable[], rooms: Room[]) {
  const qc = useQueryClient()
  const push = useEditor((s) => s.push)
  const select = useEditor((s) => s.select)

  const refresh = useCallback(() => {
    qc.invalidateQueries({ queryKey: ['devices'] })
    qc.invalidateQueries({ queryKey: ['cables'] })
    qc.invalidateQueries({ queryKey: ['rooms', floor.id] })
    qc.invalidateQueries({ queryKey: ['radios'] })
  }, [qc, floor.id])

  const run = useCallback(
    async (fn: () => Promise<void>) => {
      try {
        await fn()
      } catch (err) {
        toast.error(errorMessage(err))
      } finally {
        refresh()
      }
    },
    [refresh],
  )

  // ---------- Perangkat ----------
  /**
   * Tambah perangkat di titik p. Bila model katalog diberikan, merek/model/tautan katalog ikut terisi;
   * untuk switch/router, port dibuat sekaligus dari spesifikasi (RJ45, SFP, PoE) agar kabel bisa langsung disambung ke port.
   */
  const createDevice = useCallback(
    (type: Enums<'device_type'>, p: Point, model?: { ap?: ApModel | null; net?: NetworkModel | null }) =>
      run(async () => {
        const n = devices.filter((d) => d.type === type).length + 1
        const ap = type === 'access_point' ? model?.ap : null
        const net = type === 'switch' || type === 'router' ? model?.net : null
        const cat = ap ?? net
        const row: TablesInsert<'devices'> = {
          id: crypto.randomUUID(),
          floor_id: floor.id,
          room_id: roomAt(p, rooms),
          type,
          name: `${DEVICE_TYPE_SHORT[type]}-${floor.name.replace(/\s+/g, '')}-${String(n).padStart(2, '0')}`,
          pos_x: round(p.x),
          pos_y: round(p.y),
          mount: type === 'access_point' ? 'ceiling' : type === 'lan_port' ? 'wall' : net?.form_factor === 'rack' ? 'rack' : null,
          ...(cat ? { brand: cat.brand, model: cat.model } : {}),
          ...(ap ? { ap_model_id: ap.id } : {}),
          ...(net ? { network_model_id: net.id } : {}),
        }
        const ports: TablesInsert<'device_ports'>[] = net
          ? portsFromModel(net).map((d) => ({ id: crypto.randomUUID(), device_id: row.id!, name: d.name, position: d.position, kind: d.kind, speed: d.speed, poe: d.poe }))
          : []
        const insert = async () => {
          unwrap(await supabase.from('devices').insert(row).select().single())
          if (ports.length) unwrap(await supabase.from('device_ports').insert(ports).select('id'))
        }
        await insert()
        if (ports.length) qc.invalidateQueries({ queryKey: ['ports'] })
        select({ kind: 'device', id: row.id! })
        push({
          label: cat ? `Tambah ${cat.brand} ${cat.model}` : 'Tambah perangkat',
          // port ikut terhapus (on delete cascade)
          undo: () => run(async () => void unwrap(await supabase.from('devices').delete().eq('id', row.id!).select())),
          redo: () => run(insert),
        })
      }),
    [devices, floor.id, floor.name, rooms, run, push, select, qc],
  )

  /** Pindah perangkat + ikut geser ujung kabel yang terhubung */
  const moveDevice = useCallback(
    (device: Device, p: Point) =>
      run(async () => {
        const before = { pos_x: device.pos_x, pos_y: device.pos_y, room_id: device.room_id }
        const after = { pos_x: round(p.x), pos_y: round(p.y), room_id: roomAt(p, rooms) }
        const linked = cables.filter((c) => c.from_device_id === device.id || c.to_device_id === device.id)
        const oldPaths = linked.map((c) => ({ id: c.id, path: c.path }))
        const newPaths = linked.map((c) => {
          const pts = toPoints(c.path)
          if (pts.length) {
            if (c.from_device_id === device.id) pts[0] = { x: after.pos_x, y: after.pos_y }
            if (c.to_device_id === device.id) pts[pts.length - 1] = { x: after.pos_x, y: after.pos_y }
          }
          return { id: c.id, path: pts as unknown as Json }
        })
        const apply = async (pos: typeof before, paths: { id: string; path: Json }[]) => {
          unwrap(await supabase.from('devices').update(pos).eq('id', device.id).select())
          for (const cp of paths) unwrap(await supabase.from('cables').update({ path: cp.path }).eq('id', cp.id).select())
        }
        await apply(after, newPaths)
        push({
          label: 'Pindah perangkat',
          undo: () => run(() => apply(before, oldPaths)),
          redo: () => run(() => apply(after, newPaths)),
        })
      }),
    [cables, rooms, run, push],
  )

  const deleteDevice = useCallback(
    (device: DeviceWithRelations) =>
      run(async () => {
        const row = deviceRow(device)
        const radios = device.ap_radios
        unwrap(await supabase.from('devices').delete().eq('id', device.id).select())
        select(null)
        push({
          label: 'Hapus perangkat',
          undo: () =>
            run(async () => {
              unwrap(await supabase.from('devices').insert(row).select())
              if (radios.length) unwrap(await supabase.from('ap_radios').insert(radios).select())
            }),
          redo: () => run(async () => void unwrap(await supabase.from('devices').delete().eq('id', device.id).select())),
        })
      }),
    [run, push, select],
  )

  /** Lepas perangkat dari denah (tetap ada di inventaris) */
  const unplaceDevice = useCallback(
    (device: Device) =>
      run(async () => {
        const before = { floor_id: device.floor_id, room_id: device.room_id, pos_x: device.pos_x, pos_y: device.pos_y }
        const after = { floor_id: null, room_id: null, pos_x: null, pos_y: null }
        unwrap(await supabase.from('devices').update(after).eq('id', device.id).select())
        select(null)
        push({
          label: 'Lepas dari denah',
          undo: () => run(async () => void unwrap(await supabase.from('devices').update(before).eq('id', device.id).select())),
          redo: () => run(async () => void unwrap(await supabase.from('devices').update(after).eq('id', device.id).select())),
        })
      }),
    [run, push, select],
  )

  /** Tempatkan perangkat inventaris yang belum punya lokasi */
  const placeDevice = useCallback(
    (device: Device, p: Point) =>
      run(async () => {
        const before = { floor_id: device.floor_id, room_id: device.room_id, pos_x: device.pos_x, pos_y: device.pos_y }
        const after = { floor_id: floor.id, room_id: roomAt(p, rooms), pos_x: round(p.x), pos_y: round(p.y) }
        unwrap(await supabase.from('devices').update(after).eq('id', device.id).select())
        select({ kind: 'device', id: device.id })
        push({
          label: 'Tempatkan perangkat',
          undo: () => run(async () => void unwrap(await supabase.from('devices').update(before).eq('id', device.id).select())),
          redo: () => run(async () => void unwrap(await supabase.from('devices').update(after).eq('id', device.id).select())),
        })
      }),
    [floor.id, rooms, run, push, select],
  )

  // ---------- Kabel ----------
  const createCable = useCallback(
    (values: Omit<TablesInsert<'cables'>, 'floor_id'>) =>
      run(async () => {
        const row: TablesInsert<'cables'> = { id: crypto.randomUUID(), floor_id: floor.id, ...values }
        unwrap(await supabase.from('cables').insert(row).select().single())
        select({ kind: 'cable', id: row.id! })
        push({
          label: 'Tambah kabel',
          undo: () => run(async () => void unwrap(await supabase.from('cables').delete().eq('id', row.id!).select())),
          redo: () => run(async () => void unwrap(await supabase.from('cables').insert(row).select())),
        })
      }),
    [floor.id, run, push, select],
  )

  const updateCablePath = useCallback(
    (cable: Cable, pts: Point[]) =>
      run(async () => {
        const before = cable.path
        const after = pts.map((p) => ({ x: round(p.x), y: round(p.y) })) as unknown as Json
        unwrap(await supabase.from('cables').update({ path: after }).eq('id', cable.id).select())
        push({
          label: 'Ubah jalur kabel',
          undo: () => run(async () => void unwrap(await supabase.from('cables').update({ path: before }).eq('id', cable.id).select())),
          redo: () => run(async () => void unwrap(await supabase.from('cables').update({ path: after }).eq('id', cable.id).select())),
        })
      }),
    [run, push],
  )

  const deleteCable = useCallback(
    (cable: Cable) =>
      run(async () => {
        unwrap(await supabase.from('cables').delete().eq('id', cable.id).select())
        select(null)
        push({
          label: 'Hapus kabel',
          undo: () => run(async () => void unwrap(await supabase.from('cables').insert(cable).select())),
          redo: () => run(async () => void unwrap(await supabase.from('cables').delete().eq('id', cable.id).select())),
        })
      }),
    [run, push, select],
  )

  // ---------- Ruangan ----------
  const createRoom = useCallback(
    (values: Omit<TablesInsert<'rooms'>, 'floor_id'>) =>
      run(async () => {
        const row: TablesInsert<'rooms'> = { id: crypto.randomUUID(), floor_id: floor.id, ...values }
        unwrap(await supabase.from('rooms').insert(row).select().single())
        // tandai perangkat yang berada di dalam ruangan baru
        const poly = toPoints(row.polygon)
        for (const d of devices) {
          if (d.pos_x != null && d.pos_y != null && !d.room_id && pointInPolygon({ x: d.pos_x, y: d.pos_y }, poly)) {
            await supabase.from('devices').update({ room_id: row.id }).eq('id', d.id)
          }
        }
        select({ kind: 'room', id: row.id! })
        push({
          label: 'Tambah ruangan',
          undo: () => run(async () => void unwrap(await supabase.from('rooms').delete().eq('id', row.id!).select())),
          redo: () => run(async () => void unwrap(await supabase.from('rooms').insert(row).select())),
        })
      }),
    [devices, floor.id, run, push, select],
  )

  const deleteRoom = useCallback(
    (room: Room) =>
      run(async () => {
        unwrap(await supabase.from('rooms').delete().eq('id', room.id).select())
        select(null)
        push({
          label: 'Hapus ruangan',
          undo: () => run(async () => void unwrap(await supabase.from('rooms').insert(room).select())),
          redo: () => run(async () => void unwrap(await supabase.from('rooms').delete().eq('id', room.id).select())),
        })
      }),
    [run, push, select],
  )

  // ---------- Dinding ----------
  const invalidateWalls = useCallback(() => qc.invalidateQueries({ queryKey: ['walls', floor.id] }), [qc, floor.id])

  const createWall = useCallback(
    (pts: Point[], material: string) =>
      run(async () => {
        const row: TablesInsert<'walls'> = { id: crypto.randomUUID(), floor_id: floor.id, material, points: pts.map((p) => ({ x: round(p.x), y: round(p.y) })) as unknown as Json }
        unwrap(await supabase.from('walls').insert(row).select().single())
        invalidateWalls()
        push({
          label: 'Tambah dinding',
          undo: () => run(async () => { unwrap(await supabase.from('walls').delete().eq('id', row.id!).select()); invalidateWalls() }),
          redo: () => run(async () => { unwrap(await supabase.from('walls').insert(row).select()); invalidateWalls() }),
        })
      }),
    [floor.id, run, push, invalidateWalls],
  )

  const updateWall = useCallback(
    (wall: Wall, values: Partial<Pick<Wall, 'material' | 'points'>>) =>
      run(async () => {
        const before = { material: wall.material, points: wall.points }
        unwrap(await supabase.from('walls').update(values).eq('id', wall.id).select())
        invalidateWalls()
        push({
          label: 'Ubah dinding',
          undo: () => run(async () => { unwrap(await supabase.from('walls').update(before).eq('id', wall.id).select()); invalidateWalls() }),
          redo: () => run(async () => { unwrap(await supabase.from('walls').update(values).eq('id', wall.id).select()); invalidateWalls() }),
        })
      }),
    [run, push, invalidateWalls],
  )

  const deleteWall = useCallback(
    (wall: Wall) =>
      run(async () => {
        unwrap(await supabase.from('walls').delete().eq('id', wall.id).select())
        invalidateWalls()
        select(null)
        push({
          label: 'Hapus dinding',
          undo: () => run(async () => { unwrap(await supabase.from('walls').insert(wall).select()); invalidateWalls() }),
          redo: () => run(async () => { unwrap(await supabase.from('walls').delete().eq('id', wall.id).select()); invalidateWalls() }),
        })
      }),
    [run, push, select, invalidateWalls],
  )

  return { createDevice, moveDevice, deleteDevice, unplaceDevice, placeDevice, createCable, updateCablePath, deleteCable, createRoom, deleteRoom, createWall, updateWall, deleteWall }
}

export type FloorActions = ReturnType<typeof useFloorActions>
