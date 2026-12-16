// Ekspor seluruh data organisasi ke satu berkas JSON (cadangan cepat dari aplikasi).
import { supabase } from './supabase'
import type { Database } from '@/types/database.types'

type TableName = keyof Database['public']['Tables']

/** Urutan = urutan pemulihan (induk lebih dulu). Token agen & status pantau tidak ikut (rahasia / data sementara). */
export const BACKUP_TABLES = [
  'organizations', 'profiles', 'buildings', 'floors', 'rooms', 'ap_models', 'network_models',
  'devices', 'ap_radios', 'device_ports', 'cables', 'walls', 'vlans', 'ssids',
  'wifi_scans', 'wifi_scan_results', 'maintenance_logs', 'price_items',
] as const satisfies readonly TableName[]

const PAGE = 1000

export interface BackupFile {
  app: 'NetPlant'
  format: 1
  exported_at: string
  organization: string | null
  counts: Record<string, number>
  tables: Record<string, unknown[]>
}

async function fetchAll(table: TableName): Promise<unknown[]> {
  const rows: unknown[] = []
  for (let from = 0; ; from += PAGE) {
    let q = supabase.from(table).select('*').range(from, from + PAGE - 1)
    // katalog bawaan (organization_id null) sama untuk semua organisasi: cukup salinan milik organisasi
    if (table === 'ap_models' || table === 'network_models') q = q.not('organization_id', 'is', null)
    const { data, error } = await q
    if (error) throw new Error(`${table}: ${error.message}`)
    rows.push(...(data ?? []))
    if (!data || data.length < PAGE) return rows
  }
}

export async function buildBackup(organization: string | null, onProgress?: (table: string, i: number, n: number) => void): Promise<BackupFile> {
  const tables: Record<string, unknown[]> = {}
  const counts: Record<string, number> = {}
  for (const [i, t] of BACKUP_TABLES.entries()) {
    onProgress?.(t, i, BACKUP_TABLES.length)
    tables[t] = await fetchAll(t)
    counts[t] = tables[t].length
  }
  return { app: 'NetPlant', format: 1, exported_at: new Date().toISOString(), organization, counts, tables }
}
