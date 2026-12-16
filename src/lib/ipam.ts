/**
 * Utilitas IPv4 untuk IPAM: parsing CIDR, keanggotaan subnet, pemakaian, IP bebas berikutnya,
 * dan parsing daftar VLAN tagged ("10,20,30-40").
 */
export function ipToInt(ip: string): number | null {
  const m = ip.trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?:\/\d+)?$/)
  if (!m) return null
  const parts = m.slice(1, 5).map(Number)
  if (parts.some((p) => p > 255)) return null
  return ((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3]
}

export const intToIp = (n: number) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.')

export type Subnet = { network: number; prefix: number; size: number; first: number; last: number; broadcast: number; cidr: string }

/** "10.10.1.0/24" → info subnet. /31 & /32 dianggap tanpa network/broadcast terpisah. */
export function parseCidr(cidr: string | null | undefined): Subnet | null {
  if (!cidr) return null
  const [ip, p] = cidr.trim().split('/')
  const base = ipToInt(ip)
  const prefix = p == null ? 32 : Number(p)
  if (base == null || !Number.isInteger(prefix) || prefix < 0 || prefix > 32) return null
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0
  const network = (base & mask) >>> 0
  const size = 2 ** (32 - prefix)
  const broadcast = (network + size - 1) >>> 0
  const usable = prefix >= 31
  return { network, prefix, size, broadcast, first: usable ? network : network + 1, last: usable ? broadcast : broadcast - 1, cidr: `${intToIp(network)}/${prefix}` }
}

export const inSubnet = (ip: string | null | undefined, s: Subnet | null) => {
  const n = ip ? ipToInt(ip) : null
  return n != null && s != null && n >= s.network && n <= s.broadcast
}

/** Jumlah alamat yang bisa dipakai host */
export const usableCount = (s: Subnet) => s.last - s.first + 1

/** IP bebas pertama (melewati gateway, IP terpakai, dan rentang DHCP bila ada). */
export function nextFreeIp(s: Subnet, used: Iterable<string>, reserved: { gateway?: string | null; dhcpStart?: string | null; dhcpEnd?: string | null } = {}): string | null {
  const taken = new Set<number>()
  for (const ip of used) {
    const n = ipToInt(ip)
    if (n != null) taken.add(n)
  }
  const gw = reserved.gateway ? ipToInt(reserved.gateway) : null
  if (gw != null) taken.add(gw)
  const ds = reserved.dhcpStart ? ipToInt(reserved.dhcpStart) : null
  const de = reserved.dhcpEnd ? ipToInt(reserved.dhcpEnd) : null
  for (let n = s.first; n <= s.last && n - s.first < 1_000_000; n++) {
    if (taken.has(n)) continue
    if (ds != null && de != null && n >= ds && n <= de) continue
    return intToIp(n)
  }
  return null
}

/** "10, 20, 30-32" → [10,20,30,31,32]; "all" → 'all'; tidak valid → null */
export function parseVlanList(text: string | null | undefined): number[] | 'all' | null {
  if (!text?.trim()) return []
  if (text.trim().toLowerCase() === 'all') return 'all'
  const out = new Set<number>()
  for (const part of text.split(',')) {
    const m = part.trim().match(/^(\d{1,4})(?:\s*-\s*(\d{1,4}))?$/)
    if (!m) return null
    const a = Number(m[1])
    const b = m[2] ? Number(m[2]) : a
    if (a < 1 || b > 4094 || a > b) return null
    for (let v = a; v <= b; v++) out.add(v)
  }
  return [...out].sort((x, y) => x - y)
}

/** Cari VLAN/subnet yang memuat IP perangkat */
export function subnetOf<T extends { subnet: string | null }>(ip: string | null | undefined, vlans: T[]): T | null {
  if (!ip) return null
  // pilih subnet paling spesifik (prefix terpanjang)
  let best: T | null = null
  let bestPrefix = -1
  for (const v of vlans) {
    const s = parseCidr(v.subnet)
    if (s && inSubnet(ip, s) && s.prefix > bestPrefix) {
      best = v
      bestPrefix = s.prefix
    }
  }
  return best
}
