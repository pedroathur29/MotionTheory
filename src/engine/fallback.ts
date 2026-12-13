import { type View, createPose, pose, trajectoryPoints } from './choreography'
import { frameAt } from './frame'
import type { Journey } from './journey'
import { damp, vec3 } from './math'
import { type PathFn, makePath } from './path'

const FOV = 30
const DISTANCE = 10

/**
 * Without WebGL the same choreography drives a CSS body: the journey,
 * the line and the final point survive; the material is painted.
 */
export class Fallback {
  private view: View = { W: 1, H: 1, portrait: false, s0: 1, echoes: 15 }
  private path: PathFn = () => vec3()
  private target = createPose()
  private x = 0
  private y = 0
  private s = 0

  constructor(private el: HTMLElement) {
    el.hidden = false
    this.resize()
  }

  private f = frameAt(0)

  resize() {
    this.f = frameAt(1)
    const H = Math.tan(((FOV / 2) * Math.PI) / 180) * DISTANCE
    const W = H * this.f.aspect
    const portrait = this.f.portrait
    this.view = { ...this.view, W, H, portrait, s0: Math.min(0.48 * H, 0.62 * W) }
    this.path = makePath(trajectoryPoints(this.view))
  }

  private toPx(world: number) {
    return (world / (2 * this.view.H)) * this.f.h
  }

  screenToWorld(cx: number, cy: number) {
    const ppw = this.f.h / (2 * this.view.H)
    return vec3((cx - this.f.cx) / ppw, -(cy - this.f.cy) / ppw, 0)
  }

  pxToWorld(px: number) {
    return (px * 2 * this.view.H) / this.f.h
  }

  update(j: Journey, dot: { pos: { x: number; y: number; z: number }; r: number } | null) {
    this.f = frameAt(j.J)
    this.view.bleed = this.f.bleed
    const pointer = this.screenToWorld(((j.pointer.x + 1) / 2) * document.documentElement.clientWidth, ((1 - j.pointer.y) / 2) * window.innerHeight)
    const t = pose(j.J, j.time, this.view, pointer, j.presence, this.path, dot, this.target, j.fall)
    const persp = DISTANCE / (DISTANCE - t.pos.z)
    const tx = this.toPx(t.pos.x * persp) + this.f.cx - this.f.fullW / 2
    const ty = -this.toPx(t.pos.y * persp) + this.f.cy - this.f.fullH / 2
    const ts = this.toPx(t.scale * persp)
    const l = j.reduced ? 1000 : 6
    this.x = damp(this.x, tx, l, j.dt)
    this.y = damp(this.y, ty, l, j.dt)
    this.s = damp(this.s, ts, l, j.dt)
    this.el.style.transform = `translate3d(${this.x.toFixed(1)}px, ${this.y.toFixed(1)}px, 0) scale(${(this.s / 100).toFixed(4)})`
    this.el.style.setProperty('--ink', t.ink.toFixed(3))
    j.body = { x: this.f.fullW / 2 + this.x, y: this.f.fullH / 2 + this.y, r: this.s }
    if (j.grab.on) this.el.style.transform += ` translate(${j.grab.x * 30}px, ${-j.grab.y * 30}px)`
  }
}
