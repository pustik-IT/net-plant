import { describe, expect, it } from 'vitest'
import { rowsToObjects, validateImport } from './importer'

const floors = [{ id: 'f1', name: 'Lantai 1', buildingName: 'Gedung A' }]
const rooms = [{ id: 'r1', name: 'Lobi', floor_id: 'f1' }]
const empty = { macs: new Set<string>(), ips: new Set<string>(), serials: new Set<string>() }

describe('import perangkat', () => {
  it('memetakan header dan baris', () => {
    const obj = rowsToObjects([['Name', 'Type', 'MAC Address'], ['AP1', 'Access Point', 'aabbccddeeff'], ['', '', '']])
    expect(obj).toEqual([{ name: 'AP1', type: 'Access Point', mac_address: 'aabbccddeeff' }])
  })
  it('baris valid menghasilkan perangkat + radio', () => {
    const [row] = validateImport(
      [{ name: 'AP1', type: 'access_point', mac_address: 'aa-bb-cc-dd-ee-ff', building: 'Gedung A', floor: 'lantai 1', room: 'Lobi', channel_24: '6', channel_5: '36/149' }],
      floors, rooms, empty,
    )
    expect(row.errors).toEqual([])
    expect(row.device?.mac_address).toBe('AA:BB:CC:DD:EE:FF')
    expect(row.device?.floor_id).toBe('f1')
    expect(row.device?.room_id).toBe('r1')
    expect(row.radios).toHaveLength(3)
  })
  it('mendeteksi error dan duplikat', () => {
    const rows = validateImport(
      [
        { name: '', type: 'printer', ip_address: '10.0.0.1' },
        { name: 'B', ip_address: '10.0.0.1', channel_24: '14', floor: 'Lantai 9' },
        { name: 'C', serial_number: 'X', type: 'switch', channel_5: '36' },
      ],
      floors, rooms, { ...empty, serials: new Set(['X']) },
    )
    expect(rows[0].errors).toEqual(expect.arrayContaining(['Nama wajib diisi', 'Tipe "printer" tidak dikenal']))
    expect(rows[1].errors.join()).toMatch(/IP 10.0.0.1 duplikat/)
    expect(rows[1].errors.join()).toMatch(/Channel 2.4GHz "14"/)
    expect(rows[1].errors.join()).toMatch(/Lantai "Lantai 9"/)
    expect(rows[2].errors.join()).toMatch(/Serial X duplikat/)
    expect(rows[2].errors.join()).toMatch(/Channel hanya untuk/)
    expect(rows.every((r) => r.device === null)).toBe(true)
  })
})
