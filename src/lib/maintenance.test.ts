import { describe, expect, it } from 'vitest'
import { daysBetween, reminders, todayIso, warrantyStatus } from './maintenance'

const dev = (id: string, extra: Record<string, unknown> = {}) => ({ id, name: id.toUpperCase(), warranty_until: null, eol_date: null, status: 'active', ...extra })

describe('pengingat perawatan', () => {
  it('selisih hari kalender', () => {
    expect(daysBetween('2026-12-16', '2026-12-31')).toBe(15)
    expect(daysBetween('2026-12-16', '2026-12-01')).toBe(-15)
    expect(daysBetween('2026-02-28', '2026-03-01')).toBe(1)
    expect(todayIso(new Date(2026, 0, 5))).toBe('2026-01-05')
  })
  it('garansi, EoL & jadwal dalam jendela waktu', () => {
    const r = reminders(
      [
        dev('a', { warranty_until: '2026-12-01' }), // sudah habis
        dev('b', { warranty_until: '2027-02-01' }), // 47 hari lagi
        dev('c', { warranty_until: '2028-01-01' }), // jauh → tidak muncul
        dev('d', { eol_date: '2027-03-01' }), // 75 hari → masuk jendela 180
        dev('e', { warranty_until: '2026-01-01', status: 'inactive' }), // nonaktif → diabaikan
      ],
      [
        { device_id: 'a', performed_at: '2026-06-01', next_due: '2026-12-10' }, // lama
        { device_id: 'a', performed_at: '2026-11-01', next_due: '2027-05-01' }, // terbaru → belum waktunya
        { device_id: 'b', performed_at: '2026-11-01', next_due: '2026-12-20' }, // 4 hari lagi
      ],
      '2026-12-16',
    )
    expect(r.map((x) => `${x.deviceId}:${x.kind}:${x.days}`)).toEqual(['a:garansi:-15', 'b:jadwal:4', 'b:garansi:47', 'd:eol:75'])
    expect(r[0].overdue).toBe(true)
  })
  it('status garansi', () => {
    expect(warrantyStatus(null)).toBe('none')
    expect(warrantyStatus('2026-12-01', '2026-12-16')).toBe('expired')
    expect(warrantyStatus('2027-01-10', '2026-12-16')).toBe('soon')
    expect(warrantyStatus('2028-01-10', '2026-12-16')).toBe('active')
  })
})
