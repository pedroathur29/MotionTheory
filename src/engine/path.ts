import { type Vec3, clamp } from './math'

export type PathFn = (u: number, out: Vec3) => Vec3

/**
 * Catmull-Rom spline through the given points, re-parameterised by arc length
 * so that a linear u produces constant speed along the line.
 */
export function makePath(points: Vec3[]): PathFn {
  const n = points.length
  const raw = (t: number, out: Vec3): Vec3 => {
    const f = clamp(t) * (n - 1)
    const i = Math.min(n - 2, Math.floor(f))
    const s = f - i
    const p0 = points[Math.max(0, i - 1)]
    const p1 = points[i]
    const p2 = points[i + 1]
    const p3 = points[Math.min(n - 1, i + 2)]
    const s2 = s * s
    const s3 = s2 * s
    const cr = (a: number, b: number, c: number, d: number) =>
      0.5 * (2 * b + (-a + c) * s + (2 * a - 5 * b + 4 * c - d) * s2 + (-a + 3 * b - 3 * c + d) * s3)
    out.x = cr(p0.x, p1.x, p2.x, p3.x)
    out.y = cr(p0.y, p1.y, p2.y, p3.y)
    out.z = cr(p0.z, p1.z, p2.z, p3.z)
    return out
  }

  // arc-length lookup table
  const samples = 320
  const lengths = new Float32Array(samples + 1)
  const prev = { x: 0, y: 0, z: 0 }
  const cur = { x: 0, y: 0, z: 0 }
  raw(0, prev)
  for (let i = 1; i <= samples; i++) {
    raw(i / samples, cur)
    lengths[i] = lengths[i - 1] + Math.hypot(cur.x - prev.x, cur.y - prev.y, cur.z - prev.z)
    prev.x = cur.x
    prev.y = cur.y
    prev.z = cur.z
  }
  const total = lengths[samples]

  return (u: number, out: Vec3) => {
    const target = clamp(u) * total
    let lo = 0
    let hi = samples
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (lengths[mid] < target) lo = mid + 1
      else hi = mid
    }
    const i = Math.max(1, lo)
    const segment = lengths[i] - lengths[i - 1] || 1
    const t = (i - 1 + (target - lengths[i - 1]) / segment) / samples
    return raw(t, out)
  }
}
