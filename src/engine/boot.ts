import { CHAPTERS } from '../content'
import { Fallback } from './fallback'
import { measureFrame } from './frame'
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
  // the system preference rules until the visitor chooses otherwise
  const system = window.matchMedia('(prefers-reduced-motion: reduce)')
  const stored = () => {
    try {
      return localStorage.getItem('mt-motion')
    } catch {
      return null
    }
  }
  const choice = stored()
  const reduced = choice ? choice === 'reduced' : system.matches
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
  const useCursor = !!cursor && !coarse && window.matchMedia('(pointer: fine)').matches
  if (useCursor) root.classList.toggle('has-cursor', !reduced)
  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return
    cur.on = true
    const hot = (e.target as HTMLElement | null)?.closest?.('button, a')
    // the hold control has its own ring: there the cursor stays a point
    cur.hot = hot && !hot.matches('[data-hold], [data-grab]') ? 1 : 0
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
    measureFrame()
    stage?.resize()
    journey.measure()
  }
  window.addEventListener('resize', onResize)

  const reveal = () => {
    if (disposed) return
    measureFrame()
    stage?.resize()
    journey.measure()
    onHash()
    stage?.start?.(journey.time)
    root.classList.add('is-entering')
    root.classList.remove('is-loading')
    root.classList.add('is-ready')
    window.setTimeout(() => root.classList.remove('is-entering'), 3200)
  }

  const fonts = document.fonts?.ready ?? Promise.resolve()
  if (hasWebGL()) {
    Promise.all([import('../scene/Stage'), fonts])
      .then(async ([{ Stage }]) => {
        // let the page breathe between reading the library and building the scene
        await new Promise((next) => window.setTimeout(next))
        if (disposed) return
        try {
          const built = new Stage(canvas, { coarse })
          await new Promise((next) => window.setTimeout(next))
          await built.compile()
          if (disposed) return built.dispose()
          stage = built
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

  // reduce motion
  const motion = document.querySelector<HTMLButtonElement>('[data-motion]')
  const setReduced = (v: boolean) => {
    journey.reduced = v
    root.classList.toggle('is-reduced', v)
    if (useCursor) root.classList.toggle('has-cursor', !v)
    motion?.setAttribute('aria-pressed', String(v))
  }
  setReduced(reduced)
  const onSystem = () => {
    if (!stored()) setReduced(system.matches)
  }
  system.addEventListener('change', onSystem)

  // navigation
  const indexOf = (hash: string) => CHAPTERS.findIndex((c) => `#${c.id}` === hash)
  const onHash = () => {
    const i = indexOf(window.location.hash)
    if (i >= 0) journey.goto(i)
  }
  window.addEventListener('hashchange', onHash)
  const onClick = (e: MouseEvent) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-goto], [data-demo], [data-motion]')
    if (!t) return
    if (t.dataset.demo) journey.play(t.dataset.demo as 'sweep' | 'pull')
    else if (t === motion) {
      const v = !journey.reduced
      try {
        localStorage.setItem('mt-motion', v ? 'reduced' : 'full')
      } catch {
        // private mode: the choice lasts for this visit
      }
      setReduced(v)
    } else {
      const i = Number(t.dataset.goto)
      journey.goto(i)
      history.replaceState(null, '', i ? `#${CHAPTERS[i].id}` : window.location.pathname)
      // from the keyboard, carry focus to the chapter that was asked for
      if (e.detail === 0) {
        document.querySelector<HTMLElement>(`[data-chapter="${CHAPTERS[i].id}"] [data-heading]`)?.focus({ preventScroll: true })
      }
    }
  }
  document.addEventListener('click', onClick)

  // grab the form and pull it
  const grab = document.querySelector<HTMLButtonElement>('[data-grab]')
  let from: { x: number; y: number; r: number } | null = null
  grab?.addEventListener('pointerdown', (e) => {
    from = { x: e.clientX, y: e.clientY, r: Math.max(60, journey.body.r) }
    grab.setPointerCapture(e.pointerId)
    journey.pull(0, 0)
  })
  grab?.addEventListener('pointermove', (e) => {
    if (from) journey.pull((e.clientX - from.x) / from.r, (from.y - e.clientY) / from.r)
  })
  const letGo = () => {
    if (!from) return
    from = null
    journey.release()
  }
  grab?.addEventListener('pointerup', letGo)
  grab?.addEventListener('pointercancel', letGo)
  grab?.addEventListener('lostpointercapture', letGo)
  grab?.addEventListener('contextmenu', (e) => e.preventDefault())
  const ARROWS: Record<string, [number, number]> = {
    ArrowLeft: [-1.3, 0],
    ArrowRight: [1.3, 0],
    ArrowUp: [0, 1.2],
    ArrowDown: [0, -1.2],
    ' ': [0.8, 0.9],
    Enter: [0.8, 0.9],
  }
  grab?.addEventListener('keydown', (e) => {
    const to = ARROWS[e.key]
    if (!to || e.altKey || e.ctrlKey || e.metaKey) return
    e.preventDefault()
    e.stopPropagation()
    journey.pull(...to)
  })
  grab?.addEventListener('keyup', (e) => {
    if (ARROWS[e.key]) journey.release()
  })
  grab?.addEventListener('blur', () => journey.release())

  // keyboard: hold with Space or Enter, move with the side arrows
  const holds = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-hold]'))
  const down = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    if ((e.key === ' ' || e.key === 'Enter') && holds.includes(document.activeElement as HTMLButtonElement)) {
      e.preventDefault()
      journey.setPressed(true)
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      journey.nudge(e.key === 'ArrowLeft' ? -1 : 1)
    }
  }
  const up = (e: KeyboardEvent) => {
    if (e.key === ' ' || e.key === 'Enter') journey.setPressed(false)
  }
  // a long touch must stay a press, not open a menu
  holds.forEach((h) => h.addEventListener('contextmenu', (e) => e.preventDefault()))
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
    window.removeEventListener('hashchange', onHash)
    system.removeEventListener('change', onSystem)
    journey.dispose()
    stage?.dispose?.()
  }
}
