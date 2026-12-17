import { describe, expect, it } from 'vitest'
import { apSummary, matchesQuery, netSummary, sortModels } from './catalogPick'

const nbs = { brand: 'Ruijie', model: 'RG-NBS3100-24GT4SFP-P', series: 'Reyee NBS', ports_rj45: 24, rj45_speed: '1G', ports_sfp: 4, ports_sfp_plus: 0, ports_hs: 0, poe_ports: 24, poe_budget_w: 370, form_factor: 'rack', layer: 'L2 managed (cloud)' }

describe('catalogPick', () => {
  it('ringkasan spesifikasi switch', () => {
    expect(netSummary(nbs)).toBe('24×1G · 4×SFP · PoE 24 port 370 W · rack')
    expect(netSummary({ ...nbs, ports_rj45: 8, ports_sfp: 0, ports_sfp_plus: 2, poe_ports: 0, poe_budget_w: null, form_factor: null })).toBe('8×1G · 2×SFP+')
  })
  it('ringkasan AP', () => {
    expect(apSummary({ brand: 'Ruijie', model: 'RG-RAP2260(G)', wifi_standard: 'Wi-Fi 6', max_clients: 256, notes: 'Reyee · plafon' })).toBe('Wi-Fi 6 · 256 klien · plafon')
  })
  it('pencarian toleran spasi & tanda hubung', () => {
    expect(matchesQuery(nbs, 'nbs3100')).toBe(true)
    expect(matchesQuery(nbs, 'NBS 3100 24')).toBe(true)
    expect(matchesQuery(nbs, 'ruijie nbs')).toBe(true)
    expect(matchesQuery(nbs, 'reyee')).toBe(true)
    expect(matchesQuery(nbs, 'crs326')).toBe(false)
    expect(matchesQuery(nbs, '')).toBe(true)
  })
  it('urutan alami', () => {
    const l = sortModels([{ brand: 'Ruijie', model: 'RG-ES224GC' }, { brand: 'MikroTik', model: 'CRS326' }, { brand: 'Ruijie', model: 'RG-ES208GC' }])
    expect(l.map((x) => x.model)).toEqual(['CRS326', 'RG-ES208GC', 'RG-ES224GC'])
  })
})
