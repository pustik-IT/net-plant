import { describe, expect, it } from 'vitest'
import { rowsToObjects, validateImport } from './importer'
import { isRuijieExport, ruijieModel, ruijieToTemplate, ruijieType } from './ruijie'
import { normalizeMac } from '@/lib/validators'

// Bentuk header persis seperti ekspor Ruijie Cloud berbahasa Indonesia (data contoh fiktif)
const ID_HEADER = ['Nomor Seri', 'Alias', 'Status Konfigurasi', 'MAC', 'Status', 'Grup', 'Versi Firmware', 'Model', 'IP Manajemen', 'IP Egress', 'Waktu offline terakhir', 'Deskripsi']
const matrix = [
  ID_HEADER,
  ['SN-GW-1', 'GW_Utama', 'Tersinkronisasi', 'aabb.cc00.0001', 'Online', 'KAMPUS', 'ReyeeOS 2.450', 'EG209GS', '10.0.0.1', '203.0.113.1', '', ''],
  ['SN-AP-1', 'RuangRapat', 'Tersinkronisasi', 'aabb.cc00.0002', 'Offline', 'Rektorat', 'ReyeeOS 2.420', 'AP720-L', '10.0.1.2', '203.0.113.1', '2026-12-16 21:00:00', 'plafon'],
  ['SN-SW-1', 'SW_AULA', 'Tersinkronisasi', 'aabb.cc00.0003', 'Offline', 'Aula', 'ReyeeOS 2.420', 'ES208GC', '10.0.1.3', '203.0.113.1', '', ''],
  ['SN-AP-2', '', 'Tersinkronisasi', 'aabb.cc00.0004', 'Offline', 'Rektorat', 'ReyeeOS 2.420', 'RAP2200(E)', '10.0.1.4', '203.0.113.1', '', ''],
]
const catalog = {
  ap: [
    { id: 'ap720', model: 'RG-AP720-L', organization_id: null },
    { id: 'ap720-org', model: 'RG-AP720-L', organization_id: 'o1' },
  ],
  net: [{ id: 'es208', model: 'RG-ES208GC', device_type: 'switch', organization_id: null }],
}
const empty = { macs: new Set<string>(), ips: new Set<string>(), serials: new Set<string>() }

describe('impor ekspor Ruijie Cloud', () => {
  it('mengenali format ekspor Ruijie, bukan template NetPlant', () => {
    expect(isRuijieExport(rowsToObjects(matrix))).toBe(true)
    expect(isRuijieExport(rowsToObjects([['Name', 'Type', 'MAC Address'], ['AP1', 'access_point', 'aabbccddeeff']]))).toBe(false)
    // header bahasa Inggris
    expect(isRuijieExport(rowsToObjects([['SN', 'Alias', 'MAC', 'Model', 'Management IP'], ['X', 'A', 'aabb.ccdd.eeff', 'AP720-L', '10.0.0.9']]))).toBe(true)
  })

  it('menebak tipe & nama model', () => {
    expect(ruijieType('AP720-L')).toBe('access_point')
    expect(ruijieType('RAP2266')).toBe('access_point')
    expect(ruijieType('RAP6202(G)')).toBe('access_point')
    expect(ruijieType('ES208GC')).toBe('switch')
    expect(ruijieType('NBS3100-24GT4SFP-P')).toBe('switch')
    expect(ruijieType('EG209GS')).toBe('router')
    expect(ruijieModel('AP720-L')).toBe('RG-AP720-L')
    expect(ruijieModel('RG-AP720-L')).toBe('RG-AP720-L')
  })

  it('MAC format titik', () => {
    expect(normalizeMac('c4b2.5b37.0165')).toBe('C4:B2:5B:37:01:65')
    expect(normalizeMac('c4b2.5b37.016')).toBeNull()
  })

  it('konversi + validasi: model katalog, grup di catatan, alias kosong pakai serial', () => {
    const { rows, summary } = ruijieToTemplate(rowsToObjects(matrix))
    expect(summary).toEqual({ total: 4, online: 1, groups: [['Rektorat', 2], ['KAMPUS', 1], ['Aula', 1]] })
    const parsed = validateImport(rows, [], [], empty, { catalog })
    expect(parsed.every((r) => r.errors.length === 0)).toBe(true)
    const [gw, ap, sw, ap2] = parsed
    expect(gw.device).toMatchObject({ name: 'GW_Utama', type: 'router', brand: 'Ruijie', model: 'RG-EG209GS', network_model_id: null })
    expect(ap.device).toMatchObject({ type: 'access_point', mac_address: 'AA:BB:CC:00:00:02', ip_address: '10.0.1.2', firmware: 'ReyeeOS 2.420', ap_model_id: 'ap720-org', notes: 'Grup Ruijie Cloud: Rektorat · plafon' })
    expect(ap.catalogMatched).toBe(true)
    expect(sw.device).toMatchObject({ type: 'switch', network_model_id: 'es208' })
    expect(ap2.device?.name).toBe('SN-AP-2')
    expect(ap2.catalogMatched).toBe(false)
  })

  it('perangkat yang sudah ada diperbarui, bukan ditolak duplikat', () => {
    const { rows } = ruijieToTemplate(rowsToObjects(matrix))
    const existing = {
      macs: new Set(['AA:BB:CC:00:00:02']),
      ips: new Set(['10.0.1.2', '10.0.1.3']),
      serials: new Set<string>(),
      byMac: new Map([['AA:BB:CC:00:00:02', 'dev-ap']]),
      bySerial: new Map<string, string>(),
      ipOwner: new Map([['10.0.1.2', 'dev-ap'], ['10.0.1.3', 'dev-lain']]),
    }
    const upd = validateImport(rows, [], [], existing, { catalog, updateExisting: true })
    expect(upd[1].updateId).toBe('dev-ap')
    expect(upd[1].errors).toEqual([])
    // IP milik perangkat lain tetap ditolak
    expect(upd[2].errors).toEqual(['IP 10.0.1.3 duplikat'])
    const noUpd = validateImport(rows, [], [], existing, { catalog, updateExisting: false })
    expect(noUpd[1].errors).toContain('MAC AA:BB:CC:00:00:02 duplikat')
  })
})

describe('impor ulang', () => {
  it('sel kosong tidak menghapus data yang sudah ada', async () => {
    const { updatePatch } = await import('./importer')
    expect(updatePatch({ name: 'X', type: 'access_point', brand: 'Ruijie', model: 'RG-AP720-L', ip_address: null, serial_number: '', firmware: 'v2', mac_address: 'AA:BB:CC:00:00:01', ap_model_id: null })).toEqual({
      brand: 'Ruijie', model: 'RG-AP720-L', firmware: 'v2', mac_address: 'AA:BB:CC:00:00:01',
    })
  })
})
