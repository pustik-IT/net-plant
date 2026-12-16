import { describe, expect, it } from 'vitest'
import { portSummary, totalPorts } from './networkModels'

const base = { ports_rj45: null, rj45_speed: null, ports_sfp: null, ports_sfp_plus: null, ports_hs: null, poe_ports: null, poe_budget_w: null }

describe('portSummary', () => {
  it('meringkas switch PoE', () => {
    const m = { ...base, ports_rj45: 24, rj45_speed: '1G', ports_sfp_plus: 4, poe_ports: 24, poe_budget_w: 370 }
    expect(portSummary(m)).toBe('24× RJ45 1G · 4× SFP+ · PoE 24 port / 370 W')
    expect(totalPorts(m)).toBe(28)
  })
  it('PoE tanpa budget & data kosong', () => {
    expect(portSummary({ ...base, ports_rj45: 5, poe_ports: 4 })).toBe('5× RJ45 · PoE 4 port')
    expect(portSummary(base)).toBe('Rincian port belum tersedia')
  })
})
