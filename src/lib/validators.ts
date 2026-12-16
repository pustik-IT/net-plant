import { z } from 'zod'
import { CHANNELS, WIDTHS, type Band } from './channel-utils'

// aa:bb:cc:dd:ee:ff, aa-bb-…, aabbccddeeff, atau format titik Cisco/Ruijie aabb.ccdd.eeff
const MAC_RE = /^(([0-9A-F]{2}[:-]?){5}[0-9A-F]{2}|[0-9A-F]{4}\.[0-9A-F]{4}\.[0-9A-F]{4})$/i
const IPV4_RE = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/

/** Normalisasi MAC ke format AA:BB:CC:DD:EE:FF. Mengembalikan null bila tidak valid. */
export function normalizeMac(input: string | null | undefined): string | null {
  if (!input) return null
  const raw = input.trim()
  if (!MAC_RE.test(raw)) return null
  const hex = raw.replace(/[^0-9a-f]/gi, '').toUpperCase()
  return hex.match(/.{2}/g)!.join(':')
}

export function isValidIPv4(input: string | null | undefined): boolean {
  return !!input && IPV4_RE.test(input.trim())
}

/** IPv4 atau IPv6 (sederhana) */
export function isValidIp(input: string | null | undefined): boolean {
  if (!input) return false
  const v = input.trim()
  if (isValidIPv4(v)) return true
  return /^[0-9a-f:]+$/i.test(v) && v.includes(':') && v.split(':').length <= 8
}

const optionalText = z
  .string()
  .trim()
  .transform((v) => (v === '' ? null : v))
  .nullable()
  .optional()

export const deviceSchema = z.object({
  name: z.string().trim().min(1, 'Nama wajib diisi').max(120),
  type: z.enum(['access_point', 'switch', 'router', 'rack', 'patch_panel', 'lan_port', 'other']),
  status: z.enum(['active', 'inactive', 'maintenance', 'broken']),
  floor_id: optionalText,
  room_id: optionalText,
  brand: optionalText,
  model: optionalText,
  serial_number: optionalText,
  mac_address: z
    .string()
    .trim()
    .optional()
    .nullable()
    .refine((v) => !v || normalizeMac(v) !== null, 'Format MAC tidak valid (contoh AA:BB:CC:DD:EE:FF)')
    .transform((v) => (v ? normalizeMac(v) : null)),
  ip_address: z
    .string()
    .trim()
    .optional()
    .nullable()
    .refine((v) => !v || isValidIp(v), 'Format IP tidak valid')
    .transform((v) => (v ? v : null)),
  firmware: optionalText,
  mount: z.enum(['ceiling', 'wall', 'rack', 'desk']).nullable().optional(),
  install_date: optionalText,
  warranty_until: optionalText,
  eol_date: optionalText,
  coverage_radius_m: z.coerce.number().positive('Harus > 0').max(200),
  coverage_mode: z.enum(['auto', 'manual']).default('auto'),
  ap_model_id: optionalText,
  network_model_id: optionalText,
  power_draw_w: z.preprocess(
    (v) => (v === '' || v == null ? null : Number(v)),
    z.number('Harus angka').positive('Harus > 0').max(100, 'Maks. 100 W').nullable(),
  ),
  notes: optionalText,
})
export type DeviceFormInput = z.input<typeof deviceSchema>
export type DeviceFormValues = z.output<typeof deviceSchema>

export const radioSchema = z
  .object({
    band: z.enum(['2.4GHz', '5GHz', '6GHz']),
    channel: z.coerce.number().int(),
    channel_width: z.coerce.number().int(),
    tx_power_dbm: z.union([z.literal(''), z.coerce.number().min(0).max(36)]).transform((v) => (v === '' ? null : v)),
    antenna_gain_dbi: z.union([z.literal(''), z.coerce.number().min(-5).max(20)]).default('').transform((v) => (v === '' ? null : v)),
    ssid_text: z.string().default(''),
    max_clients: z.union([z.literal(''), z.coerce.number().int().positive()]).transform((v) => (v === '' ? null : v)),
  })
  .superRefine((v, ctx) => {
    if (!CHANNELS[v.band as Band].includes(v.channel)) {
      ctx.addIssue({ code: 'custom', path: ['channel'], message: `Channel ${v.channel} tidak valid untuk ${v.band}` })
    }
    if (!WIDTHS[v.band as Band].includes(v.channel_width)) {
      ctx.addIssue({ code: 'custom', path: ['channel_width'], message: `Lebar ${v.channel_width} MHz tidak didukung ${v.band}` })
    }
  })
export type RadioFormInput = z.input<typeof radioSchema>
export type RadioFormValues = z.output<typeof radioSchema>

export function parseSsids(text: string): string[] {
  return text
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean)
}
