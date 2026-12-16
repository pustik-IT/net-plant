import { isValidIp, normalizeMac } from '@/lib/validators'
import { isValidChannel, type Band } from '@/lib/channel-utils'
import { DEVICE_TYPE_LABEL, MOUNT_LABEL, STATUS_LABEL } from '@/lib/constants'
import type { Enums, TablesInsert } from '@/types/database.types'

export type ImportFloor = { id: string; name: string; buildingName: string }
export type ImportRoom = { id: string; name: string; floor_id: string }
export type ExistingKeys = { macs: Set<string>; ips: Set<string>; serials: Set<string> }

export type ParsedImportRow = {
  line: number
  raw: Record<string, string>
  device: TablesInsert<'devices'> | null
  radios: { band: Band; channel: number }[]
  errors: string[]
}

const norm = (s: unknown) => String(s ?? '').trim()
const lower = (s: string) => s.toLowerCase()

function matchEnum<T extends string>(value: string, codes: readonly T[], labels: Record<T, string>): T | null {
  const v = lower(value)
  if (!v) return null
  const byCode = codes.find((c) => lower(c) === v)
  if (byCode) return byCode
  const byLabel = codes.find((c) => lower(labels[c]) === v)
  return byLabel ?? null
}

/** Ubah matriks sel (baris pertama = header) menjadi objek per baris */
export function rowsToObjects(matrix: unknown[][]): Record<string, string>[] {
  if (!matrix.length) return []
  const header = matrix[0].map((h) => lower(norm(h)).replace(/\s+/g, '_'))
  return matrix
    .slice(1)
    .filter((r) => r.some((c) => norm(c) !== ''))
    .map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] instanceof Date ? (r[i] as Date).toISOString().slice(0, 10) : norm(r[i])])))
}

const TYPES = ['access_point', 'switch', 'router', 'rack', 'patch_panel', 'lan_port', 'other'] as const
const STATUSES = ['active', 'inactive', 'maintenance', 'broken'] as const
const MOUNTS = ['ceiling', 'wall', 'rack', 'desk'] as const

export function validateImport(
  objects: Record<string, string>[],
  floors: ImportFloor[],
  rooms: ImportRoom[],
  existing: ExistingKeys,
): ParsedImportRow[] {
  const seen = { macs: new Set<string>(), ips: new Set<string>(), serials: new Set<string>() }
  return objects.map((raw, idx) => {
    const errors: string[] = []
    const name = raw.name
    if (!name) errors.push('Nama wajib diisi')

    const type = matchEnum(raw.type || 'access_point', TYPES, DEVICE_TYPE_LABEL as Record<(typeof TYPES)[number], string>)
    if (!type) errors.push(`Tipe "${raw.type}" tidak dikenal`)
    const status = matchEnum(raw.status || 'active', STATUSES, STATUS_LABEL as Record<(typeof STATUSES)[number], string>)
    if (!status) errors.push(`Status "${raw.status}" tidak dikenal`)
    const mount = raw.mount ? matchEnum(raw.mount, MOUNTS, MOUNT_LABEL as Record<(typeof MOUNTS)[number], string>) : null
    if (raw.mount && !mount) errors.push(`Pemasangan "${raw.mount}" tidak dikenal`)

    let mac: string | null = null
    if (raw.mac_address) {
      mac = normalizeMac(raw.mac_address)
      if (!mac) errors.push('Format MAC tidak valid')
      else if (existing.macs.has(mac) || seen.macs.has(mac)) errors.push(`MAC ${mac} duplikat`)
      else seen.macs.add(mac)
    }
    const ip = raw.ip_address || null
    if (ip) {
      if (!isValidIp(ip)) errors.push('Format IP tidak valid')
      else if (existing.ips.has(ip) || seen.ips.has(ip)) errors.push(`IP ${ip} duplikat`)
      else seen.ips.add(ip)
    }
    const serial = raw.serial_number || null
    if (serial) {
      if (existing.serials.has(serial) || seen.serials.has(serial)) errors.push(`Serial ${serial} duplikat`)
      else seen.serials.add(serial)
    }
    if (raw.install_date && !/^\d{4}-\d{2}-\d{2}$/.test(raw.install_date)) errors.push('Tanggal harus format YYYY-MM-DD')

    let floor_id: string | null = null
    if (raw.floor) {
      const f = floors.find(
        (x) => lower(x.name) === lower(raw.floor) && (!raw.building || lower(x.buildingName) === lower(raw.building)),
      )
      if (!f) errors.push(`Lantai "${raw.building ? raw.building + ' · ' : ''}${raw.floor}" tidak ditemukan`)
      else floor_id = f.id
    }
    let room_id: string | null = null
    if (raw.room) {
      const r = rooms.find((x) => lower(x.name) === lower(raw.room) && (!floor_id || x.floor_id === floor_id))
      if (!r) errors.push(`Ruangan "${raw.room}" tidak ditemukan`)
      else room_id = r.id
    }

    const radios: { band: Band; channel: number }[] = []
    const addRadios = (band: Band, text: string | undefined) => {
      if (!text) return
      for (const part of text.split(/[/,;]/).map((s) => s.trim()).filter(Boolean)) {
        const ch = Number(part)
        if (!Number.isInteger(ch) || !isValidChannel(band, ch)) errors.push(`Channel ${band} "${part}" tidak valid`)
        else radios.push({ band, channel: ch })
      }
    }
    addRadios('2.4GHz', raw.channel_24)
    addRadios('5GHz', raw.channel_5)
    addRadios('6GHz', raw.channel_6)
    if (radios.length && type && type !== 'access_point') errors.push('Channel hanya untuk tipe access_point')

    const device: TablesInsert<'devices'> | null = errors.length
      ? null
      : {
          id: crypto.randomUUID(),
          name,
          type: type as Enums<'device_type'>,
          status: status as Enums<'device_status'>,
          brand: raw.brand || null,
          model: raw.model || null,
          serial_number: serial,
          mac_address: mac,
          ip_address: ip,
          firmware: raw.firmware || null,
          mount: mount as Enums<'mount_type'> | null,
          install_date: raw.install_date || null,
          floor_id,
          room_id,
          notes: raw.notes || null,
        }
    return { line: idx + 2, raw, device, radios, errors }
  })
}
