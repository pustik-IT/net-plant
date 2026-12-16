import { describe, expect, it } from 'vitest'
import { autoPlan, hear, signalConflicts, type PlanRadio } from './channelPlan'
import { wallSegments } from './walls'

const SCALE = 20
const ap = (id: string, xm: number, ym: number, channel: number, band: PlanRadio['band'] = '2.4GHz', width = 20): PlanRadio => ({
  radioId: `r-${id}`, deviceId: id, name: id, x: xm * SCALE, y: ym * SCALE, band, channel, width,
  eirp: 20, freq: band === '2.4GHz' ? 2437 : 5180, N: 30,
})

describe('sinyal antar-AP', () => {
  it('dinding beton mengurangi sinyal', () => {
    const a = ap('A', 0, 0, 6)
    const b = ap('B', 10, 0, 6)
    const free = hear(a, b, [], SCALE)
    const walled = hear(a, b, wallSegments([{ points: [{ x: 100, y: -50 }, { x: 100, y: 50 }], material: 'concrete' }]), SCALE)
    expect(free - walled).toBe(12)
  })
  it('bentrok bila sinyal ≥ −82 dBm & channel bertumpuk', () => {
    const near = signalConflicts([ap('A', 0, 0, 6), ap('B', 8, 0, 6), ap('C', 9, 0, 1)], [], SCALE)
    expect(near.map((c) => `${c.a.name}-${c.b.name}`)).toEqual(['A-B'])
    expect(near[0].sameChannel).toBe(true)
    // jauh → tidak bentrok walau channel sama
    expect(signalConflicts([ap('A', 0, 0, 6), ap('B', 300, 0, 6)], [], SCALE)).toHaveLength(0)
  })
})

describe('autoPlan', () => {
  it('tiga AP berdekatan di 2.4 GHz mendapat 1/6/11 berbeda', () => {
    const res = autoPlan([ap('A', 0, 0, 6), ap('B', 10, 0, 6), ap('C', 5, 8, 6)], [], SCALE, 'ID')
    expect(new Set(res.map((r) => r.suggested))).toEqual(new Set([1, 6, 11]))
    expect(res.filter((r) => r.change)).toHaveLength(2) // satu AP tetap di channel 6
    expect(res.every((r) => (r.after.loadDbm ?? -200) <= (r.before.loadDbm ?? -200))).toBe(true)
  })
  it('jaringan luar ikut menghindarkan channel padat', () => {
    const external = [{ ssid: 'Tetangga', bssid: 'x', band: '2.4GHz' as const, channel: 1, width: 20, freqStart: null, freqEnd: null, rssi: -50, security: null, standard: null },
      { ssid: 'Tetangga2', bssid: 'y', band: '2.4GHz' as const, channel: 6, width: 20, freqStart: null, freqEnd: null, rssi: -55, security: null, standard: null }]
    const [r] = autoPlan([ap('A', 0, 0, 1)], [], SCALE, 'ID', external)
    expect(r.suggested).toBe(11)
  })
  it('5 GHz 80 MHz di Indonesia hanya 36/52/149 — non-DFS diutamakan saat seri', () => {
    const [r] = autoPlan([ap('A', 0, 0, 52, '5GHz', 80)], [], SCALE, 'ID')
    expect(r.suggested).toBe(52) // tetap: semua kosong, channel sekarang dipertahankan
    const [r2] = autoPlan([ap('A', 0, 0, 100, '5GHz', 80)], [], SCALE, 'ID') // ch 100 tidak diizinkan di ID
    expect(r2.suggested).toBe(36)
  })
})
