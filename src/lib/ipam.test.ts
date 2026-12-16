import { describe, expect, it } from 'vitest'
import { inSubnet, intToIp, ipToInt, nextFreeIp, parseCidr, parseVlanList, subnetOf, usableCount } from './ipam'

describe('ipam', () => {
  it('konversi IP', () => {
    expect(ipToInt('10.10.1.5')).toBe(168427781)
    expect(intToIp(168427781)).toBe('10.10.1.5')
    expect(ipToInt('255.255.255.255')).toBe(4294967295)
    expect(ipToInt('10.0.0.256')).toBeNull()
    expect(ipToInt('fe80::1')).toBeNull()
  })
  it('parse CIDR & kapasitas', () => {
    const s = parseCidr('10.10.1.77/24')!
    expect(s.cidr).toBe('10.10.1.0/24')
    expect(usableCount(s)).toBe(254)
    expect(intToIp(s.first)).toBe('10.10.1.1')
    expect(intToIp(s.last)).toBe('10.10.1.254')
    expect(usableCount(parseCidr('10.0.0.0/31')!)).toBe(2)
    expect(parseCidr('10.0.0.0/33')).toBeNull()
    expect(inSubnet('10.10.1.200', s)).toBe(true)
    expect(inSubnet('10.10.2.1', s)).toBe(false)
  })
  it('IP bebas berikutnya melewati gateway, terpakai & DHCP', () => {
    const s = parseCidr('192.168.10.0/28')! // .1 – .14
    expect(nextFreeIp(s, ['192.168.10.2', '192.168.10.3'], { gateway: '192.168.10.1' })).toBe('192.168.10.4')
    expect(nextFreeIp(s, [], { gateway: '192.168.10.1', dhcpStart: '192.168.10.2', dhcpEnd: '192.168.10.10' })).toBe('192.168.10.11')
    expect(nextFreeIp(parseCidr('10.0.0.0/30')!, ['10.0.0.1', '10.0.0.2'])).toBeNull()
  })
  it('daftar VLAN tagged', () => {
    expect(parseVlanList('10, 20,30-32')).toEqual([10, 20, 30, 31, 32])
    expect(parseVlanList('all')).toBe('all')
    expect(parseVlanList('')).toEqual([])
    expect(parseVlanList('10-5')).toBeNull()
    expect(parseVlanList('abc')).toBeNull()
  })
  it('subnet paling spesifik', () => {
    const vlans = [{ id: 'a', subnet: '10.0.0.0/8' }, { id: 'b', subnet: '10.10.1.0/24' }, { id: 'c', subnet: null }]
    expect(subnetOf('10.10.1.5', vlans)?.id).toBe('b')
    expect(subnetOf('10.99.0.1', vlans)?.id).toBe('a')
    expect(subnetOf('192.168.0.1', vlans)).toBeNull()
  })
})
