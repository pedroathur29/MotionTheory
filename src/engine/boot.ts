import { CHAPTERS } from '../content'
import { Fallback } from './fallback'
import { Journey } from './journey'
import { vec3 } from './math'
import { Overlay } from './overlay'

type StageLike = {
  update: Fallback['update']
  resize(): void
  screenToWorld(cx: number, cy: number): { x: number; y: number; z: number }
  pxToWorld(px: number): number
}

function hasWebGL() {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}

/** Starts the experience. Returns a disposer. */
export function boot(): () => void {
  const root = document.documentElement
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const coarse = window.matchMedia('(pointer: coarse)').matches
  root.classList.toggle('is-reduced', reduced)

  const journey = new Journey(CHAPTERS.length, reduced, coarse)
  const overlay = new Overlay(journey)
  const canvas = document.querySelector<HTMLCanvasElement>('.stage')!
  const fallbackEl = document.querySelector<HTMLElement>('.form-fallback')!

  let stage: (StageLike & { ready?: boolean; start?(t: number): void; dispose?(): void }) | null = null
  let disposed = false
  let raf = 0
  let last = performance.now()
  const dot = { pos: vec3(), r: 0 }

  const useFallback = () => {
    root.classList.add('no-webgl')
    stage = new Fallback(fallbackEl)
  }

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame)
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000))
    last = now
    journey.tick(dt)
    overlay.update()
    drawCursor(dt)
    if (!stage) return

    // the last chapter ends on a real typographic point: find it
    let target: typeof dot | null = null
    if (overlay.dot && journey.J > 6.6) {
      const r = overlay.dot.getBoundingClientRect()
      const w = stage.screenToWorld(r.left + r.width / 2, r.top + r.height / 2)
      dot.pos.x = w.x
      dot.pos.y = w.y
      dot.pos.z = 0
      dot.r = stage.pxToWorld(r.width / 2)
      target = dot
    }
    stage.update(journey, target)
  }

  // the cursor is the point
  const cursor = document.querySelector<HTMLElement>('.cursor')
  const cur = { x: -100, y: -100, vx: 0, vy: 0, on: false, hot: 0 }
  const useCursor = !!cursor && !coarse && !reduced && window.matchMedia('(pointer: fine)').matches
  if (useCursor) root.classList.add('has-cursor')
  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return
    cur.on = true
    const hot = (e.target as HTMLElement | null)?.closest?.('button, a')
    // the hold control has its own ring: there the cursor stays a point
    cur.hot = hot && !hot.matches('[data-hold]') ? 1 : 0
    if (cursor) {
      cursor.dataset.x = String(e.clientX)
      cursor.dataset.y = String(e.clientY)
    }
  }
  if (useCursor) window.addEventListener('pointermove', onMove, { passive: true })
  let hot = 0
  const drawCursor = (dt: number) => {
    if (!useCursor || !cursor || !cur.on) return
    const tx = Number(cursor.dataset.x)
    const ty = Number(cursor.dataset.y)
    const px = cur.x
    const py = cur.y
    cur.x = cur.x < -50 ? tx : cur.x + (tx - cur.x) * (1 - Math.exp(-28 * dt))
    cur.y = cur.y < -50 ? ty : cur.y + (ty - cur.y) * (1 - Math.exp(-28 * dt))
    cur.vx += ((cur.x - px) / dt - cur.vx) * (1 - Math.exp(-14 * dt))
    cur.vy += ((cur.y - py) / dt - cur.vy) * (1 - Math.exp(-14 * dt))
    hot += (cur.hot - hot) * (1 - Math.exp(-14 * dt))
    const speed = Math.hypot(cur.vx, cur.vy)
    const st = Math.min(0.9, speed / 2600) * (1 - hot)
    const ang = Math.atan2(cur.vy, cur.vx)
    const sc = 1 + hot * 2.6 + journey.press * 0.8
    cursor.style.transform = `translate3d(${cur.x.toFixed(1)}px, ${cur.y.toFixed(1)}px, 0) rotate(${ang.toFixed(3)}rad) scale(${(sc * (1 + st)).toFixed(3)}, ${(sc / (1 + st)).toFixed(3)})`
    cursor.style.setProperty('--hot', hot.toFixed(3))
  }

  const onResize = () => {
    stage?.resize()
    journey.measure()
  }
  window.addEventListener('resize', onResize)

  const reveal = () => {
    if (disposed) return
    stage?.start?.(journey.time)
    root.classList.add('is-entering')
    root.classList.remove('is-loading')
    root.classList.add('is-ready')
    window.setTimeout(() => root.classList.remove('is-entering'), 3200)
  }

  const fonts = document.fonts?.ready ?? Promise.resolve()
  if (hasWebGL()) {
    Promise.all([import('../scene/Stage'), fonts])
      .then(([{ Stage }]) => {
        if (disposed) return
        try {
          stage = new Stage(canvas, { coarse, reduced })
        } catch {
          useFallback()
        }
        journey.measure()
        // wait until the body has actually been drawn before letting go of the loader
        const wait = () => {
          if (disposed) return
          if (!stage || stage.ready !== false) reveal()
          else requestAnimationFrame(wait)
        }
        requestAnimationFrame(wait)
      })
      .catch(() => {
        useFallback()
        reveal()
      })
  } else {
    useFallback()
    fonts.then(() => {
      journey.measure()
      reveal()
    })
  }

  raf = requestAnimationFrame(frame)

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    canvas.hidden = true
    useFallback()
  })

  // navigation
  const onClick = (e: MouseEvent) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-goto]')
    if (t) journey.goto(Number(t.dataset.goto))
  }
  document.addEventListener('click', onClick)

  // the hold-to-press control, for keyboards
  const hold = document.querySelector<HTMLButtonElement>('[data-hold]')
  const down = (e: KeyboardEvent) => {
    if ((e.key === ' ' || e.key === 'Enter') && document.activeElement === hold) {
      e.preventDefault()
      journey.setPressed(true)
    }
  }
  const up = (e: KeyboardEvent) => {
    if (e.key === ' ' || e.key === 'Enter') journey.setPressed(false)
  }
  // a long touch must stay a press, not open a menu
  hold?.addEventListener('contextmenu', (e) => e.preventDefault())
  window.addEventListener('keydown', down)
  window.addEventListener('keyup', up)

  return () => {
    disposed = true
    cancelAnimationFrame(raf)
    window.removeEventListener('resize', onResize)
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('keydown', down)
    window.removeEventListener('keyup', up)
    document.removeEventListener('click', onClick)
    journey.dispose()
    stage?.dispose?.()
  }
}
