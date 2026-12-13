import { CHAPTERS } from '../content'
import { clamp, damp, easeIn, easeInOut, easeOut, range } from './math'
import { bounce, floodState, framesAt } from './choreography'
import { nightAt } from './frame'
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
  private shown = new Map<HTMLElement, { t: number; x: number; wait: number }>()
  private grab: HTMLElement | null
  private night = false
  private pulled = false
  private holds: HTMLElement[]
  private states: HTMLElement[]
  private coarse = window.matchMedia('(hover: none)').matches
  private next: HTMLButtonElement | null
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
    this.holds = Array.from(document.querySelectorAll<HTMLElement>('[data-hold]'))
    this.next = document.querySelector('[data-next]')
    this.grab = document.querySelector('[data-grab]')
    this.states = Array.from(document.querySelectorAll<HTMLElement>('[data-state]'))
    this.navButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.nav__item'))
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
        // the scroll only says whether the words are due; they then arrive and
        // leave in their own time, so they never rest half drawn or faded
        const due =
          i === 0 ? J < 0.3 : J >= (c.last ? i + 0.14 : i - 0.04) && (c.last || J < i + 0.92)
        let s = this.shown.get(item)
        if (!s) this.shown.set(item, (s = { t: i === 0 && due ? 1 : 0, x: 0, wait: 0 }))
        const dt = this.journey.dt
        if (due) {
          s.x = Math.max(0, s.x - dt / 0.25)
          s.wait += dt
          if (s.wait > d * 0.09) s.t = Math.min(1, s.t + dt / 0.6)
        } else {
          s.wait = 0
          if (s.t > 0) s.x = Math.min(1, s.x + dt / 0.25)
          if (s.x >= 1) s.t = s.x = 0
        }
        if (reduced) {
          s.t = due ? 1 : 0
          s.x = 0
        }
        const t = easeOut(s.t)
        const x = easeIn(s.x)
        visible = Math.max(visible, t * (1 - x))
        this.set(item, '--t', t.toFixed(3))
        this.set(item, '--x', x.toFixed(3))
        // gravity's words fall and bounce into place
        if (c.el.dataset.chapter === 'gravity') this.set(item, '--drop', (t >= 1 ? 0 : bounce(t * 0.92).height).toFixed(3))
      })
      const on = visible > 0.2
      c.el.toggleAttribute('data-active', on)
      const tab = on ? 0 : -1
      for (const ctl of c.controls) if (ctl.tabIndex !== tab) ctl.tabIndex = tab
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
    const night = nightAt(J)
    this.set(document.documentElement, '--night', night.toFixed(3))
    if (night > 0.5 !== this.night) {
      this.night = night > 0.5
      document.documentElement.classList.toggle('is-night', this.night)
    }
    if (this.grab) {
      const b = this.journey.body
      const size = Math.max(120, b.r * 2.3)
      this.set(this.grab, 'width', `${size.toFixed(0)}px`)
      this.set(this.grab, 'height', `${size.toFixed(0)}px`)
      this.set(this.grab, 'transform', `translate3d(${(b.x - size / 2).toFixed(0)}px, ${(b.y - size / 2).toFixed(0)}px, 0)`)
    }
    const f = reduced ? 0 : floodState(J).total
    this.set(document.documentElement, '--flood', f.toFixed(3))
    const flooded = f > 0.6
    for (const h of this.holds) this.set(h, '--charge', this.journey.charge.toFixed(3))
    document.documentElement.classList.toggle('is-holding', this.journey.pressed)
    if (flooded !== this.flooded) {
      this.flooded = flooded
      document.documentElement.classList.toggle('is-flooded', flooded)
    }

    this.feedback()

    // ---- navigation
    const current = Math.min(this.chapters.length - 1, Math.floor(J + 0.02))
    if (current !== this.active) {
      this.active = current
      this.navButtons.forEach((b, i) => {
        if (i === current) b.setAttribute('aria-current', 'step')
        else b.removeAttribute('aria-current')
      })
      if (this.next) {
        const to = (current + 1) % this.chapters.length
        this.next.dataset.goto = String(to)
        this.next.textContent = to ? `Next: ${CHAPTERS[to].name}` : 'Back to the start'
      }
    }
    if (this.navFill) this.set(this.navFill, '--p', (J / (this.chapters.length)).toFixed(4))
  }

  /** Say, in words and in the controls, what the visitor is doing to the form. */
  private feedback() {
    const j = this.journey
    if (j.J < 5.9 || j.J > 6.9) this.pulled = false
    const id = CHAPTERS[Math.min(CHAPTERS.length - 1, Math.floor(j.J + 0.02))].id
    const hold = j.pressed ? (j.charge >= 1 ? 'held' : 'pressing') : j.charge > 0.02 ? 'released' : 'rest'
    const moving = j.presence > 0.3 && (id === 'inertia' || id === 'rhythm' || (id === 'trajectory' && j.nearLine))
    const by = j.demonstrating ? 'demo' : this.coarse ? 'finger' : 'cursor'
    for (const el of this.states) {
      const chapter = el.dataset.state
      if (chapter !== id) continue
      const holdable = chapter === 'trajectory'
      let text = 'At rest'
      let phase = 'rest'
      if (chapter === 'deformation') {
        const far = Math.hypot(j.grab.x, j.grab.y)
        if (j.grab.on) {
          phase = far > 1.4 ? 'held' : 'pressing'
          text = far > 1.4 ? 'Stretched as far as it goes' : 'Holding the shape'
          this.pulled = true
        } else if (this.pulled) {
          phase = 'released'
          text = 'Let go: it sways, then settles'
        }
      } else if (holdable && hold !== 'rest') {
        phase = hold
        text = hold === 'pressing' ? 'Pressing, keep holding' : hold === 'held' ? 'Held. Let go to release' : 'Released, returning'
      } else if (moving) {
        phase = 'affecting'
        const what = chapter === 'inertia' ? 'The body is following' : chapter === 'rhythm' ? 'The wave is rising to' : 'The line is parting for'
        text = `${what} ${by === 'demo' ? 'the demonstration' : `your ${by}`}`
      }
      if (el.textContent !== text) el.textContent = text
      if (el.dataset.phase !== phase) el.dataset.phase = phase
    }
    for (const h of this.holds) {
      if (h.dataset.phase !== hold) h.dataset.phase = hold
    }
    document.documentElement.classList.toggle('is-affecting', moving)
  }
}
