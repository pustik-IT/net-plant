import { describe, expect, it } from 'vitest'
import { detectFormat, parseScan, percentToDbm } from './wifiScan'
import { frequencyRange } from './channel-utils'
import {
  candidateChannels, channelLoad, levelOf, matchOwn, mergeScans, rateChannels, recommendForAps, type OwnAp,
} from './wifiAnalysis'

const WA = `Time Stamp|SSID|BSSID|Strength|Primary Channel|Primary Frequency|Center Channel|Center Frequency|Width (Range)|Distance|802.11mc|Security|Standard|FastRoaming
2026/12/16-14:50:01|KAMPUS|aa:bb:cc:00:00:11|-48dBm|36|5180MHz|42|5210MHz|80MHz (5170 - 5250)|~1.5m|false|[WPA2-PSK-CCMP][RSN-PSK-CCMP][ESS]|802.11ax|802.11r
2026/12/16-14:50:01|Tetangga|11:22:33:44:55:66|-70dBm|6|2437MHz|6|2437MHz|20MHz (2427 - 2447)|~20m|false|[WPA2-PSK-CCMP][ESS]|802.11n|
2026/12/16-14:50:01|***|11:22:33:44:55:77|-80dBm|1|2412MHz|1|2412MHz|20MHz (2402 - 2422)|~60m|false|[ESS]|802.11n|
`

const NETSH = `Interface name : Wi-Fi
There are 2 networks currently visible.

SSID 1 : KAMPUS
    Network type            : Infrastructure
    Authentication          : WPA2-Personal
    Encryption              : CCMP
    BSSID 1                 : aa:bb:cc:00:00:12
         Signal             : 80%
         Radio type         : 802.11ax
         Band               : 2.4 GHz
         Channel            : 11
    BSSID 2                 : aa:bb:cc:00:00:11
         Signal             : 90%
         Radio type         : 802.11ax
         Band               : 5 GHz
         Channel            : 36

SSID 2 : Kafe
    Network type            : Infrastruktur
    Autentikasi             : Open
    BSSID 1                 : 66:55:44:33:22:11
         Sinyal             : 40%
         Saluran            : 6
`

const NMCLI_T = `KAMPUS:AA\\:BB\\:CC\\:00\\:00\\:11:36:5180 MHz:96:WPA2
Tetangga:11\\:22\\:33\\:44\\:55\\:66:6:2437 MHz:60:WPA1 WPA2
`

const NMCLI_TABLE = `IN-USE  BSSID              SSID          MODE   CHAN  RATE        SIGNAL  BARS  SECURITY
*       AA:BB:CC:00:00:11  KAMPUS        Infra  36    270 Mbit/s  96      ▂▄▆█  WPA2
        11:22:33:44:55:66  Toko Sebelah  Infra  6     130 Mbit/s  60      ▂▄▆_  WPA1 WPA2
`

const CSV = `ssid,bssid,channel,rssi,band,width
KAMPUS,aa:bb:cc:00:00:11,36,-50,5,80
Tetangga,11:22:33:44:55:66,6,-70,2.4,20
rusak,bukan-mac,6,-70,2.4,20
`

describe('detectFormat & parseScan', () => {
  it('WiFiAnalyzer Android', () => {
    expect(detectFormat(WA)).toBe('wifianalyzer')
    const r = parseScan(WA)
    expect(r.nets).toHaveLength(3)
    expect(r.nets[0]).toMatchObject({ ssid: 'KAMPUS', band: '5GHz', channel: 36, width: 80, freqStart: 5170, freqEnd: 5250, rssi: -48 })
    expect(r.nets[2].ssid).toBe('') // jaringan tersembunyi
  })
  it('Windows netsh (Inggris + Indonesia)', () => {
    expect(detectFormat(NETSH)).toBe('netsh')
    const r = parseScan(NETSH)
    expect(r.nets.map((n) => [n.ssid, n.band, n.channel, n.rssi])).toEqual([
      ['KAMPUS', '5GHz', 36, -55],
      ['KAMPUS', '2.4GHz', 11, -60],
      ['Kafe', '2.4GHz', 6, -80],
    ])
  })
  it('nmcli terse & tabel', () => {
    expect(detectFormat(NMCLI_T)).toBe('nmcli')
    expect(parseScan(NMCLI_T).nets[0]).toMatchObject({ bssid: 'aa:bb:cc:00:00:11', band: '5GHz', channel: 36, rssi: -52 })
    const t = parseScan(NMCLI_TABLE)
    expect(t.format).toBe('nmcli')
    expect(t.nets.map((n) => n.ssid)).toEqual(['KAMPUS', 'Toko Sebelah'])
  })
  it('CSV dengan baris rusak dilewati', () => {
    const r = parseScan(CSV)
    expect(r.format).toBe('csv')
    expect(r.nets).toHaveLength(2)
    expect(r.skipped).toBe(1)
  })
  it('format tidak dikenal', () => {
    expect(parseScan('halo dunia').error).toBeTruthy()
    expect(percentToDbm(100)).toBe(-50)
    expect(percentToDbm(0)).toBe(-100)
  })
})

const nets = parseScan(WA).nets

describe('analisis channel', () => {
  it('beban & status channel 2.4 GHz', () => {
    const ch6 = channelLoad('2.4GHz', 6, 20, nets)
    expect(ch6.count).toBe(1)
    expect(ch6.level).toBe('padat') // -70 dBm penuh
    const ch11 = channelLoad('2.4GHz', 11, 20, nets)
    expect(ch11.count).toBe(0)
    expect(ch11.level).toBe('aman')
    // channel 3 tumpang tindih sebagian dengan ch1 dan ch6
    expect(channelLoad('2.4GHz', 3, 20, nets).count).toBe(2)
    expect(levelOf(-75)).toBe('sedang')
  })
  it('grid UNII-3 (ch 149+) tidak bergeser', () => {
    expect(frequencyRange('5GHz', 149, 20)).toEqual([5735, 5755])
    expect(frequencyRange('5GHz', 157, 80)).toEqual([5735, 5815])
    expect(frequencyRange('5GHz', 36, 80)).toEqual([5170, 5250])
  })
  it('kandidat menurut regulasi Indonesia', () => {
    expect(candidateChannels('5GHz', 20, 'ID')).toEqual([36, 40, 44, 48, 52, 56, 60, 64, 149, 153, 157, 161])
    expect(candidateChannels('5GHz', 80, 'ID')).toEqual([36, 52, 149])
    expect(candidateChannels('5GHz', 160, 'ID')).toEqual([36])
    expect(candidateChannels('5GHz', 20, 'GLOBAL')).toContain(100)
    expect(candidateChannels('2.4GHz', 20, 'ID')).toEqual([1, 6, 11])
    expect(rateChannels('2.4GHz', 20, nets, 'ID')).toHaveLength(13)
  })
  it('mengenali AP sendiri lewat MAC & SSID', () => {
    const aps: OwnAp[] = [{ id: 'ap1', name: 'AP-1', mac: 'AA:BB:CC:00:00:10', radios: [] }]
    const own = matchOwn(nets, aps, [])
    expect(own.get('aa:bb:cc:00:00:11')).toEqual({ deviceId: 'ap1' })
    expect(own.has('11:22:33:44:55:66')).toBe(false)
    expect(matchOwn(nets, [], ['Tetangga']).has('11:22:33:44:55:66')).toBe(true)
  })
  it('rekomendasi menghindari channel padat dan tidak menumpuk AP sendiri', () => {
    const aps: OwnAp[] = [
      { id: 'ap1', name: 'AP-1', mac: 'aa:bb:cc:00:00:10', radios: [{ id: 'r1', band: '2.4GHz', channel: 6, width: 20 }] },
      { id: 'ap2', name: 'AP-2', mac: 'aa:bb:cc:00:01:10', radios: [{ id: 'r2', band: '2.4GHz', channel: 6, width: 20 }] },
    ]
    const scan = [
      ...nets,
      { ssid: 'KAMPUS', bssid: 'aa:bb:cc:00:00:12', band: '2.4GHz' as const, channel: 6, width: 20, freqStart: null, freqEnd: null, rssi: -45, security: null, standard: null },
      { ssid: 'KAMPUS', bssid: 'aa:bb:cc:00:01:12', band: '2.4GHz' as const, channel: 6, width: 20, freqStart: null, freqEnd: null, rssi: -60, security: null, standard: null },
    ]
    const rec = recommendForAps(scan, aps, matchOwn(scan, aps, []), 'ID')
    expect(rec).toHaveLength(2)
    expect(rec.every((r) => r.change)).toBe(true)
    expect(rec.map((r) => r.best.channel).sort()).toEqual([1, 11]) // keduanya pindah & tidak sama
  })
  it('gabungan scan mengambil sinyal terkuat', () => {
    const a = [{ ...nets[0], rssi: -70 }]
    const b = [{ ...nets[0], rssi: -50 }]
    expect(mergeScans([a, b])[0].rssi).toBe(-50)
  })
})
