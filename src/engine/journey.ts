import { REST_J } from '../content'
import { clamp, damp, easeInOut, range } from './math'
import { viewport } from './viewport'

/**
 * The single source of motion. Native scroll is mapped to a continuous
 * journey coordinate J (0 → chapters.length), then damped so every
 * consumer — WebGL, typography, navigation — moves on the same curve.
 */
export class Journey {
  J = 0
  rawJ = 0
  /** dJ/dt, smoothed. */
  velocity = 0
  time = 0
  dt = 1 / 60

  /** Pointer in normalised device coordinates (-1..1), damped. */
  pointer = { x: 0, y: 0 }
  private pointerTarget = { x: 0, y: 0 }
  /** 0..1 — how present the pointer is (fades out on touch release / leave). */
  presence = 0
  private presenceTarget = 0

  pressed = false
  /** Whether the pointer is close enough to the drawn line to move it. */
  nearLine = true
  get demonstrating() {
    return this.demo !== null
  }
  /** Damped press amount, 0..1. */
  press = 0
  /** How long the press has been held: fills in 1.3s, drains in 0.5s. */
  charge = 0

  /** A pull on the form, in body radii from where it was taken. */
  grab = { on: false, x: 0, y: 0 }
  /** Where the body is on screen, for the grab handle (CSS px). */
  body = { x: 0, y: 0, r: 0 }

  /** A gesture being performed for the visitor. */
  /** Seconds since the fall began. */
  fall = 0

  private demo: { kind: 'sweep' | 'pull'; t: number; chapter: number; x: number; y: number } | null = null
  private client = { x: 0, y: 0 }

  private bounds: number[] = []
  private disposers: (() => void)[] = []

  constructor(
    readonly chapters: number,
    public reduced: boolean,
    readonly coarse: boolean,
  ) {
    const on = <K extends keyof WindowEventMap>(type: K, fn: (e: WindowEventMap[K]) => void, opts?: AddEventListenerOptions) => {
      window.addEventListener(type, fn, opts)
      this.disposers.push(() => window.removeEventListener(type, fn, opts))
    }

    on('pointermove', (e) => {
      this.client = { x: e.clientX, y: e.clientY }
      if (e.pointerType === 'touch' && !this.pressed) return
      if (this.demo?.kind === 'sweep') {
        // a small tremor of the hand does not take the gesture back
        if (Math.hypot(e.clientX - this.demo.x, e.clientY - this.demo.y) < 48) return
        this.stopDemo()
      }
      this.setPointer(e.clientX, e.clientY)
    }, { passive: true })
    on('pointerdown', (e) => {
      this.client = { x: e.clientX, y: e.clientY }
      this.stopDemo()
      this.setPointer(e.clientX, e.clientY)
      if (e.button === 0) this.pressed = true
    }, { passive: true })
    const release = () => {
      this.pressed = false
      if (this.coarse) this.presenceTarget = 0
    }
    on('pointerup', release)
    on('pointercancel', release)
    on('blur', release)
    document.documentElement.addEventListener('pointerleave', () => (this.presenceTarget = 0))
    on('resize', () => this.measure())

    this.measure()
    this.rawJ = this.read()
    this.J = this.reduced ? this.quantise(this.rawJ) : this.rawJ
  }

  private setPointer(cx: number, cy: number) {
    this.pointerTarget.x = (cx / viewport.w) * 2 - 1
    this.pointerTarget.y = -((cy / viewport.h) * 2 - 1)
    this.presenceTarget = 1
  }

  /** Explicit press control (keyboard / hold button). */
  setPressed(v: boolean) {
    this.pressed = v
  }

  pull(x: number, y: number) {
    const k = Math.min(1, 1.6 / Math.max(1e-6, Math.hypot(x, y)))
    this.grab.on = true
    this.grab.x = x * k
    this.grab.y = y * k
  }

  release() {
    this.grab.on = false
  }

  play(kind: 'sweep' | 'pull') {
    this.stopDemo()
    this.demo = { kind, t: 0, chapter: Math.floor(this.J + 0.02), ...this.client }
  }

  private stopDemo() {
    if (!this.demo) return
    if (this.demo.kind === 'pull') this.release()
    else this.presenceTarget = 0
    this.demo = null
  }

  /** Arrow keys stand in for moving the pointer sideways. */
  nudge(dir: -1 | 1) {
    this.stopDemo()
    const from = this.presenceTarget ? this.pointerTarget.x : 0
    this.pointerTarget.x = clamp(from + dir * 0.25, -0.85, 0.85)
    this.pointerTarget.y = 0
    this.presenceTarget = 1
  }

  private runDemo(dt: number) {
    const d = this.demo
    if (!d) return
    d.t += dt
    const length = d.kind === 'pull' ? 7 : 6
    if (d.t >= length || Math.floor(this.J + 0.02) !== d.chapter) return this.stopDemo()
    if (d.kind === 'pull') {
      // two unhurried pulls, each let go to settle
      const rise = (from: number) => easeInOut(range(d.t, from, from + 1.6))
      if (d.t < 2) this.pull(rise(0) * 1.2, rise(0) * 0.7)
      else if (d.t < 3.6) this.release()
      else if (d.t < 5.6) this.pull(rise(3.6) * -1.4, rise(3.6) * -0.2)
      else this.release()
      return
    }
    let p = d.t / length
    // with reduced motion: three still positions instead of a sweep
    if (this.reduced) p = (Math.floor(p * 3) + 0.5) / 3
    this.pointerTarget.x = -0.7 * Math.cos(p * Math.PI * 2)
    this.pointerTarget.y = 0.4 * Math.sin(p * Math.PI * 4)
    this.presenceTarget = 1
  }

  measure() {
    const markers = Array.from(document.querySelectorAll<HTMLElement>('[data-marker]'))
    const top = (el: HTMLElement) => el.getBoundingClientRect().top + window.scrollY
    this.bounds = markers.map(top)
    const end = document.documentElement.scrollHeight - window.innerHeight
    this.bounds.push(Math.max(end, this.bounds[this.bounds.length - 1] + 1))
  }

  private read(): number {
    const s = window.scrollY
    const b = this.bounds
    for (let i = b.length - 2; i >= 0; i--) {
      if (s >= b[i]) return clamp(i + (s - b[i]) / (b[i + 1] - b[i]), 0, this.chapters)
    }
    return 0
  }

  /** In reduced motion every chapter is one still state. */
  private quantise(j: number) {
    return REST_J[Math.min(this.chapters - 1, Math.floor(j + 0.15))]
  }

  /** Scroll position at which chapter i is at its resting state. */
  scrollFor(i: number) {
    const b = this.bounds
    const j = Math.min(REST_J[i], this.chapters)
    const k = Math.min(b.length - 2, Math.floor(j))
    return b[k] + (j - k) * (b[k + 1] - b[k])
  }

  /**
   * Jumps are instant in the document; the damped journey provides the
   * transition. Long jumps start just short of the target, so the chapters
   * in between (and the flood) do not flash past.
   */
  goto(i: number) {
    this.stopDemo()
    this.presenceTarget = 0
    window.scrollTo({ top: this.scrollFor(i), behavior: 'instant' })
    const target = Math.min(REST_J[i], this.chapters)
    if (Math.abs(target - this.J) > 0.8) this.J = Math.max(0, target - 0.4)
  }

  tick(dt: number) {
    this.dt = dt
    this.runDemo(dt)
    if (!this.reduced) this.time += dt
    this.rawJ = this.read()
    const prev = this.J
    if (this.reduced) {
      this.J = this.quantise(this.rawJ)
      this.velocity = 0
    } else {
      this.J = damp(this.J, this.rawJ, 5.5, dt)
      if (Math.abs(this.J - this.rawJ) < 1e-4) this.J = this.rawJ
      this.velocity = damp(this.velocity, (this.J - prev) / dt, 8, dt)
    }

    const pl = this.reduced ? 30 : this.coarse ? 6 : 9
    this.pointer.x = damp(this.pointer.x, this.pointerTarget.x, pl, dt)
    this.pointer.y = damp(this.pointer.y, this.pointerTarget.y, pl, dt)
    this.presence = damp(this.presence, this.presenceTarget, 3, dt)
    this.charge = clamp(this.charge + (this.pressed ? dt / 1.3 : -dt / 0.5), 0, 1)
    // gravity's clock: starts at the top each time the chapter is entered
    this.fall = !this.reduced && this.J > 2.12 && this.J < 2.96 ? this.fall + dt : 0
    this.press = damp(this.press, this.pressed ? 1 : 0, this.pressed ? 4 : 2.2, dt)
  }

  dispose() {
    this.disposers.forEach((d) => d())
  }
}
