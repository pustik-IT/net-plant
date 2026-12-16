/**
 * Dinding & redaman material untuk estimasi coverage.
 * Nilai redaman = angka tipikal per satu kali tembus (dB), dari tabel perencanaan WLAN umum.
 * Kondisi nyata bervariasi (ketebalan, tulangan baja, kaca film) — validasi dengan site survey.
 */
import type { Band } from './channel-utils'
import type { Point } from './geometry'

export type Material = 'drywall' | 'glass' | 'wood' | 'brick' | 'concrete' | 'metal'

export const MATERIALS: Record<Material, { label: string; color: string; loss: Record<Band, number> }> = {
  drywall: { label: 'Gipsum / partisi', color: '#a8a29e', loss: { '2.4GHz': 3, '5GHz': 4, '6GHz': 5 } },
  glass: { label: 'Kaca', color: '#38bdf8', loss: { '2.4GHz': 3, '5GHz': 4, '6GHz': 5 } },
  wood: { label: 'Kayu / pintu', color: '#b45309', loss: { '2.4GHz': 4, '5GHz': 6, '6GHz': 7 } },
  brick: { label: 'Bata plester', color: '#c2410c', loss: { '2.4GHz': 8, '5GHz': 12, '6GHz': 14 } },
  concrete: { label: 'Beton', color: '#57534e', loss: { '2.4GHz': 12, '5GHz': 18, '6GHz': 20 } },
  metal: { label: 'Logam / lift', color: '#1e293b', loss: { '2.4GHz': 20, '5GHz': 25, '6GHz': 27 } },
}

export type WallSegment = { ax: number; ay: number; bx: number; by: number; material: Material; minX: number; maxX: number; minY: number; maxY: number }

/** Pecah tiap dinding (polyline) menjadi segmen dengan kotak batas untuk uji cepat. */
export function wallSegments(walls: { points: Point[]; material: Material }[]): WallSegment[] {
  const out: WallSegment[] = []
  for (const w of walls) {
    for (let i = 1; i < w.points.length; i++) {
      const a = w.points[i - 1]
      const b = w.points[i]
      out.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y, material: w.material, minX: Math.min(a.x, b.x), maxX: Math.max(a.x, b.x), minY: Math.min(a.y, b.y), maxY: Math.max(a.y, b.y) })
    }
  }
  return out
}

/** Apakah segmen p→q memotong segmen dinding (tidak termasuk sekadar menyentuh ujung). */
export function crosses(px: number, py: number, qx: number, qy: number, s: WallSegment): boolean {
  if (Math.max(px, qx) < s.minX || Math.min(px, qx) > s.maxX || Math.max(py, qy) < s.minY || Math.min(py, qy) > s.maxY) return false
  const d1x = qx - px, d1y = qy - py
  const d2x = s.bx - s.ax, d2y = s.by - s.ay
  const den = d1x * d2y - d1y * d2x
  if (den === 0) return false // sejajar
  const t = ((s.ax - px) * d2y - (s.ay - py) * d2x) / den
  const u = ((s.ax - px) * d1y - (s.ay - py) * d1x) / den
  return t > 1e-9 && t < 1 - 1e-9 && u >= 0 && u <= 1
}

/** Total redaman dinding (dB) pada garis lurus AP → titik. */
export function wallLoss(px: number, py: number, qx: number, qy: number, segments: WallSegment[], band: Band): number {
  let loss = 0
  for (const s of segments) if (crosses(px, py, qx, qy, s)) loss += MATERIALS[s.material].loss[band]
  return loss
}

export const isMaterial = (m: string): m is Material => m in MATERIALS
