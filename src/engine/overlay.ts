import { clamp, damp, easeIn, easeInOut, easeOut, range } from './math'
import { floodState, framesAt } from './choreography'
import type { Journey } from './journey'

interface ChapterEl {
  el: HTMLElement
  index: number
  items: HTMLElement[]
  controls: HTMLElement[]
  last: boolean
}

/**
 * Drives the typography from the journey coordinate. Text is only ever
 * animated as whole elements (opacity, transform, variable-font axes) so
 * machine translation can replace it freely.
 */
export class Overlay {
  private back: HTMLElement | null
  private front: HTMLElement | null
  private chapters: ChapterEl[]
  private navButtons: HTMLButtonElement[]
  private navFill: HTMLElement | null
  private written = new WeakMap<HTMLElement, Map<string, string>>()
  private wdth = 75
  private seesaw = 0
  private counter: HTMLElement | null
  private hold: HTMLElement | null
  private frames = -1
  private flooded = false
  private active = -1
  readonly dot: HTMLElement | null

  constructor(private journey: Journey) {
    this.back = document.querySelector('.word--back')
    this.front = document.querySelector('.word--front')
    this.dot = document.querySelector('.dot')
    this.navFill = document.querySelector('.nav__fill')
    this.counter = document.querySelector('[data-frames]')
    this.hold = document.querySelector('[data-hold]')
    this.navButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-goto]'))
    this.chapters = Array.from(document.querySelectorAll<HTMLElement>('[data-chapter]')).map((el, index, all) => ({
      el,
      index,
      items: Array.from(el.querySelectorAll<HTMLElement>('[data-in]')),
      controls: Array.from(el.querySelectorAll<HTMLElement>('button, a')),
      last: index === all.length - 1,
    }))
  }

  private set(el: HTMLElement, prop: string, value: string) {
    let map = this.written.get(el)
    if (!map) this.written.set(el, (map = new Map()))
    if (map.get(prop) === value) return
    map.set(prop, value)
    el.style.setProperty(prop, value)
  }

  update() {
    const { J, velocity, dt, reduced } = this.journey

    // ---- hero words part like a curtain; their width breathes with scroll speed
    const part = easeInOut(range(J, 0.06, 0.85))
    const vh = window.innerHeight
    this.wdth = damp(this.wdth, 75 + clamp(Math.abs(velocity) * 16, 0, 25), 6, dt)
    if (this.back && this.front) {
      const fade = (1 - range(J, 0.45, 0.85)).toFixed(3)
      this.set(this.back, '--shift', `${(-part * 0.36 * vh).toFixed(1)}px`)
      this.set(this.front, '--shift', `${(part * 0.36 * vh).toFixed(1)}px`)
      this.set(this.back, 'opacity', fade)
      this.set(this.front, 'opacity', fade)
      // the cursor is a weight on a seesaw: one word widens as the other gives way
      const p = this.journey.presence * (1 - part)
      this.seesaw = damp(this.seesaw, this.journey.pointer.x * p, 4, dt)
      const k = reduced ? 0 : 16
      this.set(this.back, '--wdth', clamp(this.wdth + k * Math.max(0, this.seesaw) + 4, 75, 100).toFixed(1))
      this.set(this.front, '--wdth', clamp(this.wdth + k * Math.max(0, -this.seesaw) + 4, 75, 100).toFixed(1))
    }

    // ---- chapters: each item arrives (t) and leaves (x)
    for (const c of this.chapters) {
      const i = c.index
      let visible = 0
      c.items.forEach((item, n) => {
        const d = Number(item.dataset.in) || n
        let t: number
        let x: number
        if (i === 0) {
          t = 1
          x = easeIn(range(J, 0.05 + d * 0.03, 0.4 + d * 0.03))
        } else {
          // the last sentence waits for the body to become its point
          const start = c.last ? i + 0.14 : i
          t = easeOut(range(J, start + d * 0.07, start + 0.3 + d * 0.07))
          x = c.last ? 0 : easeIn(range(J, i + 0.8 + d * 0.025, i + 0.96))
        }
        if (reduced) {
          t = t > 0.5 ? 1 : 0
          x = x > 0.5 ? 1 : 0
        }
        visible = Math.max(visible, t * (1 - x))
        this.set(item, '--t', t.toFixed(3))
        this.set(item, '--x', x.toFixed(3))
      })
      const on = visible > 0.2
      c.el.toggleAttribute('data-active', on)
      for (const ctl of c.controls) ctl.tabIndex = on ? 0 : -1
    }

    // ---- the frame counter of the plate
    if (this.counter) {
      const total = this.journey.coarse ? 14 : 26
      const n = framesAt(J, total)
      if (n !== this.frames) {
        this.frames = n
        this.counter.textContent = `${String(n).padStart(2, '0')} / ${total}`
      }
    }

    // ---- the flood: paper and ink trade places
    const f = reduced ? 0 : floodState(J, this.journey.charge).total
    this.set(document.documentElement, '--flood', f.toFixed(3))
    const flooded = f > 0.6
    if (this.hold) this.set(this.hold, '--charge', this.journey.charge.toFixed(3))
    document.documentElement.classList.toggle('is-holding', this.journey.pressed)
    if (flooded !== this.flooded) {
      this.flooded = flooded
      document.documentElement.classList.toggle('is-flooded', flooded)
    }

    // ---- navigation
    const current = Math.min(this.chapters.length - 1, Math.floor(J + 0.02))
    if (current !== this.active) {
      this.active = current
      this.navButtons.forEach((b, i) => {
        if (i === current) b.setAttribute('aria-current', 'step')
        else b.removeAttribute('aria-current')
      })
    }
    if (this.navFill) this.set(this.navFill, '--p', (J / (this.chapters.length)).toFixed(4))
  }
}
