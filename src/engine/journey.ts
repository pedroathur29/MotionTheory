import { REST_J } from '../content'
import { clamp, damp } from './math'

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
  /** Damped press amount, 0..1. */
  press = 0
  /** How long the press has been held: fills in 1.3s, drains in 0.5s. */
  charge = 0

  private bounds: number[] = []
  private disposers: (() => void)[] = []

  constructor(
    readonly chapters: number,
    readonly reduced: boolean,
    readonly coarse: boolean,
  ) {
    const on = <K extends keyof WindowEventMap>(type: K, fn: (e: WindowEventMap[K]) => void, opts?: AddEventListenerOptions) => {
      window.addEventListener(type, fn, opts)
      this.disposers.push(() => window.removeEventListener(type, fn, opts))
    }

    on('pointermove', (e) => {
      if (e.pointerType === 'touch' && !this.pressed) return
      this.setPointer(e.clientX, e.clientY)
    }, { passive: true })
    on('pointerdown', (e) => {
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
    this.pointerTarget.x = (cx / document.documentElement.clientWidth) * 2 - 1
    this.pointerTarget.y = -((cy / window.innerHeight) * 2 - 1)
    this.presenceTarget = 1
  }

  /** Explicit press control (keyboard / hold button). */
  setPressed(v: boolean) {
    this.pressed = v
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

  goto(i: number) {
    window.scrollTo({ top: this.scrollFor(i), behavior: this.reduced ? 'auto' : 'smooth' })
  }

  tick(dt: number) {
    this.dt = dt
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
    this.press = damp(this.press, this.pressed ? 1 : 0, this.pressed ? 4 : 2.2, dt)
  }

  dispose() {
    this.disposers.forEach((d) => d())
  }
}
