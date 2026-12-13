import * as THREE from 'three'
import { type Pose, type View, anchors, createPose, echoScale, formation, frameOf, frameU, pose, trajectoryPoints } from '../engine/choreography'
import type { Journey } from '../engine/journey'
import { clamp, damp, easeInOut, easeOut, lerp, range, vec3 } from '../engine/math'
import { type PathFn, makePath } from '../engine/path'
import { floorFragment, floorVertex, formFragment, formVertex, shadowFragment, shadowVertex, trailFragment, trailVertex } from './shaders'

const CERAMIC = new THREE.Color('#f3f0ea')
const COBALT = new THREE.Color('#2340ff')
const FOV = 30
const DISTANCE = 10

/** A stroke along the path: each ring keeps its centre so the shader can shape the width. */
function strokeGeometry(curve: THREE.Curve<THREE.Vector3>, segments: number, radial: number) {
  const frames = curve.computeFrenetFrames(segments, false)
  const rows = segments + 1
  const cols = radial + 1
  const pos = new Float32Array(rows * cols * 3)
  const dir = new Float32Array(rows * cols * 3)
  const tan = new Float32Array(rows * cols * 3)
  const uv = new Float32Array(rows * cols * 2)
  const p = new THREE.Vector3()
  const n = new THREE.Vector3()
  for (let i = 0; i < rows; i++) {
    const u = i / segments
    curve.getPointAt(u, p)
    const N = frames.normals[i]
    const B = frames.binormals[i]
    const T = frames.tangents[i]
    for (let j = 0; j < cols; j++) {
      const a = (j / radial) * Math.PI * 2
      n.copy(N).multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a))
      const k = i * cols + j
      pos.set([p.x, p.y, p.z], k * 3)
      dir.set([n.x, n.y, n.z], k * 3)
      tan.set([T.x, T.y, T.z], k * 3)
      uv.set([u, j / radial], k * 2)
    }
  }
  const index: number[] = []
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * cols + j
      const b = (i + 1) * cols + j
      index.push(a, b, a + 1, b, b + 1, a + 1)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('aDir', new THREE.BufferAttribute(dir, 3))
  g.setAttribute('aTangent', new THREE.BufferAttribute(tan, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  g.setIndex(index)
  return g
}

class PathCurve extends THREE.Curve<THREE.Vector3> {
  private tmp = vec3()
  constructor(private fn: PathFn) {
    super()
  }
  getPoint(t: number, target = new THREE.Vector3()) {
    const p = this.fn(t, this.tmp)
    return target.set(p.x, p.y, p.z)
  }
}

export interface StageOptions {
  coarse: boolean
  reduced: boolean
}

/** One body, one line, one shadow, and the body's echoes. */
export class Stage {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60)
  private form: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>
  private echoes: THREE.InstancedMesh<THREE.SphereGeometry, THREE.ShaderMaterial>
  private trail: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
  private pluck = 0
  private shadow: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  private floor: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>

  view: View = { W: 1, H: 1, portrait: false, s0: 1, echoes: 27 }
  private path: PathFn = () => vec3()
  private target = createPose()

  // spring state of the form
  private pos = new THREE.Vector3()
  private vel = new THREE.Vector3()
  private scale = 0.02
  private ink = 1
  private amp = 0
  private stretch = 0
  private stretchDir = new THREE.Vector3(0, 1, 0)
  private hover = 0

  private echoPos: THREE.Vector3[] = []
  private pointerWorld = vec3()
  private dummy = new THREE.Object3D()
  private tmpV = new THREE.Vector3()
  private tmpQ = new THREE.Quaternion()
  private prev = new THREE.Vector3()
  private up = new THREE.Vector3()
  private framePos = new THREE.Vector3()

  private intro = 0
  private introStart = -1
  private dpr: number
  private maxDpr: number
  private slowFrames = 0
  private frames = 0

  constructor(
    private canvas: HTMLCanvasElement,
    private opts: StageOptions,
  ) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: !opts.coarse,
      powerPreference: 'high-performance',
    })
    this.renderer.setClearColor(0x000000, 0)
    this.maxDpr = Math.min(window.devicePixelRatio || 1, opts.coarse ? 1.75 : 2)
    this.dpr = this.maxDpr
    this.renderer.setPixelRatio(this.dpr)
    this.camera.position.set(0, 0, DISTANCE)

    const segs = opts.coarse ? 112 : 176
    const formUniforms = () => ({
      uTime: { value: 0 },
      uAmp: { value: 0 },
      uFreq: { value: 1.25 },
      uSpeed: { value: 0.16 },
      uTwist: { value: 0 },
      uPoint: { value: new THREE.Vector3(0, 0, 1) },
      uPress: { value: 0 },
      uHover: { value: 0 },
      uStretchDir: { value: new THREE.Vector3(0, 1, 0) },
      uStretch: { value: 0 },
      uCeramic: { value: CERAMIC },
      uInkColor: { value: COBALT },
      uInk: { value: 1 },
      uLight: { value: new THREE.Vector3(-0.45, 0.78, 0.55) },
      uOpacity: { value: 1 },
    })

    this.form = new THREE.Mesh(
      new THREE.SphereGeometry(1, segs, Math.round(segs * 0.75)),
      new THREE.ShaderMaterial({ vertexShader: formVertex, fragmentShader: formFragment, uniforms: formUniforms() }),
    )
    this.form.renderOrder = 2

    const count = opts.coarse ? 15 : 27
    this.view.echoes = count
    const echoMat = new THREE.ShaderMaterial({ vertexShader: formVertex, fragmentShader: formFragment, uniforms: formUniforms() })
    echoMat.uniforms.uInk.value = 0
    this.echoes = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 28, 20), echoMat, count)
    this.echoes.frustumCulled = false
    for (let i = 0; i < count; i++) this.echoPos.push(new THREE.Vector3())

    this.trail = new THREE.Mesh(
      new THREE.BufferGeometry(),
      new THREE.ShaderMaterial({
        vertexShader: trailVertex,
        fragmentShader: trailFragment,
        uniforms: {
          uColor: { value: COBALT },
          uDeep: { value: new THREE.Color('#0c1880') },
          uHead: { value: 0 },
          uTail: { value: 0 },
          uWidth: { value: 0.02 },
          uTime: { value: 0 },
          uPluck: { value: 0 },
          uPresence: { value: 0 },
          uReach: { value: 0.5 },
          uPointer: { value: new THREE.Vector3() },
        },
      }),
    )
    this.trail.frustumCulled = false

    this.shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.ShaderMaterial({
        vertexShader: shadowVertex,
        fragmentShader: shadowFragment,
        uniforms: { uOpacity: { value: 0 } },
        transparent: true,
        depthWrite: false,
      }),
    )
    this.shadow.rotation.x = -Math.PI / 2
    this.shadow.renderOrder = 0

    this.floor = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 0.01, 160, 1),
      new THREE.ShaderMaterial({
        vertexShader: floorVertex,
        fragmentShader: floorFragment,
        uniforms: {
          uReveal: { value: 0 },
          uContact: { value: 0 },
          uDip: { value: 0 },
          uSpread: { value: 0.1 },
          uColor: { value: new THREE.Color('#141414') },
        },
        transparent: true,
        depthWrite: false,
      }),
    )
    this.floor.frustumCulled = false
    this.floor.renderOrder = 1

    this.scene.add(this.shadow, this.floor, this.trail, this.echoes, this.form)
    this.resize()
  }

  resize() {
    const w = document.documentElement.clientWidth
    const h = window.innerHeight
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    const H = Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * DISTANCE
    const W = H * this.camera.aspect
    const portrait = this.camera.aspect < 0.9
    this.view = { ...this.view, W, H, portrait, s0: Math.min(0.36 * H, 0.62 * W) }

    this.path = makePath(trajectoryPoints(this.view))
    this.trail.geometry.dispose()
    this.trail.geometry = strokeGeometry(new PathCurve(this.path), this.opts.coarse ? 360 : 640, this.opts.coarse ? 6 : 10)
    this.trail.material.uniforms.uWidth.value = (portrait ? 0.011 : 0.0105) * H
    this.trail.material.uniforms.uReach.value = (portrait ? 0.3 : 0.2) * H

    const a = anchors(this.view)
    this.floor.geometry.dispose()
    this.floor.geometry = new THREE.PlaneGeometry(1, 0.0045 * H, 160, 1)
    this.floor.position.set(0, a.floor, 0)
    this.floor.scale.x = 1.84 * W
  }

  /** World position at z = 0 under a screen point (client px). */
  screenToWorld(cx: number, cy: number, out = vec3()) {
    const ndcX = (cx / document.documentElement.clientWidth) * 2 - 1
    const ndcY = -((cy / window.innerHeight) * 2 - 1)
    return this.ndcToWorld(ndcX, ndcY, out)
  }

  private ndcToWorld(x: number, y: number, out = vec3()) {
    const v = this.tmpV.set(x, y, 0.5).unproject(this.camera).sub(this.camera.position).normalize()
    const t = -this.camera.position.z / v.z
    out.x = this.camera.position.x + v.x * t
    out.y = this.camera.position.y + v.y * t
    out.z = 0
    return out
  }

  /** World radius for a radius in CSS px at z = 0. */
  pxToWorld(px: number) {
    return (px * 2 * this.view.H) / window.innerHeight
  }

  start(time: number) {
    if (this.introStart < 0) this.introStart = time
  }

  get ready() {
    return this.frames > 1
  }

  update(j: Journey, dot: { pos: { x: number; y: number; z: number }; r: number } | null) {
    const dt = j.dt
    const time = j.time
    const reduced = this.opts.reduced
    const v = this.view

    // ---- camera: a breath of parallax, gone when the journey comes to rest
    const settle = 1 - range(j.J, 6.8, 7.3)
    const par = reduced ? 0 : settle * j.presence
    this.camera.position.x = damp(this.camera.position.x, j.pointer.x * 0.22 * par, 3, dt)
    this.camera.position.y = damp(this.camera.position.y, j.pointer.y * 0.12 * par, 3, dt)
    this.camera.lookAt(0, 0, 0)
    this.camera.updateMatrixWorld()
    this.ndcToWorld(j.pointer.x, j.pointer.y, this.pointerWorld)

    // ---- where the body should be
    const target = pose(j.J, time, v, this.pointerWorld, j.presence, this.path, dot, this.target, reduced ? 0 : j.charge)

    // ---- intro: a point grows into a body
    if (this.introStart >= 0) {
      this.intro = reduced ? 1 : clamp((time - this.introStart) / 2.4)
    }
    const grow = easeInOut(this.intro)
    const dotR = this.pxToWorld(7)

    // ---- the body: a spring toward its pose
    const tp = target.pos
    if (reduced || this.frames === 0) {
      this.pos.set(tp.x, tp.y, tp.z)
      this.vel.set(0, 0, 0)
    } else {
      this.prev.copy(this.pos)
      const k = target.k
      const c = 2 * target.zeta * Math.sqrt(k)
      const steps = Math.max(1, Math.ceil(dt / (1 / 120)))
      const h = dt / steps
      for (let s = 0; s < steps; s++) {
        this.vel.x += (k * (tp.x - this.pos.x) - c * this.vel.x) * h
        this.vel.y += (k * (tp.y - this.pos.y) - c * this.vel.y) * h
        this.vel.z += (k * (tp.z - this.pos.z) - c * this.vel.z) * h
        this.pos.addScaledVector(this.vel, h)
      }
      // a falling body obeys the fall, not the spring
      if (target.exact > 0) {
        this.pos.lerp(this.tmpV.set(tp.x, tp.y, tp.z), target.exact)
        this.tmpV.copy(this.pos).sub(this.prev).divideScalar(dt)
        this.vel.lerp(this.tmpV, target.exact)
      }
    }
    const introPos = this.tmpV.set(0, 0, 0).lerp(this.pos, grow)
    this.form.position.copy(introPos)

    const ts = lerp(dotR, target.scale, grow)
    this.scale = reduced ? ts : damp(this.scale, ts, 9, dt)
    this.form.scale.setScalar(this.scale)

    const ti = lerp(1, target.ink, easeInOut(range(this.intro, 0.15, 0.75)))
    this.ink = reduced ? ti : damp(this.ink, ti, 5, dt)
    this.amp = reduced ? target.amp * grow : damp(this.amp, target.amp * grow, 3, dt)

    if (!reduced) {
      this.form.rotation.y += dt * 0.12 * settle
      this.form.rotation.x = Math.sin(time * 0.21) * 0.25 * settle
    }

    // squash & stretch from the spring's real velocity — or from the ground, on impact
    const speed = this.vel.length()
    const squash = reduced ? 0 : target.squash
    this.tmpQ.copy(this.form.quaternion).invert()
    if (squash > 0.01) {
      this.stretch = damp(this.stretch, -0.42 * squash, 30, dt)
      this.stretchDir.copy(this.up.set(0, 1, 0).applyQuaternion(this.tmpQ))
    } else {
      const ts2 = reduced ? 0 : clamp(speed * 0.045, 0, 0.42) * (1 - target.rest) * (1 - target.flood)
      this.stretch = damp(this.stretch, ts2, 10, dt)
      if (speed > 0.05) {
        this.stretchDir.lerp(this.tmpV.copy(this.vel).normalize().applyQuaternion(this.tmpQ), 1 - Math.exp(-12 * dt)).normalize()
      }
    }
    // the floor gives a little, and the squashed body stays in contact with it
    const dip = 0.28 * squash * this.scale
    if (squash > 0.01) this.form.position.y -= dip + Math.max(0, -this.stretch) * this.scale

    // pointer relative to the body, in its own space (for press + hover)
    const fu = this.form.material.uniforms
    this.tmpV
      .set(this.pointerWorld.x - this.form.position.x, this.pointerWorld.y - this.form.position.y, this.scale * 0.9)
      .normalize()
      .applyQuaternion(this.tmpQ.copy(this.form.quaternion).invert())
    ;(fu.uPoint.value as THREE.Vector3).lerp(this.tmpV, 1 - Math.exp(-10 * dt)).normalize()
    this.hover = damp(this.hover, target.deform * j.presence, 4, dt)

    fu.uTime.value = time
    fu.uAmp.value = this.amp
    fu.uFreq.value = target.freq
    fu.uSpeed.value = target.speed
    fu.uTwist.value = target.twist
    fu.uPress.value = j.press * target.deform
    fu.uHover.value = this.hover
    fu.uStretch.value = this.stretch
    ;(fu.uStretchDir.value as THREE.Vector3).copy(this.stretchDir)
    fu.uInk.value = this.ink

    // ---- the line
    const tu = this.trail.material.uniforms
    tu.uHead.value = target.trailHead
    tu.uTail.value = target.trailTail
    // holding plucks the line; it rings on a moment after release
    const lineOn = target.trailHead > 0.02 && target.trailTail < 0.9 ? 1 : 0
    this.pluck = reduced ? 0 : damp(this.pluck, j.press * lineOn, j.pressed ? 6 : 1.6, dt)
    tu.uPluck.value = this.pluck
    tu.uTime.value = time
    tu.uPresence.value = reduced ? 0 : j.presence * lineOn
    ;(tu.uPointer.value as THREE.Vector3).set(this.pointerWorld.x, this.pointerWorld.y, 0)
    this.trail.visible = target.trailHead > 0.001 && target.trailTail < 0.999

    // ---- echoes
    this.updateEchoes(j, target)

    // ---- the floor, drawn for the fall
    const fl = this.floor.material.uniforms
    fl.uReveal.value = target.floor
    fl.uContact.value = (this.form.position.x - this.floor.position.x) / this.floor.scale.x
    fl.uDip.value = dip
    fl.uSpread.value = (this.scale * 1.6) / this.floor.scale.x
    this.floor.visible = target.floor > 0.001

    // ---- shadow on the floor
    const floor = anchors(v).floor
    const height = Math.max(0, this.form.position.y - this.scale - floor)
    this.shadow.position.set(this.form.position.x, floor, this.form.position.z)
    const spread = this.scale * (2.6 + height * 0.35)
    this.shadow.scale.set(spread, spread * 0.32, 1)
    this.shadow.material.uniforms.uOpacity.value = 0.2 * target.shadow * grow * clamp(1 - height / (1.4 * v.H))
    this.shadow.visible = this.shadow.material.uniforms.uOpacity.value > 0.002

    this.adapt(dt)
    this.renderer.render(this.scene, this.camera)
    this.frames++
  }

  private updateEchoes(j: Journey, t: Pose) {
    const v = this.view
    const n = v.echoes
    const center = (n - 1) / 2
    const F = n - 1
    const es = echoScale(v)
    const fs = (v.portrait ? 0.13 : 0.24) * v.s0
    const time = j.time
    const J = j.J
    const reduced = this.opts.reduced
    const a = this.tmpV
    let any = false
    const tgt = vec3()

    for (let i = 0; i < n; i++) {
      const cur = this.echoPos[i]
      if (i === center) {
        this.hideEcho(i, cur)
        continue
      }
      const d = Math.abs(i - center) / center
      const uf = frameU(frameOf(i, n), F)
      // a still is exposed the moment the shutter passes its place on the line
      const Jf = 4.04 + 0.72 * uf
      const pop = reduced ? (J >= Jf ? 1 : 0) : easeOut(range(J, Jf, Jf + 0.07))
      const sp = easeInOut(range(J, 4.9 + d * 0.16, 5.22 + d * 0.16))
      const m = easeInOut(range(J, 5.74 + (1 - d) * 0.14, 6.04 + (1 - d) * 0.14))
      const life = pop * (1 - m)
      if (life < 0.002) {
        this.hideEcho(i, cur)
        continue
      }
      any = true
      this.path(uf, this.framePos)
      const wave = formation(i, J, time, v, this.pointerWorld, j.presence * sp, tgt)
      a.set(lerp(this.framePos.x, tgt.x, sp), lerp(this.framePos.y, tgt.y, sp), lerp(this.framePos.z, tgt.z, sp))
      a.lerp(this.form.position, m)
      // stills are exact; once they move, they move with a little lag
      if (reduced || sp < 0.001) cur.copy(a)
      else cur.lerp(a, 1 - Math.exp(-(14 - d * 6) * j.dt))
      this.dummy.position.copy(cur)
      this.dummy.rotation.set(0, time * 0.3 + i, 0)
      const flash = 1 + 0.45 * Math.sin(Math.PI * pop) * (1 - sp)
      const sWave = es * (0.78 + 0.36 * (wave * 0.5 + 0.5))
      const s = lerp(fs * flash, sWave, sp) * Math.min(1, pop * 1.4) * (1 - m * 0.6)
      this.dummy.scale.setScalar(s)
      this.dummy.updateMatrix()
      this.echoes.setMatrixAt(i, this.dummy.matrix)
    }
    this.echoes.visible = any
    this.echoes.instanceMatrix.needsUpdate = true
    this.echoes.material.uniforms.uTime.value = time
    void t
  }

  private hideEcho(i: number, cur: THREE.Vector3) {
    cur.copy(this.form.position)
    this.dummy.scale.setScalar(0)
    this.dummy.position.copy(cur)
    this.dummy.updateMatrix()
    this.echoes.setMatrixAt(i, this.dummy.matrix)
  }

  /** Trade resolution for smoothness on slow devices. */
  private adapt(dt: number) {
    if (this.frames < 30) return
    this.slowFrames = dt > 1 / 42 ? this.slowFrames + 1 : Math.max(0, this.slowFrames - 1)
    if (this.slowFrames > 45 && this.dpr > 1) {
      this.dpr = Math.max(1, this.dpr - 0.25)
      this.renderer.setPixelRatio(this.dpr)
      this.slowFrames = 0
    }
  }

  dispose() {
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh
      m.geometry?.dispose()
      ;(m.material as THREE.Material | undefined)?.dispose?.()
    })
    this.renderer.dispose()
    void this.canvas
  }
}
