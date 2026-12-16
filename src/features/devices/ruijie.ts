// Konversi berkas ekspor daftar perangkat Ruijie Cloud (Excel/CSV) ke kolom template impor NetPlant.
// Header didukung dalam bahasa Indonesia (mis. "Nomor Seri", "IP Manajemen") maupun Inggris ("SN", "Management IP").
import type { Enums } from '@/types/database.types'

// rowsToObjects sudah mengubah header menjadi huruf kecil dengan spasi -> "_"
const COLS = {
  serial: ['nomor_seri', 'sn', 'serial_number', 'serial_no.', 'serial_no', 'serial'],
  alias: ['alias', 'device_alias', 'nama_perangkat', 'device_name'],
  mac: ['mac', 'mac_address', 'alamat_mac'],
  model: ['model', 'product_model', 'device_model'],
  ip: ['ip_manajemen', 'management_ip', 'mgmt_ip', 'manage_ip'],
  firmware: ['versi_firmware', 'firmware_version', 'software_version', 'firmware'],
  group: ['grup', 'group', 'group_name'],
  description: ['deskripsi', 'description'],
  online: ['status'],
} as const

type Col = keyof typeof COLS

function pick(o: Record<string, string>, col: Col): string {
  for (const k of COLS[col]) if (o[k] != null && o[k] !== '') return String(o[k]).trim()
  return ''
}

function hasCol(keys: Set<string>, col: Col) {
  return COLS[col].some((k) => keys.has(k))
}

/** Berkas dianggap ekspor Ruijie bila punya kolom serial, alias, MAC, model, dan IP manajemen, tanpa kolom "type" template NetPlant. */
export function isRuijieExport(objects: Record<string, string>[]): boolean {
  if (!objects.length) return false
  const keys = new Set(Object.keys(objects[0]))
  if (keys.has('type') || keys.has('name')) return false
  return (['serial', 'alias', 'mac', 'model', 'ip'] as Col[]).every((c) => hasCol(keys, c))
}

/** Tipe perangkat dari nama model Ruijie/Reyee. */
export function ruijieType(model: string): Enums<'device_type'> {
  const m = model.toUpperCase().replace(/^RG-/, '')
  if (/^(RAP|AP|EAP|WALL-?AP)/.test(m)) return 'access_point'
  if (/^(EG|RSR|NBR|EWR|EW\d)/.test(m)) return 'router'
  if (/^(ES|NBS|XS|S\d|CS\d|RG-S)/.test(m)) return 'switch'
  return 'other'
}

/** Nama model sesuai penamaan katalog ("AP720-L" -> "RG-AP720-L"). */
export function ruijieModel(model: string) {
  const m = model.trim()
  return !m || /^RG-/i.test(m) ? m : `RG-${m}`
}

/** "c4b2.5b37.0165" -> "c4b25b370165" (format titik khas Ruijie/Cisco) */
export const undotMac = (mac: string) => mac.replace(/\./g, '')

export interface RuijieSummary {
  total: number
  online: number
  groups: [string, number][]
}

/** Ubah baris ekspor Ruijie ke kolom template NetPlant (name, type, brand, model, …). */
export function ruijieToTemplate(objects: Record<string, string>[]): { rows: Record<string, string>[]; summary: RuijieSummary } {
  const groups = new Map<string, number>()
  let online = 0
  const rows = objects.map((o) => {
    const serial = pick(o, 'serial')
    const model = pick(o, 'model')
    const group = pick(o, 'group')
    const desc = pick(o, 'description')
    if (group) groups.set(group, (groups.get(group) ?? 0) + 1)
    if (/^online$/i.test(pick(o, 'online'))) online++
    return {
      name: pick(o, 'alias') || serial,
      type: ruijieType(model),
      status: 'active',
      brand: 'Ruijie',
      model: ruijieModel(model),
      serial_number: serial,
      mac_address: undotMac(pick(o, 'mac')),
      ip_address: pick(o, 'ip'),
      firmware: pick(o, 'firmware'),
      notes: [group && `Grup Ruijie Cloud: ${group}`, desc].filter(Boolean).join(' · '),
    }
  })
  return { rows, summary: { total: rows.length, online, groups: [...groups].sort((a, b) => b[1] - a[1]) } }
}
