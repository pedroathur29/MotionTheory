import { type Vec3, clamp, easeInOut, easeOut, lerp, range, vec3 } from './math'
import type { PathFn } from './path'

/**
 * Journey map (J = chapter index + progress inside it):
 * 0 Origin · 1 Inertia · 2 Gravity · 3 Trajectory · 4 Frames · 5 Rhythm · 6 Deformation · 7 Rest
 */

/** World-space description of the visible frame at z = 0. */
export interface View {
  /** half width / half height of the frame at z = 0, in world units */
  W: number
  H: number
  portrait: boolean
  /** base radius of the form */
  s0: number
  /** number of echoes (odd): frames + rhythm */
  echoes: number
}

export interface Pose {
  pos: Vec3
  scale: number
  ink: number
  amp: number
  freq: number
  speed: number
  twist: number
  /** spring stiffness + damping ratio for the form's position */
  k: number
  zeta: number
  deform: number
  shadow: number
  follow: number
  /** 0..1 — impact squash (gravity) */
  squash: number
  /** 0..1 — how much of the floor line is drawn */
  floor: number
  split: number
  merge: number
  rest: number
  trailHead: number
  trailTail: number
  waveK: number
  /** 0..1 — the shutter sweeping along the line in the frames chapter */
  shutter: number
  /** 0..1 — follow the pose exactly instead of through the spring */
  exact: number
  /** 0..1 — the body swells until it floods the frame with ink */
  flood: number
}

export const createPose = (): Pose => ({
  pos: vec3(),
  scale: 1,
  ink: 0,
  amp: 0,
  freq: 1,
  speed: 0,
  twist: 0,
  k: 70,
  zeta: 1,
  deform: 0,
  shadow: 0,
  follow: 0,
  squash: 0,
  floor: 0,
  split: 0,
  merge: 0,
  rest: 0,
  trailHead: 0,
  trailTail: 0,
  waveK: 1,
  shutter: 0,
  exact: 0,
  flood: 0,
})

export function anchors(v: View) {
  const { W, H, portrait } = v
  const floor = portrait ? -0.6 * H : -0.78 * H
  const fallR = (portrait ? 0.52 : 0.7) * v.s0
  return {
    floor,
    fallR,
    hero: vec3(0, portrait ? 0.02 * H : -0.03 * H, 0),
    inertia: portrait ? vec3(0.1 * W, -0.12 * H, 0) : vec3(0.4 * W, -0.02 * H, 0),
    landing: portrait ? vec3(-0.3 * W, floor + fallR, 0) : vec3(-0.12 * W, floor + fallR, 0),
    deform: portrait ? vec3(0, -0.14 * H, 0) : vec3(-0.14 * W, -0.06 * H, 0),
    rowY: portrait ? -0.08 * H : -0.1 * H,
  }
}

/** The line drawn in chapter III, in world space: from where the body landed to where rhythm begins. */
export function trajectoryPoints(v: View): Vec3[] {
  const a = anchors(v)
  const { W, H } = v
  if (v.portrait) {
    return [
      a.landing,
      vec3(0.55 * W, -0.42 * H, -0.6),
      vec3(0.62 * W, 0.12 * H, -1.4),
      vec3(0.3 * W, 0.46 * H, -2.6),
      vec3(-0.5 * W, 0.34 * H, -1.2),
      vec3(-0.62 * W, -0.1 * H, 0.6),
      vec3(-0.1 * W, -0.4 * H, 0.8),
      vec3(0.4 * W, -0.24 * H, -0.4),
      vec3(0, a.rowY, 0),
    ]
  }
  return [
    a.landing,
    vec3(0.42 * W, -0.62 * H, -0.6),
    vec3(0.8 * W, 0.12 * H, -1.6),
    vec3(0.34 * W, 0.66 * H, -3),
    vec3(-0.4 * W, 0.5 * H, -1.4),
    vec3(-0.62 * W, -0.06 * H, 0.6),
    vec3(-0.22 * W, -0.5 * H, 0.9),
    vec3(0.3 * W, -0.34 * H, -0.4),
    vec3(0, a.rowY, 0),
  ]
}

export const echoScale = (v: View) => Math.min(0.075 * v.H, ((v.portrait ? 1.8 : 1.68) * v.W) / (v.echoes - 1) * 0.36)

export const waveNumber = (J: number) => lerp(1, 2.2, easeInOut(range(J, 5.15, 5.75)))

/** Where frame f (of F) sits along the drawn line. */
export const frameU = (f: number, F: number) => (f / (F - 1)) * 0.94

/** The frame index of echo i (the centre echo is the body itself). */
export const frameOf = (i: number, n: number) => (i < (n - 1) / 2 ? i : i - 1)

/** Position of echo i in the rhythm formation. Returns the wave height (-1..1). */
export function formation(
  i: number,
  J: number,
  time: number,
  v: View,
  pointer: Vec3,
  presence: number,
  out: Vec3,
): number {
  const a = anchors(v)
  const u = i / (v.echoes - 1)
  const span = v.portrait ? 0.9 : 0.84
  const x = lerp(-span * v.W, span * v.W, u)
  const ph = u * Math.PI * 2 * waveNumber(J) - time * 1.25
  const wave = Math.sin(ph)
  const amp = (v.portrait ? 0.13 : 0.2) * v.H
  let y = a.rowY + wave * amp
  let z = Math.cos(ph) * 0.7
  const reach = 0.16 * v.W + 0.35
  const influence = presence * Math.exp(-(((x - pointer.x) / reach) ** 2))
  y += (pointer.y - y) * influence * 0.6
  z += influence * 0.9
  out.x = x
  out.y = y
  out.z = z
  return wave
}

// a fall, then three bounces, each lower — heights relative to the drop
const BOUNCES = [1, 0.34, 0.12, 0.04]
const SEGMENTS = BOUNCES.map((h, n) => (n === 0 ? Math.sqrt(h) : 2 * Math.sqrt(h)))
const TOTAL = SEGMENTS.reduce((s, d) => s + d, 0)

/** Height above the floor (0..1 of the drop) and impact strength for bounce clock g ∈ [0, 1]. */
export function bounce(g: number) {
  const t = clamp(g / 0.9) * TOTAL
  let start = 0
  let height = 0
  let found = false
  let impact = 0
  for (let n = 0; n < SEGMENTS.length; n++) {
    const d = SEGMENTS[n]
    const end = start + d
    // contact at the end of each segment, strength from the speed of arrival
    const strength = Math.sqrt(BOUNCES[n])
    impact = Math.max(impact, strength * Math.max(0, 1 - Math.abs(t - end) / 0.16))
    if (!found && t <= end) {
      const u = (t - start) / d
      height = n === 0 ? BOUNCES[0] * (1 - u * u) : BOUNCES[n] * (1 - (2 * u - 1) ** 2)
      found = true
    }
    start = end
  }
  return { height, impact: g <= 0 ? 0 : impact }
}

/** Where in the journey holding the press does something: the whole deformation chapter. */
export const holdWindow = (J: number) => range(J, 6.0, 6.12) * (1 - range(J, 6.94, 7.0))

/**
 * The flood, from scrolling and from holding. On paper, a held press floods the frame;
 * once the frame is already flooded, a held press drains the ink back into the body.
 */
export function floodState(J: number, charge: number) {
  const k = easeInOut(range(charge, 0.25, 1))
  const flooded = range(J, 6.7, 6.76)
  const scrollIn = easeInOut(range(J, 6.72, 6.9))
  const scrollOut = 1 - easeInOut(range(J, 7.0, 7.2))
  const drain = k * flooded * holdWindow(J)
  const held = k * (1 - flooded) * holdWindow(J)
  const grow = Math.max(scrollIn * (1 - drain), held)
  return { grow, total: Math.max(scrollIn * scrollOut * (1 - drain), held) }
}

/** Frames exposed so far in the frames chapter. */
export const framesAt = (J: number, F: number) => Math.round(range(J, 4.04, 4.76) * F)

const tmp = vec3()
const tmp2 = vec3()

/**
 * The whole choreography as a pure function of the journey coordinate J.
 * Each chapter's state blends into the next; nothing is ever cut.
 */
export function pose(
  J: number,
  time: number,
  v: View,
  pointer: Vec3,
  presence: number,
  path: PathFn,
  dot: { pos: Vec3; r: number } | null,
  out: Pose,
  charge = 0,
): Pose {
  const a = anchors(v)
  const toInertia = easeInOut(range(J, 0.45, 1.15))
  const toGravity = easeInOut(range(J, 1.85, 2.05))
  const g = range(J, 2.04, 2.86)
  const shrink = easeInOut(range(J, 2.86, 3.06))
  const travel = easeInOut(range(J, 3.0, 3.9))
  const shutter = range(J, 4.04, 4.76)
  const split = easeInOut(range(J, 4.9, 5.28))
  const merge = easeInOut(range(J, 5.78, 6.18))
  const inkUp = easeInOut(range(J, 6.62, 6.76))
  const fs = floodState(J, charge)
  const gather = easeOut(range(charge, 0, 0.3)) * holdWindow(J)
  const flood = fs.total
  const rest = easeInOut(range(J, 6.98, 7.26))
  const follow = toInertia * (1 - toGravity)
  const pen = shrink * (1 - easeInOut(range(J, 5.85, 6.2)))
  const center = (v.echoes - 1) / 2
  const b = bounce(g)

  const p = out.pos
  if (J < 2.04) {
    p.x = lerp(a.hero.x, a.inertia.x, toInertia)
    p.y = lerp(a.hero.y, a.inertia.y, toInertia)
    p.z = 0
    // inertia: the form is drawn toward the pointer, but only partway
    const pull = 0.45 * follow * presence
    p.x += (pointer.x - p.x) * pull + pointer.x * 0.05 * (1 - toInertia) * presence
    p.y += (pointer.y - p.y) * pull + pointer.y * 0.04 * (1 - toInertia) * presence
    // gathering itself before the drop: a small lift
    p.y += toGravity * 0.06 * v.H
  } else if (J < 3.0) {
    const top = a.inertia.y + 0.06 * v.H
    p.x = lerp(a.inertia.x, a.landing.x, easeOut(g))
    p.y = a.landing.y + (top - a.landing.y) * b.height
    p.z = 0
  } else if (J < 4.9) {
    path(travel, p)
  } else if (J < 5.78) {
    path(1, tmp)
    formation(center, J, time, v, pointer, presence, tmp2)
    p.x = lerp(tmp.x, tmp2.x, split)
    p.y = lerp(tmp.y, tmp2.y, split)
    p.z = lerp(tmp.z, tmp2.z, split)
  } else {
    formation(center, J, time, v, pointer, presence * (1 - merge), tmp2)
    p.x = lerp(tmp2.x, a.deform.x, merge)
    p.y = lerp(tmp2.y, a.deform.y, merge)
    p.z = lerp(tmp2.z, a.deform.z, merge)
  }
  if (dot && rest > 0) {
    p.x = lerp(p.x, dot.pos.x, rest)
    p.y = lerp(p.y, dot.pos.y, rest)
    p.z = lerp(p.z, dot.pos.z, rest)
  }

  let s = lerp(v.portrait ? 0.66 * v.s0 : v.s0, 0.78 * v.s0, toInertia)
  s = lerp(s, a.fallR, toGravity)
  s = lerp(s, 0.4 * v.s0, shrink)
  s = lerp(s, echoScale(v) * 1.3, split)
  s = lerp(s, 1.12 * v.s0, merge)
  // swell past every corner of the frame
  const cover = 1.2 * Math.hypot(v.W + Math.abs(p.x), v.H + Math.abs(p.y))
  // a held press first squeezes the body, then lets the ink out
  s *= 1 - 0.18 * gather
  s = lerp(s, cover, fs.grow)
  if (dot) s = lerp(s, dot.r, rest)
  out.scale = s

  out.ink = Math.max(pen, inkUp, gather)

  let amp = lerp(0.11, 0.06, toInertia)
  amp = lerp(amp, 0.02, toGravity)
  amp = lerp(amp, 0.012, shrink)
  amp = lerp(amp, 0.15, merge)
  out.amp = amp * (1 - rest) * (1 - flood * 0.85)
  out.freq = lerp(0.85, 1.05, merge)
  out.speed = lerp(0.16, 0.28, merge)
  out.twist = (merge * lerp(0.1, 1.5, range(J, 6.1, 6.6)) + gather * 1.1) * (1 - rest) * (1 - flood)

  // physics of each chapter: heavy and late in inertia, crisp in gravity, exact on the line
  const gravityBand = range(J, 1.95, 2.05) * (1 - range(J, 2.9, 3.0))
  const travelBand = range(J, 2.95, 3.02) * (1 - range(J, 4.88, 4.98))
  out.k = lerp(lerp(lerp(70, 11, follow), 520, gravityBand), 260, travelBand)
  out.zeta = lerp(lerp(1, 0.42, follow), 0.9, gravityBand)

  out.follow = follow
  out.squash = J > 2 ? b.impact * (1 - shrink) : 0
  out.floor = easeInOut(range(J, 1.9, 2.18)) * (1 - easeInOut(range(J, 2.86, 3.12)))
  out.deform = merge * (1 - rest)
  out.shadow = clamp(1 - shrink + merge * (1 - rest) - inkUp - fs.grow)
  out.exact = range(J, 2.02, 2.06) * (1 - range(J, 2.86, 2.92))
  out.flood = flood
  out.split = split
  out.merge = merge
  out.rest = rest
  out.trailHead = J < 3 ? 0 : travel
  out.trailTail = shutter * 0.97 + range(J, 4.76, 4.86) * 0.03
  out.waveK = waveNumber(J)
  out.shutter = shutter
  return out
}
