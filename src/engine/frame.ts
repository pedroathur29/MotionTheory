import { clamp, easeInOut, lerp, range } from './math'
import { readViewport, viewport } from './viewport'

/**
 * Each movement composes the screen its own way: the words take a side, a band
 * or two corners, and the object is framed in what they leave. Travelling from
 * one chapter to the next moves the object from one composition to the other.
 * The world keeps one shape; only where it is shown changes.
 */
interface Box {
  cx: number
  cy: number
  h: number
  /** how much wider than the frame the free area is (the wave uses it) */
  stretch: number
}

/** A phone on its side: words in a left column, the object beside them. */
const LANDSCAPE = '(orientation: landscape) and (max-height: 520px)'

/** Width each composition needs per unit of height, by chapter: [wide, portrait]. */
const FIT: [number, number][] = [
  [1, 1],
  [0.95, 0.75],
  [1.4, 0.95],
  [1.45, 1],
  [1.45, 0.95],
  [1.1, 0.9],
  [1.05, 0.75],
  [1, 1],
]

let boxes: Box[] = []

const screen = () => ({ W: viewport.w, H: viewport.h })
const aspectOf = (W: number, H: number) => (W / H < 0.9 ? 0.95 : 1.5)

export function measureFrame() {
  readViewport()
  const { W, H } = screen()
  const portrait = W / H < 0.9
  const landscape = window.matchMedia(LANDSCAPE).matches
  const wide = window.matchMedia('(min-width: 900px)').matches && !landscape
  const header = document.querySelector<HTMLElement>('.header')?.offsetHeight ?? 0
  const nav = document.querySelector<HTMLElement>('.nav')?.getBoundingClientRect()
  const full: Box = { cx: W / 2, cy: H / 2, h: H, stretch: 1 }
  const gutter = wide && nav ? nav.right + 12 : 12

  boxes = Array.from(document.querySelectorAll<HTMLElement>('[data-chapter]')).map((chapter, i) => {
    if (chapter.dataset.layout === 'origin' || chapter.dataset.layout === 'center') return full
    const layout = landscape ? 'left' : wide ? chapter.dataset.layout : chapter.dataset.narrow
    const parts = (Array.from(chapter.children) as HTMLElement[]).filter((c) => !c.classList.contains('grab'))
    const words = parts.filter((c) => !c.classList.contains('guide'))
    const guide = parts.find((c) => c.classList.contains('guide'))
    const min = (els: HTMLElement[], f: (e: HTMLElement) => number) => Math.min(...els.map(f))
    const max = (els: HTMLElement[], f: (e: HTMLElement) => number) => Math.max(...els.map(f))
    const bottomOf = (e: HTMLElement) => e.offsetTop + e.offsetHeight
    const rightOf = (e: HTMLElement) => e.offsetLeft + e.offsetWidth

    const r = {
      left: gutter,
      right: gutter,
      top: header + 8,
      bottom: wide ? 32 : landscape ? 56 : H - (nav?.top ?? H) + 8,
    }
    if (layout === 'left') {
      r.left = max(parts, rightOf) + 24
      r.right = 24
    } else if (layout === 'right') {
      r.right = W - min(parts, (e) => e.offsetLeft) + 24
    } else if (layout === 'top') {
      r.top = max(parts, bottomOf) + 20
    } else if (layout === 'bottom') {
      r.bottom = H - min(parts, (e) => e.offsetTop) + 20
    } else if (layout === 'band') {
      r.top = max(parts, bottomOf) + 8
    } else if (layout === 'sides' && guide) {
      r.left = max(words, rightOf) + 8
      r.right = W - guide.offsetLeft + 8
    }
    const freeW = Math.max(120, W - r.left - r.right)
    const freeH = Math.max(H * 0.3, H - r.top - r.bottom)
    const h = Math.min(freeH, freeW / FIT[i][portrait ? 1 : 0])
    // the wave runs the whole width it is given
    const runs = chapter.dataset.chapter === 'rhythm'
    return {
      cx: r.left + freeW / 2,
      cy: r.top + freeH / 2,
      h,
      stretch: runs ? clamp((freeW / (h * aspectOf(W, H))) * (portrait ? 1.15 : 1), 0.7, 1.7) : 1,
    }
  })
}

export function frameAt(J: number) {
  const { W: fullW, H: fullH } = screen()
  const full: Box = { cx: fullW / 2, cy: fullH / 2, h: fullH, stretch: 1 }
  const at: Box = { ...full }
  for (let i = 1; i < boxes.length; i++) {
    const t = easeInOut(i === 1 ? range(J, 0.15, 0.95) : i === 7 ? range(J, 6.95, 7.25) : range(J, i - 0.22, i + 0.2))
    if (t <= 0) break
    const to = i === 7 ? full : boxes[i]
    at.cx = lerp(at.cx, to.cx, t)
    at.cy = lerp(at.cy, to.cy, t)
    at.h = lerp(at.h, to.h, t)
    at.stretch = lerp(at.stretch, to.stretch, t)
  }
  const aspect = aspectOf(fullW, fullH)
  const w = at.h * aspect
  /** how far the screen reaches beyond the framed area, for the flood */
  const bleed = clamp(Math.max((2 * Math.max(at.cx, fullW - at.cx)) / w, (2 * Math.max(at.cy, fullH - at.cy)) / at.h), 1, 4)
  return { fullW, fullH, w, h: at.h, cx: at.cx, cy: at.cy, stretch: at.stretch, aspect, bleed, portrait: fullW / fullH < 0.9 }
}

/** 0..1 — the ground turns to night while the plate is exposed. */
export const nightAt = (J: number) => easeInOut(range(J, 3.86, 4.1)) * (1 - easeInOut(range(J, 4.86, 5.06)))
