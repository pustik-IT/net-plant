import { describe, expect, it } from 'vitest'
import { crosses, wallLoss, wallSegments } from './walls'

const segs = wallSegments([
  { points: [{ x: 10, y: 0 }, { x: 10, y: 100 }], material: 'concrete' },
  { points: [{ x: 20, y: 0 }, { x: 20, y: 50 }, { x: 30, y: 50 }], material: 'drywall' },
])

describe('wallLoss', () => {
  it('menjumlahkan dinding yang ditembus', () => {
    expect(wallLoss(0, 10, 25, 10, segs, '2.4GHz')).toBe(12 + 3) // beton + gipsum
    expect(wallLoss(0, 10, 25, 10, segs, '5GHz')).toBe(18 + 4)
    expect(wallLoss(0, 10, 5, 10, segs, '2.4GHz')).toBe(0) // belum sampai dinding
    expect(wallLoss(15, 80, 25, 80, segs, '2.4GHz')).toBe(0) // lewat celah di bawah dinding gipsum
  })
  it('polyline berbelok & kasus sejajar', () => {
    expect(wallLoss(25, 40, 25, 60, segs, '2.4GHz')).toBe(3) // tembus bagian horizontal
    expect(crosses(10, 0, 10, 100, segs[0])).toBe(false) // berimpit/sejajar tidak dihitung
  })
})
