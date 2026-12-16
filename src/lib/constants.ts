import type { Enums } from '@/types/database.types'
import type { BadgeTone } from '@/components/ui/badge'

export const DEVICE_TYPE_LABEL: Record<Enums<'device_type'>, string> = {
  access_point: 'Access Point',
  switch: 'Switch',
  router: 'Router',
  rack: 'Rak / Server',
  patch_panel: 'Patch Panel',
  lan_port: 'Titik LAN',
  other: 'Lainnya',
}

export const DEVICE_TYPE_COLOR: Record<Enums<'device_type'>, string> = {
  access_point: '#0d9488',
  switch: '#2563eb',
  router: '#7c3aed',
  rack: '#334155',
  patch_panel: '#ea580c',
  lan_port: '#ca8a04',
  other: '#64748b',
}

/** Kode singkat yang digambar di ikon kanvas */
export const DEVICE_TYPE_SHORT: Record<Enums<'device_type'>, string> = {
  access_point: 'AP',
  switch: 'SW',
  router: 'RT',
  rack: 'RK',
  patch_panel: 'PP',
  lan_port: 'LAN',
  other: '?',
}

export const STATUS_LABEL: Record<Enums<'device_status'>, string> = {
  active: 'Aktif',
  inactive: 'Nonaktif',
  maintenance: 'Maintenance',
  broken: 'Rusak',
}

export const STATUS_TONE: Record<Enums<'device_status'>, BadgeTone> = {
  active: 'green',
  inactive: 'gray',
  maintenance: 'yellow',
  broken: 'red',
}

export const STATUS_COLOR: Record<Enums<'device_status'>, string> = {
  active: '#16a34a',
  inactive: '#94a3b8',
  maintenance: '#f59e0b',
  broken: '#dc2626',
}

export const MOUNT_LABEL: Record<Enums<'mount_type'>, string> = {
  ceiling: 'Plafon',
  wall: 'Dinding',
  rack: 'Rak',
  desk: 'Meja',
}

export const CABLE_COLOR: Record<Enums<'cable_type'>, string> = {
  Cat5e: '#64748b',
  Cat6: '#2563eb',
  Cat6A: '#7c3aed',
  'Fiber SM': '#eab308',
  'Fiber MM': '#f97316',
}

export const ROOM_TYPE_LABEL: Record<Enums<'room_type'>, string> = {
  kantor: 'Kantor',
  ruang_server: 'Ruang Server',
  aula: 'Aula / Lobi',
  ruang_rapat: 'Ruang Rapat',
  koridor: 'Koridor',
  gudang: 'Gudang',
  lainnya: 'Lainnya',
}

export const ROOM_TYPE_COLOR: Record<Enums<'room_type'>, string> = {
  kantor: '#bbf7d0',
  ruang_server: '#fde68a',
  aula: '#bfdbfe',
  ruang_rapat: '#fbcfe8',
  koridor: '#e5e7eb',
  gudang: '#fed7aa',
  lainnya: '#ddd6fe',
}

export const ROLE_LABEL: Record<Enums<'user_role'>, string> = {
  admin: 'Admin',
  teknisi: 'Teknisi',
  viewer: 'Viewer',
}
