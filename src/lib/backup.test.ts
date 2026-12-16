import { describe, expect, it, vi } from 'vitest'

const calls: { table: string; from: number; to: number; notNull: boolean }[] = []
vi.mock('./supabase', () => ({
  supabase: {
    from: (table: string) => ({
      select: () => {
        const q = {
          _from: 0, _to: 0, _notNull: false,
          range(a: number, b: number) { q._from = a; q._to = b; return q },
          not() { q._notNull = true; return q },
          then(res: (v: { data: unknown[]; error: null }) => void) {
            calls.push({ table, from: q._from, to: q._to, notNull: q._notNull })
            const total = table === 'devices' ? 2345 : 3
            const n = Math.max(0, Math.min(q._to + 1, total) - q._from)
            res({ data: Array.from({ length: n }, (_, i) => ({ id: q._from + i })), error: null })
          },
        }
        return q
      },
    }),
  },
}))

describe('backup', () => {
  it('mengambil semua halaman & semua tabel', async () => {
    const { buildBackup, BACKUP_TABLES } = await import('./backup')
    const progress: string[] = []
    const f = await buildBackup('Kampus', (t) => progress.push(t))
    expect(f.app).toBe('NetPlant')
    expect(Object.keys(f.tables)).toEqual([...BACKUP_TABLES])
    expect(f.counts.devices).toBe(2345)
    expect(calls.filter((c) => c.table === 'devices').map((c) => c.from)).toEqual([0, 1000, 2000])
    expect(calls.find((c) => c.table === 'ap_models')?.notNull).toBe(true)
    expect(calls.find((c) => c.table === 'devices')?.notNull).toBe(false)
    expect(progress).toEqual([...BACKUP_TABLES])
    expect(Object.keys(f.tables)).not.toContain('agent_tokens')
  })
})
