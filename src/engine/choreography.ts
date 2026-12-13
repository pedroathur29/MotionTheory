import { type Vec3, clamp, easeInOut, lerp, range, vec3 } from './math'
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
  /** screen reach relative to the framed area (>= 1) */
  bleed?: number
  /** how much wider than the frame the wave may run */
  stretch?: number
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
  const fallR = (portrait ? 0.46 : 0.56) * v.s0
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
  const span = v.portrait ? 0.8 : 0.84
  const reachX = span * v.W * (v.stretch ?? 1)
  const x = lerp(-reachX, reachX, u)
  const ph = u * Math.PI * 2 * waveNumber(J) - time * 0.6
  const wave = Math.sin(ph)
  const amp = (v.portrait ? 0.13 : 0.2) * v.H
  let y = a.rowY + wave * amp
  let z = Math.cos(ph) * 0.25
  const reach = 0.16 * v.W + 0.35
  const influence = presence * Math.exp(-(((x - pointer.x) / reach) ** 2))
  y += (pointer.y - y) * influence * 0.4
  out.x = x
  out.y = y
  out.z = z
  return wave
}

// a fall, then three bounces, each lower — heights relative to the drop
const BOUNCES = [1, 0.34, 0.12, 0.04]
const SEGMENTS = BOUNCES.map((h, n) => (n === 0 ? Math.sqrt(h) : 2 * Math.sqrt(h)))
const TOTAL = SEGMENTS.reduce((s, d) => s + d, 0)

/** How long the body stays on the floor at each landing, in the units of the fall. */
const CONTACT = 0.22
const LANDED = TOTAL + CONTACT * SEGMENTS.length

/** Height above the floor (0..1 of the drop) and impact strength for bounce clock g ∈ [0, 1]. */
export function bounce(g: number) {
  const t = clamp(g / 0.9) * LANDED
  let start = 0
  for (let n = 0; n < SEGMENTS.length; n++) {
    const d = SEGMENTS[n]
    const end = start + d
    if (t <= end) {
      const u = (t - start) / d
      return { height: n === 0 ? BOUNCES[0] * (1 - u * u) : BOUNCES[n] * (1 - (2 * u - 1) ** 2), impact: 0 }
    }
    // on the floor: the squash swells and lets go while the body is touching it
    if (t <= end + CONTACT) {
      return { height: 0, impact: Math.sqrt(BOUNCES[n]) * Math.sin((Math.PI * (t - end)) / CONTACT) }
    }
    start = end + CONTACT
  }
  return { height: 0, impact: 0 }
}

/**
 * The fall runs on its own clock (seconds), not on the scroll: it drops, bounces
 * lower each time, rests, then floats back up and starts again, without a cut.
 */
export function fallCycle(clock: number) {
  const t = clock % 6.4
  if (t < 3.6) return bounce((0.9 * t) / 3.6)
  return { height: easeInOut(range(t, 4.3, 6.2)), impact: 0 }
}

/** The flood, drawn by scrolling: the body swells into ink, then drains to the final point. */
export function floodState(J: number) {
  const grow = easeInOut(range(J, 6.72, 6.9))
  return { grow, total: grow * (1 - easeInOut(range(J, 7.0, 7.2))) }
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
  clock = 0,
): Pose {
  const a = anchors(v)
  const toInertia = easeInOut(range(J, 0.45, 1.15))
  const toGravity = easeInOut(range(J, 1.85, 2.05))
  const shrink = easeInOut(range(J, 2.86, 3.06))
  const travel = easeInOut(range(J, 3.0, 3.9))
  const shutter = range(J, 4.04, 4.76)
  const split = easeInOut(range(J, 4.9, 5.28))
  const merge = easeInOut(range(J, 5.78, 6.18))
  const inkUp = easeInOut(range(J, 6.62, 6.76))
  const fs = floodState(J)
  const flood = fs.total
  const rest = easeInOut(range(J, 6.98, 7.26))
  const follow = toInertia * (1 - toGravity)
  const pen = shrink * (1 - easeInOut(range(J, 5.85, 6.2)))
  const center = (v.echoes - 1) / 2
  const fall = fallCycle(clock)
  // settle on the floor before the line takes over
  const settle = 1 - easeInOut(range(J, 2.82, 2.96))

  const p = out.pos
  if (J < 2.04) {
    p.x = lerp(a.hero.x, a.inertia.x, toInertia)
    p.y = lerp(a.hero.y, a.inertia.y, toInertia)
    p.z = 0
    // inertia: the form is drawn toward the pointer, but only partway
    const pull = 0.45 * follow * presence
    // ...but never down into the words
    const py = Math.max(pointer.y, -0.3 * v.H)
    p.x += (pointer.x - p.x) * pull + pointer.x * 0.05 * (1 - toInertia) * presence
    p.y += (py - p.y) * pull + py * 0.04 * (1 - toInertia) * presence
    // gathering itself before the drop: a small lift
    p.y += toGravity * (0.52 * v.H - a.inertia.y)
  } else if (J < 3.0) {
    const top = 0.52 * v.H
    p.x = lerp(a.inertia.x, a.landing.x, easeInOut(range(J, 2.04, 2.4)))
    p.y = a.landing.y + (top - a.landing.y) * fall.height * settle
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

  let s = lerp((v.portrait ? 0.3 : 0.62) * v.s0, 0.88 * v.s0, toInertia)
  s = lerp(s, a.fallR, toGravity)
  s = lerp(s, 0.4 * v.s0, shrink)
  s = lerp(s, echoScale(v) * 1.3, split)
  s = lerp(s, 1.12 * v.s0, merge)
  // swell past every corner of the screen, without ever swallowing the lens:
  // a sphere looks larger than it is, so a little less than the reach is enough
  const reach = Math.hypot((v.bleed ?? 1) * v.W + Math.abs(p.x), (v.bleed ?? 1) * v.H + Math.abs(p.y))
  const cover = Math.min(8.6, (1.14 * reach * 10) / Math.hypot(10, reach))
  s = lerp(s, cover, fs.grow)
  if (dot) s = lerp(s, dot.r, rest)
  out.scale = s

  out.ink = Math.max(pen, inkUp)

  let amp = lerp(0.11, 0.06, toInertia)
  amp = lerp(amp, 0.02, toGravity)
  amp = lerp(amp, 0.012, shrink)
  amp = lerp(amp, 0.15, merge)
  out.amp = amp * (1 - rest) * (1 - flood * 0.85)
  out.freq = lerp(0.85, 1.05, merge)
  out.speed = lerp(0.16, 0.11, merge)
  out.twist = merge * lerp(0.1, 1.5, range(J, 6.1, 6.6)) * (1 - rest) * (1 - flood)

  // physics of each chapter: heavy and late in inertia, crisp in gravity, exact on the line
  const gravityBand = range(J, 1.95, 2.05) * (1 - range(J, 2.9, 3.0))
  const travelBand = range(J, 2.95, 3.02) * (1 - range(J, 4.88, 4.98))
  out.k = lerp(lerp(lerp(70, 11, follow), 520, gravityBand), 260, travelBand)
  out.zeta = lerp(lerp(1, 0.42, follow), 0.9, gravityBand)

  out.follow = follow
  out.squash = J > 2 ? fall.impact * settle * (1 - shrink) : 0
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
