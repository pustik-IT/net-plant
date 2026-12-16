export type Point = { x: number; y: number }

export function distance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y)
}

/** Panjang polyline dalam piksel */
export function polylineLength(points: Point[]): number {
  let total = 0
  for (let i = 1; i < points.length; i++) total += distance(points[i - 1], points[i])
  return total
}

/** Konversi piksel ke meter berdasarkan skala px/m */
export function pxToMeters(px: number, scalePxPerM: number): number {
  if (scalePxPerM <= 0) return 0
  return Math.round((px / scalePxPerM) * 100) / 100
}

export function snap(value: number, grid: number): number {
  return grid > 0 ? Math.round(value / grid) * grid : value
}

export function snapPoint(p: Point, grid: number, enabled: boolean): Point {
  return enabled ? { x: snap(p.x, grid), y: snap(p.y, grid) } : p
}

/** Ray casting: apakah titik berada di dalam poligon */
export function pointInPolygon(p: Point, polygon: Point[]): boolean {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]
    const b = polygon[j]
    const intersect = a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x
    if (intersect) inside = !inside
  }
  return inside
}

export function centroid(polygon: Point[]): Point {
  if (polygon.length === 0) return { x: 0, y: 0 }
  const sum = polygon.reduce((acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y }), { x: 0, y: 0 })
  return { x: sum.x / polygon.length, y: sum.y / polygon.length }
}

/** Ubah Json dari database menjadi array titik yang valid */
export function toPoints(value: unknown): Point[] {
  if (!Array.isArray(value)) return []
  return value
    .filter(
      (p): p is Point =>
        typeof p === 'object' && p !== null && typeof (p as Point).x === 'number' && typeof (p as Point).y === 'number',
    )
    .map((p) => ({ x: p.x, y: p.y }))
}

export function flatten(points: Point[]): number[] {
  return points.flatMap((p) => [p.x, p.y])
}
