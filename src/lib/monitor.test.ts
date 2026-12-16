import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { ago, generateAgentToken, monitorState, sha256Hex } from './monitor'

const NOW = new Date('2026-12-16T10:00:00Z').getTime()
const iso = (minAgo: number) => new Date(NOW - minAgo * 60_000).toISOString()

describe('monitor', () => {
  it('status dari laporan agen', () => {
    expect(monitorState(undefined, NOW)).toBe('unmonitored')
    expect(monitorState({ enabled: false, online: true, last_check_at: iso(1) }, NOW)).toBe('unmonitored')
    expect(monitorState({ enabled: true, online: true, last_check_at: iso(2) }, NOW)).toBe('online')
    expect(monitorState({ enabled: true, online: false, last_check_at: iso(2) }, NOW)).toBe('offline')
    expect(monitorState({ enabled: true, online: true, last_check_at: iso(30) }, NOW)).toBe('stale')
  })
  it('waktu relatif', () => {
    expect(ago(iso(0.2), NOW)).toBe('baru saja')
    expect(ago(iso(5), NOW)).toBe('5 mnt lalu')
    expect(ago(iso(180), NOW)).toBe('3 jam lalu')
    expect(ago(null, NOW)).toBe('—')
  })
  it('token agen sesuai format Edge Function & hash SHA-256', async () => {
    const t = generateAgentToken()
    expect(t).toMatch(/^npa_[A-Za-z0-9_-]{20,}$/)
    expect(generateAgentToken()).not.toBe(t)
    expect(await sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  })
  it('skrip agen di public/ sama dengan tools/', () => {
    expect(readFileSync('public/netplant-agent.py', 'utf8')).toBe(readFileSync('tools/netplant-agent.py', 'utf8'))
  })
})
