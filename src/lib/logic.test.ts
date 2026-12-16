import { describe, expect, it } from 'vitest'
import { polylineLength, pxToMeters, pointInPolygon, toPoints, snapPoint } from './geometry'
import { channelsOverlap, findConflicts, isValidChannel, isValidWidth, channelColor, type RadioForConflict } from './channel-utils'
import { normalizeMac, isValidIp, isValidIPv4, deviceSchema, radioSchema, parseSsids } from './validators'

describe('geometri & panjang kabel', () => {
  it('menghitung panjang polyline', () => {
    const path = [
      { x: 60, y: 60 },
      { x: 190, y: 60 },
      { x: 190, y: 140 },
      { x: 300, y: 140 },
    ]
    expect(polylineLength(path)).toBe(320)
    expect(pxToMeters(polylineLength(path), 20)).toBe(16)
  })
  it('polyline kosong / satu titik = 0', () => {
    expect(polylineLength([])).toBe(0)
    expect(polylineLength([{ x: 1, y: 1 }])).toBe(0)
  })
  it('skala 0 aman', () => expect(pxToMeters(100, 0)).toBe(0))
  it('point in polygon', () => {
    const sq = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ]
    expect(pointInPolygon({ x: 5, y: 5 }, sq)).toBe(true)
    expect(pointInPolygon({ x: 15, y: 5 }, sq)).toBe(false)
  })
  it('toPoints membuang data rusak', () => {
    expect(toPoints([{ x: 1, y: 2 }, { x: 'a' }, null, 5])).toEqual([{ x: 1, y: 2 }])
    expect(toPoints('bukan array')).toEqual([])
  })
  it('snap ke grid', () => {
    expect(snapPoint({ x: 13, y: 27 }, 10, true)).toEqual({ x: 10, y: 30 })
    expect(snapPoint({ x: 13, y: 27 }, 10, false)).toEqual({ x: 13, y: 27 })
  })
})

describe('validasi channel', () => {
  it('2.4GHz hanya 1-13', () => {
    expect(isValidChannel('2.4GHz', 1)).toBe(true)
    expect(isValidChannel('2.4GHz', 13)).toBe(true)
    expect(isValidChannel('2.4GHz', 14)).toBe(false)
  })
  it('5GHz sesuai daftar', () => {
    expect(isValidChannel('5GHz', 36)).toBe(true)
    expect(isValidChannel('5GHz', 165)).toBe(true)
    expect(isValidChannel('5GHz', 38)).toBe(false)
  })
  it('6GHz: 2 dan 1,5,9..233', () => {
    expect(isValidChannel('6GHz', 2)).toBe(true)
    expect(isValidChannel('6GHz', 233)).toBe(true)
    expect(isValidChannel('6GHz', 3)).toBe(false)
  })
  it('lebar channel per band', () => {
    expect(isValidWidth('2.4GHz', 80)).toBe(false)
    expect(isValidWidth('5GHz', 160)).toBe(true)
    expect(isValidWidth('6GHz', 320)).toBe(true)
  })
})

describe('tumpang tindih channel', () => {
  it('2.4GHz: 1/6/11 tidak tumpang tindih', () => {
    expect(channelsOverlap({ band: '2.4GHz', channel: 1, width: 20 }, { band: '2.4GHz', channel: 6, width: 20 })).toBe(false)
    expect(channelsOverlap({ band: '2.4GHz', channel: 6, width: 20 }, { band: '2.4GHz', channel: 11, width: 20 })).toBe(false)
  })
  it('2.4GHz: channel berdekatan tumpang tindih', () => {
    expect(channelsOverlap({ band: '2.4GHz', channel: 1, width: 20 }, { band: '2.4GHz', channel: 3, width: 20 })).toBe(true)
    expect(channelsOverlap({ band: '2.4GHz', channel: 6, width: 20 }, { band: '2.4GHz', channel: 6, width: 20 })).toBe(true)
  })
  it('5GHz: 36@80 bertabrakan dengan 44@20, tidak dengan 52@20', () => {
    expect(channelsOverlap({ band: '5GHz', channel: 36, width: 80 }, { band: '5GHz', channel: 44, width: 20 })).toBe(true)
    expect(channelsOverlap({ band: '5GHz', channel: 36, width: 80 }, { band: '5GHz', channel: 52, width: 20 })).toBe(false)
  })
  it('5GHz: 36@20 dan 40@20 tidak tumpang tindih', () => {
    expect(channelsOverlap({ band: '5GHz', channel: 36, width: 20 }, { band: '5GHz', channel: 40, width: 20 })).toBe(false)
  })
  it('band berbeda tidak pernah bentrok', () => {
    expect(channelsOverlap({ band: '2.4GHz', channel: 6, width: 20 }, { band: '5GHz', channel: 36, width: 20 })).toBe(false)
  })
})

describe('deteksi bentrok berdasar jarak', () => {
  const base = (id: string, dev: string, x: number, ch: number, floor = 'f1'): RadioForConflict => ({
    id, deviceId: dev, deviceName: dev, floorId: floor, position: { x, y: 0 }, band: '2.4GHz', channel: ch, width: 20,
  })
  it('menandai AP dekat dengan channel sama', () => {
    const c = findConflicts([base('r1', 'A', 0, 6), base('r2', 'B', 200, 6)], 15, { f1: 20 })
    expect(c).toHaveLength(1)
    expect(c[0].distanceM).toBe(10)
    expect(c[0].sameChannel).toBe(true)
  })
  it('mengabaikan AP jauh', () => {
    expect(findConflicts([base('r1', 'A', 0, 6), base('r2', 'B', 400, 6)], 15, { f1: 20 })).toHaveLength(0)
  })
  it('mengabaikan lantai berbeda dan radio dari AP yang sama', () => {
    expect(findConflicts([base('r1', 'A', 0, 6), base('r2', 'B', 10, 6, 'f2')], 15, { f1: 20, f2: 20 })).toHaveLength(0)
    expect(findConflicts([base('r1', 'A', 0, 6), base('r2', 'A', 0, 6)], 15, { f1: 20 })).toHaveLength(0)
  })
  it('warna channel standar', () => {
    expect(channelColor('2.4GHz', 3)).toBe('#f59e0b')
  })
})

describe('validator MAC & IP', () => {
  it('normalisasi MAC', () => {
    expect(normalizeMac('aa-bb-cc-dd-ee-ff')).toBe('AA:BB:CC:DD:EE:FF')
    expect(normalizeMac('aabbccddeeff')).toBe('AA:BB:CC:DD:EE:FF')
    expect(normalizeMac('AA:BB:CC:DD:EE')).toBeNull()
    expect(normalizeMac('GG:BB:CC:DD:EE:FF')).toBeNull()
  })
  it('IP', () => {
    expect(isValidIPv4('10.10.1.11')).toBe(true)
    expect(isValidIPv4('256.1.1.1')).toBe(false)
    expect(isValidIp('fe80::1')).toBe(true)
    expect(isValidIp('abc')).toBe(false)
  })
  it('skema perangkat menormalkan MAC dan menolak IP salah', () => {
    const ok = deviceSchema.safeParse({ name: 'AP1', type: 'access_point', status: 'active', mac_address: 'aabbccddeeff', ip_address: '', coverage_radius_m: '12' })
    expect(ok.success && ok.data.mac_address).toBe('AA:BB:CC:DD:EE:FF')
    const bad = deviceSchema.safeParse({ name: 'AP1', type: 'access_point', status: 'active', ip_address: '999.1.1.1', coverage_radius_m: 12 })
    expect(bad.success).toBe(false)
  })
  it('skema radio menolak channel tidak valid', () => {
    expect(radioSchema.safeParse({ band: '2.4GHz', channel: 14, channel_width: 20, tx_power_dbm: '', max_clients: '' }).success).toBe(false)
    expect(radioSchema.safeParse({ band: '5GHz', channel: 36, channel_width: 80, tx_power_dbm: '20', max_clients: '' }).success).toBe(true)
  })
  it('parse SSID', () => expect(parseSsids('A, B\nC,,')).toEqual(['A', 'B', 'C']))
})
