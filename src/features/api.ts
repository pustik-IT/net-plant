import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { unwrap } from '@/lib/query'
import type { Tables, TablesInsert, TablesUpdate } from '@/types/database.types'

export type Building = Tables<'buildings'>
export type Floor = Tables<'floors'>
export type Room = Tables<'rooms'>
export type Device = Tables<'devices'>
export type Radio = Tables<'ap_radios'>
export type Cable = Tables<'cables'>
export type Profile = Tables<'profiles'>
export type ChangeLog = Tables<'change_logs'>

export type FloorWithBuilding = Floor & { buildings: Pick<Building, 'id' | 'name'> | null }
export type DeviceWithRelations = Device & {
  floors: (Pick<Floor, 'id' | 'name' | 'building_id'> & { buildings: Pick<Building, 'id' | 'name'> | null }) | null
  rooms: Pick<Room, 'id' | 'name'> | null
  ap_radios: Radio[]
}

export const keys = {
  buildings: ['buildings'] as const,
  building: (id: string) => ['buildings', id] as const,
  floors: (buildingId?: string) => ['floors', buildingId ?? 'all'] as const,
  floor: (id: string) => ['floor', id] as const,
  rooms: (floorId: string) => ['rooms', floorId] as const,
  devices: ['devices'] as const,
  floorDevices: (floorId: string) => ['devices', 'floor', floorId] as const,
  cables: (floorId?: string) => ['cables', floorId ?? 'all'] as const,
  radios: ['radios'] as const,
  members: ['members'] as const,
  logs: (table?: string) => ['logs', table ?? 'all'] as const,
}

// ---------------- Buildings ----------------
export function useBuildings() {
  return useQuery({
    queryKey: keys.buildings,
    queryFn: async () =>
      unwrap(await supabase.from('buildings').select('*, floors(count)').order('name')) as (Building & { floors: { count: number }[] })[],
  })
}

export function useBuilding(id: string) {
  return useQuery({
    queryKey: keys.building(id),
    queryFn: async () => unwrap(await supabase.from('buildings').select('*').eq('id', id).single()),
  })
}

export function useSaveBuilding() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...values }: TablesInsert<'buildings'> & { id?: string }) =>
      id
        ? unwrap(await supabase.from('buildings').update(values).eq('id', id).select().single())
        : unwrap(await supabase.from('buildings').insert(values).select().single()),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.buildings }),
  })
}

export function useDeleteBuilding() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.from('buildings').delete().eq('id', id).select()),
    onSuccess: () => qc.invalidateQueries(),
  })
}

// ---------------- Floors ----------------
export function useFloors(buildingId?: string) {
  return useQuery({
    queryKey: keys.floors(buildingId),
    queryFn: async () => {
      let q = supabase.from('floors').select('*, buildings(id, name)').order('level')
      if (buildingId) q = q.eq('building_id', buildingId)
      return unwrap(await q) as FloorWithBuilding[]
    },
  })
}

export function useFloor(id: string) {
  return useQuery({
    queryKey: keys.floor(id),
    queryFn: async () => unwrap(await supabase.from('floors').select('*, buildings(id, name)').eq('id', id).single()) as FloorWithBuilding,
  })
}

export function useSaveFloor() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...values }: Partial<TablesInsert<'floors'>> & { id?: string }) =>
      id
        ? unwrap(await supabase.from('floors').update(values).eq('id', id).select().single())
        : unwrap(await supabase.from('floors').insert(values as TablesInsert<'floors'>).select().single()),
    onSuccess: (floor) => {
      qc.invalidateQueries({ queryKey: ['floors'] })
      qc.invalidateQueries({ queryKey: keys.floor(floor.id) })
      qc.invalidateQueries({ queryKey: keys.buildings })
      qc.invalidateQueries({ queryKey: keys.cables(floor.id) }) // panjang kabel ikut skala
    },
  })
}

export function useDeleteFloor() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.from('floors').delete().eq('id', id).select()),
    onSuccess: () => qc.invalidateQueries(),
  })
}

// ---------------- Rooms ----------------
export function useRooms(floorId: string) {
  return useQuery({
    queryKey: keys.rooms(floorId),
    enabled: !!floorId,
    queryFn: async () => unwrap(await supabase.from('rooms').select('*').eq('floor_id', floorId).order('name')),
  })
}

export function useSaveRoom() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...values }: Partial<TablesInsert<'rooms'>> & { id?: string }) =>
      id
        ? unwrap(await supabase.from('rooms').update(values).eq('id', id).select().single())
        : unwrap(await supabase.from('rooms').insert(values as TablesInsert<'rooms'>).select().single()),
    onSuccess: (room) => qc.invalidateQueries({ queryKey: keys.rooms(room.floor_id) }),
  })
}

export function useDeleteRoom() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (room: Pick<Room, 'id' | 'floor_id'>) => {
      unwrap(await supabase.from('rooms').delete().eq('id', room.id).select())
      return room
    },
    onSuccess: (room) => {
      qc.invalidateQueries({ queryKey: keys.rooms(room.floor_id) })
      qc.invalidateQueries({ queryKey: keys.devices })
    },
  })
}

// ---------------- Devices ----------------
const DEVICE_SELECT = '*, floors(id, name, building_id, buildings(id, name)), rooms(id, name), ap_radios(*)'

export function useDevices() {
  return useQuery({
    queryKey: keys.devices,
    queryFn: async () => unwrap(await supabase.from('devices').select(DEVICE_SELECT).order('name')) as DeviceWithRelations[],
  })
}

export function useFloorDevices(floorId: string) {
  return useQuery({
    queryKey: keys.floorDevices(floorId),
    queryFn: async () =>
      unwrap(await supabase.from('devices').select(DEVICE_SELECT).eq('floor_id', floorId).order('name')) as DeviceWithRelations[],
  })
}

function invalidateDevices(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: keys.devices })
  qc.invalidateQueries({ queryKey: keys.radios })
}

export function useSaveDevice() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...values }: TablesUpdate<'devices'> & { id?: string }) =>
      id
        ? unwrap(await supabase.from('devices').update(values).eq('id', id).select().single())
        : unwrap(await supabase.from('devices').insert(values as TablesInsert<'devices'>).select().single()),
    onSuccess: () => invalidateDevices(qc),
  })
}

export function useBulkInsertDevices() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (rows: TablesInsert<'devices'>[]) => unwrap(await supabase.from('devices').insert(rows).select()),
    onSuccess: () => invalidateDevices(qc),
  })
}

export function useDeleteDevice() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.from('devices').delete().eq('id', id).select()),
    onSuccess: () => {
      invalidateDevices(qc)
      qc.invalidateQueries({ queryKey: ['cables'] })
    },
  })
}

// ---------------- Radios ----------------
export function useRadios() {
  return useQuery({
    queryKey: keys.radios,
    queryFn: async () => unwrap(await supabase.from('ap_radios').select('*').order('band')),
  })
}

export function useSaveRadio() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...values }: Partial<TablesInsert<'ap_radios'>> & { id?: string }) =>
      id
        ? unwrap(await supabase.from('ap_radios').update(values).eq('id', id).select().single())
        : unwrap(await supabase.from('ap_radios').insert(values as TablesInsert<'ap_radios'>).select().single()),
    onSuccess: () => invalidateDevices(qc),
  })
}

export function useDeleteRadio() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.from('ap_radios').delete().eq('id', id).select()),
    onSuccess: () => invalidateDevices(qc),
  })
}

// ---------------- Cables ----------------
export function useCables(floorId?: string) {
  return useQuery({
    queryKey: keys.cables(floorId),
    queryFn: async () => {
      let q = supabase.from('cables').select('*').order('label')
      if (floorId) q = q.eq('floor_id', floorId)
      return unwrap(await q)
    },
  })
}

export function useSaveCable() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...values }: Partial<TablesInsert<'cables'>> & { id?: string }) =>
      id
        ? unwrap(await supabase.from('cables').update(values).eq('id', id).select().single())
        : unwrap(await supabase.from('cables').insert(values as TablesInsert<'cables'>).select().single()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cables'] }),
  })
}

export function useDeleteCable() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.from('cables').delete().eq('id', id).select()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['cables'] }),
  })
}

// ---------------- Members & logs ----------------
export function useMembers() {
  return useQuery({
    queryKey: keys.members,
    queryFn: async () => unwrap(await supabase.from('profiles').select('*').not('organization_id', 'is', null).order('created_at')),
  })
}

export function useChangeLogs(table?: string, limit = 50) {
  return useQuery({
    queryKey: [...keys.logs(table), limit],
    queryFn: async () => {
      let q = supabase.from('change_logs').select('*').order('created_at', { ascending: false }).limit(limit)
      if (table) q = q.eq('table_name', table)
      return unwrap(await q)
    },
  })
}

// ---------------- Realtime ----------------
/**
 * Nama channel realtime unik per pemakaian. supabase.channel(nama) mengembalikan channel yang SAMA
 * bila nama itu masih terbuka (mis. halaman lama belum selesai menutupnya saat pindah halaman,
 * atau dua komponen memakai hook yang sama); menambah .on() setelah subscribe() lalu melempar error.
 */
let channelSeq = 0
export const uniqueChannel = (base: string) => `${base}:${++channelSeq}:${Math.random().toString(36).slice(2, 8)}`

/** Dengarkan perubahan perangkat/kabel/ruangan pada satu lantai dan segarkan cache */
export function useFloorRealtime(floorId: string) {
  const qc = useQueryClient()
  useEffect(() => {
    const channel = supabase
      .channel(uniqueChannel(`floor-${floorId}`))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'devices', filter: `floor_id=eq.${floorId}` }, () =>
        qc.invalidateQueries({ queryKey: keys.devices }),
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'cables', filter: `floor_id=eq.${floorId}` }, () =>
        qc.invalidateQueries({ queryKey: ['cables'] }),
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rooms', filter: `floor_id=eq.${floorId}` }, () =>
        qc.invalidateQueries({ queryKey: keys.rooms(floorId) }),
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'walls', filter: `floor_id=eq.${floorId}` }, () =>
        qc.invalidateQueries({ queryKey: ['walls', floorId] }),
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ap_radios' }, () => qc.invalidateQueries({ queryKey: keys.devices }))
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [floorId, qc])
}

export function useAllRooms() {
  return useQuery({
    queryKey: ['rooms', 'all'],
    queryFn: async () => unwrap(await supabase.from('rooms').select('id, name, floor_id').order('name')),
  })
}

// ---------------- Katalog model AP ----------------
export type ApModel = Tables<'ap_models'>

export function useApModels() {
  return useQuery({
    queryKey: ['ap_models'],
    staleTime: 5 * 60_000,
    queryFn: async () => unwrap(await supabase.from('ap_models').select('*').order('brand').order('model')),
  })
}

export function useSaveApModel() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...values }: TablesInsert<'ap_models'> & { id?: string }) =>
      id
        ? unwrap(await supabase.from('ap_models').update(values).eq('id', id).select().single())
        : unwrap(await supabase.from('ap_models').insert(values).select().single()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['ap_models'] }),
  })
}

export function useDeleteApModel() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.from('ap_models').delete().eq('id', id).select()),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ap_models'] })
      qc.invalidateQueries({ queryKey: keys.devices })
    },
  })
}

// ---------------- Katalog model switch & router ----------------
export type NetworkModel = Tables<'network_models'>

export function useNetworkModels() {
  return useQuery({
    queryKey: ['network_models'],
    staleTime: 5 * 60_000,
    queryFn: async () =>
      unwrap(await supabase.from('network_models').select('*').order('brand').order('device_type').order('model')),
  })
}

export function useSaveNetworkModel() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...values }: TablesInsert<'network_models'> & { id?: string }) =>
      id
        ? unwrap(await supabase.from('network_models').update(values).eq('id', id).select().single())
        : unwrap(await supabase.from('network_models').insert(values).select().single()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['network_models'] }),
  })
}

export function useDeleteNetworkModel() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.from('network_models').delete().eq('id', id).select()),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['network_models'] })
      qc.invalidateQueries({ queryKey: keys.devices })
    },
  })
}

// ---------------- Port perangkat ----------------
export type DevicePort = Tables<'device_ports'>

/** Semua port organisasi (dipakai peta port, PoE, topologi). */
export function usePorts() {
  return useQuery({
    queryKey: ['ports'],
    queryFn: async () => unwrap(await supabase.from('device_ports').select('*').order('position')),
  })
}

export function useSavePort() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...values }: Partial<TablesInsert<'device_ports'>> & { id: string }) =>
      unwrap(await supabase.from('device_ports').update(values).eq('id', id).select().single()),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ports'] })
      qc.invalidateQueries({ queryKey: ['cables'] })
    },
  })
}

export function useCreatePorts() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (rows: TablesInsert<'device_ports'>[]) => unwrap(await supabase.from('device_ports').insert(rows).select()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['ports'] }),
  })
}

export function useDeletePorts() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (ids: string[]) => unwrap(await supabase.from('device_ports').delete().in('id', ids).select()),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ports'] })
      qc.invalidateQueries({ queryKey: ['cables'] })
    },
  })
}

// ---------------- WiFi Analyzer ----------------
export type Ssid = Tables<'ssids'>
export type WifiScan = Tables<'wifi_scans'>
export type WifiScanResult = Tables<'wifi_scan_results'>

export function useSsids() {
  return useQuery({
    queryKey: ['ssids'],
    queryFn: async () => unwrap(await supabase.from('ssids').select('*').order('name')),
  })
}

export function useSaveSsid() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...values }: TablesInsert<'ssids'> & { id?: string }) =>
      id
        ? unwrap(await supabase.from('ssids').update(values).eq('id', id).select().single())
        : unwrap(await supabase.from('ssids').insert(values).select().single()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['ssids'] }),
  })
}

export function useDeleteSsid() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.from('ssids').delete().eq('id', id).select()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['ssids'] }),
  })
}

export function useWifiScans() {
  return useQuery({
    queryKey: ['wifi_scans'],
    queryFn: async () =>
      unwrap(await supabase.from('wifi_scans').select('*, wifi_scan_results(count)').order('scanned_at', { ascending: false }).limit(200)) as unknown as (WifiScan & {
        wifi_scan_results: { count: number }[]
      })[],
  })
}

/** Hasil beberapa scan sekaligus */
export function useScanResults(scanIds: string[]) {
  return useQuery({
    queryKey: ['wifi_scan_results', [...scanIds].sort().join(',')],
    enabled: scanIds.length > 0,
    queryFn: async () => unwrap(await supabase.from('wifi_scan_results').select('*').in('scan_id', scanIds).order('rssi', { ascending: false })),
  })
}

export function useCreateScan() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ scan, results }: { scan: TablesInsert<'wifi_scans'>; results: Omit<TablesInsert<'wifi_scan_results'>, 'scan_id'>[] }) => {
      const created = unwrap(await supabase.from('wifi_scans').insert(scan).select().single())
      try {
        if (results.length) unwrap(await supabase.from('wifi_scan_results').insert(results.map((r) => ({ ...r, scan_id: created.id }))).select('id'))
      } catch (err) {
        await supabase.from('wifi_scans').delete().eq('id', created.id) // jangan tinggalkan sesi kosong
        throw err
      }
      return created
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['wifi_scans'] }),
  })
}

export function useDeleteScan() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.from('wifi_scans').delete().eq('id', id).select()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['wifi_scans'] }),
  })
}

// ---------------- Dinding ----------------
export type Wall = Tables<'walls'>

export function useWalls(floorId: string) {
  return useQuery({
    queryKey: ['walls', floorId],
    enabled: !!floorId,
    queryFn: async () => unwrap(await supabase.from('walls').select('*').eq('floor_id', floorId).order('created_at')),
  })
}

// ---------------- VLAN & subnet ----------------
export type Vlan = Tables<'vlans'>

export function useVlans() {
  return useQuery({
    queryKey: ['vlans'],
    queryFn: async () => unwrap(await supabase.from('vlans').select('*').order('vlan_id')),
  })
}

export function useSaveVlan() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...values }: TablesInsert<'vlans'> & { id?: string }) =>
      id
        ? unwrap(await supabase.from('vlans').update(values).eq('id', id).select().single())
        : unwrap(await supabase.from('vlans').insert(values).select().single()),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['vlans'] })
      qc.invalidateQueries({ queryKey: ['ssids'] })
    },
  })
}

export function useDeleteVlan() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.from('vlans').delete().eq('id', id).select()),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['vlans'] })
      qc.invalidateQueries({ queryKey: ['ssids'] })
    },
  })
}

// ---------------- Perawatan ----------------
export type MaintenanceLog = Tables<'maintenance_logs'>

/** Log perawatan satu perangkat (lengkap) */
export function useMaintenanceLogs(deviceId: string) {
  return useQuery({
    queryKey: ['maintenance', deviceId],
    queryFn: async () => unwrap(await supabase.from('maintenance_logs').select('*').eq('device_id', deviceId).order('performed_at', { ascending: false }).order('created_at', { ascending: false })),
  })
}

/** Ringkasan semua log (untuk pengingat dashboard) */
export function useMaintenanceSchedule() {
  return useQuery({
    queryKey: ['maintenance', 'schedule'],
    queryFn: async () => unwrap(await supabase.from('maintenance_logs').select('device_id, performed_at, next_due').order('performed_at', { ascending: false }).limit(5000)),
  })
}

export function useSaveMaintenance() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...values }: TablesInsert<'maintenance_logs'> & { id?: string }) =>
      id
        ? unwrap(await supabase.from('maintenance_logs').update(values).eq('id', id).select().single())
        : unwrap(await supabase.from('maintenance_logs').insert(values).select().single()),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['maintenance'] })
      qc.invalidateQueries({ queryKey: keys.devices }) // firmware bisa ikut berubah
    },
  })
}

export function useDeleteMaintenance() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.from('maintenance_logs').delete().eq('id', id).select()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['maintenance'] }),
  })
}

// ---------------- Pemantauan (agen) ----------------
export type AgentToken = Omit<Tables<'agent_tokens'>, 'token_hash'>
export type DeviceMonitor = Tables<'device_monitor'>
const AGENT_COLS = 'id, organization_id, name, token_hint, created_by, created_at, last_used_at, revoked_at'

export function useAgentTokens(enabled = true) {
  return useQuery({
    queryKey: ['agent_tokens'],
    enabled,
    queryFn: async () => unwrap(await supabase.from('agent_tokens').select(AGENT_COLS).order('created_at', { ascending: false })) as AgentToken[],
  })
}

/** Simpan token baru (hanya hash). Token asli dikembalikan sekali untuk ditampilkan. */
export function useCreateAgentToken() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ name, tokenHash, hint }: { name: string; tokenHash: string; hint: string }) =>
      unwrap(await supabase.from('agent_tokens').insert({ name, token_hash: tokenHash, token_hint: hint }).select(AGENT_COLS).single()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['agent_tokens'] }),
  })
}

export function useRevokeAgentToken() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.from('agent_tokens').update({ revoked_at: new Date().toISOString() }).eq('id', id).select(AGENT_COLS)),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['agent_tokens'] }),
  })
}

export function useDeviceMonitor() {
  const qc = useQueryClient()
  useEffect(() => {
    const channel = supabase
      .channel(uniqueChannel('device-monitor'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'device_monitor' }, () => qc.invalidateQueries({ queryKey: ['device_monitor'] }))
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [qc])
  return useQuery({
    queryKey: ['device_monitor'],
    refetchInterval: 60_000, // status "basi" ikut diperbarui walau tidak ada laporan baru
    queryFn: async () => unwrap(await supabase.from('device_monitor').select('*')),
  })
}

export function useSetMonitoring() {
  const qc = useQueryClient()
  return useMutation({
    // update dulu, insert bila belum ada (pengguna hanya punya hak kolom `enabled`, jadi upsert tidak dipakai)
    mutationFn: async ({ deviceId, enabled }: { deviceId: string; enabled: boolean }) => {
      const upd = unwrap(await supabase.from('device_monitor').update({ enabled }).eq('device_id', deviceId).select('device_id'))
      if (!upd.length) unwrap(await supabase.from('device_monitor').insert({ device_id: deviceId, enabled }).select('device_id'))
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['device_monitor'] }),
  })
}

// ---------------- Daftar harga (estimasi biaya) ----------------
export type PriceItemRow = Tables<'price_items'>

export function usePriceItems() {
  return useQuery({
    queryKey: ['price_items'],
    queryFn: async () => unwrap(await supabase.from('price_items').select('*').order('label')),
  })
}

export function useSavePriceItem() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...values }: TablesInsert<'price_items'> & { id?: string }) =>
      id
        ? unwrap(await supabase.from('price_items').update(values).eq('id', id).select().single())
        : unwrap(await supabase.from('price_items').insert(values).select().single()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['price_items'] }),
  })
}

export function useDeletePriceItem() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => unwrap(await supabase.from('price_items').delete().eq('id', id).select()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['price_items'] }),
  })
}

// ---------------- Laporan kondisi perangkat ----------------
/** Riwayat perubahan status online/offline sejak tanggal tertentu (dibatasi 20.000 baris). */
export function useStatusEvents(sinceIso: string) {
  return useQuery({
    queryKey: ['status_events', sinceIso],
    queryFn: async () =>
      unwrap(await supabase.from('device_status_events').select('device_id, online, at').gte('at', sinceIso).order('at').limit(20000)),
  })
}

/** Semua log perawatan (kolom ringkas) untuk laporan. */
export function useMaintenanceForReport() {
  return useQuery({
    queryKey: ['maintenance_logs', 'report'],
    queryFn: async () =>
      unwrap(await supabase.from('maintenance_logs').select('device_id, performed_at, next_due, kind, cost, downtime_minutes').order('performed_at')),
  })
}
