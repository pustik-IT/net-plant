/** Status pemantauan perangkat dari laporan agen. */
export type MonitorState = 'online' | 'offline' | 'stale' | 'unmonitored'

export const MONITOR_LABEL: Record<MonitorState, string> = {
  online: 'Online',
  offline: 'Offline',
  stale: 'Tidak dilaporkan',
  unmonitored: 'Tidak dipantau',
}

/** Laporan lebih tua dari ini dianggap basi (agen mati / jaringan agen putus). */
export const STALE_MINUTES = 15

type Row = { enabled: boolean; online: boolean | null; last_check_at: string | null } | undefined

export function monitorState(row: Row, now = Date.now()): MonitorState {
  if (!row || !row.enabled || row.online == null || !row.last_check_at) return 'unmonitored'
  if (now - new Date(row.last_check_at).getTime() > STALE_MINUTES * 60_000) return 'stale'
  return row.online ? 'online' : 'offline'
}

/** "3 mnt lalu", "2 jam lalu", "5 hari lalu" */
export function ago(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return '—'
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000))
  if (s < 60) return 'baru saja'
  if (s < 3600) return `${Math.floor(s / 60)} mnt lalu`
  if (s < 86400) return `${Math.floor(s / 3600)} jam lalu`
  return `${Math.floor(s / 86400)} hari lalu`
}

/** Token agen: "npa_" + 32 byte acak (base64url) */
export function generateAgentToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  const b64 = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  return `npa_${b64}`
}

export async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}
