import { describe, expect, it } from 'vitest'
import { computeCoverage, linkBudget, radiusForRssi, rssiAt } from './coverage'

const u6pro = { max_tx_24: 22, max_tx_5: 26, max_tx_6: null, gain_24: 4, gain_5: 6, gain_6: null }

describe('link budget', () => {
  it('memakai TX radio dan gain katalog', () => {
    const b = linkBudget({ band: '5GHz', channel: 36, tx_power_dbm: 20, antenna_gain_dbi: null }, u6pro, '5GHz')
    expect(b).toMatchObject({ txDbm: 20, txSource: 'radio', gainDbi: 6, gainSource: 'katalog', eirpDbm: 26, frequencyMHz: 5180, txAboveMax: false })
  })
  it('fallback ke TX maks katalog bila radio tanpa TX', () => {
    const b = linkBudget({ band: '2.4GHz', channel: 1, tx_power_dbm: null, antenna_gain_dbi: null }, u6pro, '2.4GHz')
    expect(b).toMatchObject({ txDbm: 22, txSource: 'katalog', gainDbi: 4, eirpDbm: 26 })
  })
  it('override gain radio & default tanpa katalog', () => {
    const b = linkBudget({ band: '5GHz', channel: 36, tx_power_dbm: 30, antenna_gain_dbi: 8 }, u6pro, '5GHz')
    expect(b).toMatchObject({ gainDbi: 8, gainSource: 'radio', txAboveMax: true })
    expect(linkBudget(null, null, '5GHz')).toMatchObject({ txDbm: 20, gainDbi: 3, txSource: 'default', gainSource: 'default' })
  })
})

describe('radius ITU-R P.1238', () => {
  it('U6 Pro 5 GHz 20 dBm, kantor (N=31), −67 dBm ≈ 15.3 m (margin 10 dB)', () => {
    expect(radiusForRssi(26, 5180, -67, 31)).toBeCloseTo(15.3, 1)
    expect(radiusForRssi(26, 5180, -67, 31, 8)).toBeCloseTo(17.7, 1)
  })
  it('radius dan RSSI saling konsisten', () => {
    const r = radiusForRssi(21, 2412, -67, 30)
    expect(rssiAt(21, 2412, r, 30)).toBe(-67)
  })
  it('EIRP lebih besar → radius lebih besar; lingkungan padat → lebih kecil', () => {
    expect(radiusForRssi(30, 5180, -67, 31)).toBeGreaterThan(radiusForRssi(26, 5180, -67, 31))
    expect(radiusForRssi(26, 5180, -67, 36)).toBeLessThan(radiusForRssi(26, 5180, -67, 31))
  })
  it('2.4 GHz menjangkau lebih jauh dari 5 GHz pada EIRP sama', () => {
    expect(radiusForRssi(24, 2437, -67, 30)).toBeGreaterThan(radiusForRssi(24, 5180, -67, 31))
  })
  it('dibatasi 1–200 m', () => {
    expect(radiusForRssi(-20, 5180, -40, 31)).toBe(1)
    expect(radiusForRssi(40, 2412, -95, 20)).toBe(200)
  })
})

describe('computeCoverage', () => {
  const radios = [{ band: '5GHz' as const, channel: 36, tx_power_dbm: 20, antenna_gain_dbi: null }]
  it('mode otomatis menghasilkan 3 cincin berurutan', () => {
    const c = computeCoverage({ mode: 'auto', manualRadiusM: 12, radios, model: u6pro, band: '5GHz', environment: 'office' })
    expect(c?.mode).toBe('auto')
    if (c?.mode === 'auto') {
      expect(c.rings.strong).toBeLessThan(c.rings.good)
      expect(c.rings.good).toBeLessThan(c.rings.edge)
      expect(c.N).toBe(31)
    }
  })
  it('null bila AP tidak punya radio di band tsb', () => {
    expect(computeCoverage({ mode: 'auto', manualRadiusM: 12, radios, model: u6pro, band: '2.4GHz', environment: 'office' })).toBeNull()
  })
  it('mode manual memakai radius tetap', () => {
    expect(computeCoverage({ mode: 'manual', manualRadiusM: 10, radios, model: u6pro, band: '2.4GHz', environment: 'office' })).toEqual({ mode: 'manual', radiusM: 10, areaM2: 314 })
  })
})
