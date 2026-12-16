import { describe, expect, it } from 'vitest'
import { channelBlock, deviceIssues, radioIssues } from './dataQuality'

const r = (band: '2.4GHz' | '5GHz' | '6GHz', channel: number, channel_width = 20, tx_power_dbm: number | null = null) =>
  ({ band, channel, channel_width, tx_power_dbm })

describe('dataQuality', () => {
  it('channel 5 GHz di luar regulasi Indonesia', () => {
    expect(radioIssues(r('5GHz', 169)).map((i) => i.kind)).toEqual(['regulasi'])
    expect(radioIssues(r('5GHz', 165, 40)).map((i) => i.kind)).toEqual(['regulasi'])
    expect(radioIssues(r('5GHz', 100, 80)).map((i) => i.kind)).toEqual(['regulasi'])
    expect(radioIssues(r('5GHz', 36, 80))).toEqual([])
    expect(radioIssues(r('5GHz', 157, 80))).toEqual([])
    expect(radioIssues(r('2.4GHz', 13))).toEqual([])
    expect(radioIssues(r('2.4GHz', 14)).map((i) => i.kind)).toEqual(['regulasi'])
  })

  it('blok kanal lebar', () => {
    expect(channelBlock('5GHz', 157, 80)).toEqual([149, 153, 157, 161])
    expect(channelBlock('5GHz', 44, 40)).toEqual([44, 48])
    expect(channelBlock('5GHz', 60, 160)).toEqual([36, 40, 44, 48, 52, 56, 60, 64])
    expect(channelBlock('6GHz', 37, 80)).toEqual([33, 37, 41, 45])
    // 161 @160 MHz akan memakai 165–177 → ditolak
    expect(radioIssues(r('5GHz', 161, 160)).map((i) => i.kind)).toEqual(['lebar'])
  })

  it('daya pancar tidak lazim', () => {
    expect(radioIssues(r('5GHz', 36, 20, 30)).map((i) => i.kind)).toEqual(['daya'])
    expect(radioIssues(r('5GHz', 36, 20, 20))).toEqual([])
  })

  it('daftar perangkat bermasalah, error lebih dulu', () => {
    const list = deviceIssues([
      { id: 'a', name: 'AP-A', type: 'access_point', ip_address: null, ap_model_id: 'm', network_model_id: null, ap_radios: [{ id: 'x', ...r('5GHz', 36) }] },
      { id: 'b', name: 'AP-B', type: 'access_point', ip_address: '10.0.0.2', ap_model_id: 'm', network_model_id: null, ap_radios: [{ id: 'y', ...r('5GHz', 169, 20, 30) }] },
      { id: 'c', name: 'SW', type: 'switch', ip_address: '10.0.0.3', ap_model_id: null, network_model_id: 'n', ap_radios: [] },
      { id: 'd', name: 'PP', type: 'patch_panel', ip_address: null, ap_model_id: null, network_model_id: null, ap_radios: [] },
    ])
    expect(list.map((x) => x.id)).toEqual(['b', 'a'])
    expect(list[0].issues.map((i) => i.kind)).toEqual(['regulasi', 'daya'])
    expect(list[1].issues.map((i) => i.kind)).toEqual(['ip'])
  })
})
