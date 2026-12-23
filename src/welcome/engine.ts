import { MAIN_FS, QUAD_VS, STICKER_FS, STICKER_VS } from './shaders'
import { ATLAS_GRID, makeAtlas, makeLogo, type LogoTexture } from './textures'
import type { Palette, WelcomeMode, WelcomeTheme } from './theme'

/** Пружина: ведёт значение к цели и помнит скорость, поэтому её можно перехватить пальцем на лету. */
class Spring {
  v = 0
  x: number
  target: number
  constructor(x: number) {
    this.x = x
    this.target = x
  }
  step(dt: number, response: number, damping: number) {
    const k = (Math.PI * 2) / response
    this.v += (k * k * (this.target - this.x) - 2 * damping * k * this.v) * dt
    this.x += this.v * dt
  }
  snap(x: number) {
    this.x = this.target = x
    this.v = 0
  }
}

type Phase = 'rest' | 'drag' | 'fly' | 'land' | 'dock' | 'leave' | 'gone'

interface Particle {
  born: number
  life: number
  cell: number
  size: number
  phase: number
  turn: number
  reach: number
  tilt: number
  spin: number
}

export interface Frame {
  x: number
  y: number
  r: number
  /** 0 шар лежит внизу, 1 оторвался */
  lifted: number
  /** 0..1, насколько шар уже кнопка */
  docked: number
}

export interface EngineEvents {
  frame: (f: Frame) => void
  phase: (p: Phase) => void
  /** WebGL отвалился: показываем простую версию */
  lost: () => void
  done: () => void
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

const MAX_PARTICLES = 48

export class WelcomeEngine {
  private gl: WebGL2RenderingContext
  private main: WebGLProgram
  private stickerProg: WebGLProgram
  private loc = new Map<string, WebGLUniformLocation | null>()
  private quad: WebGLVertexArrayObject
  private stickerVao: WebGLVertexArrayObject
  private stickerBuf: WebGLBuffer
  private stickerData = new Float32Array(MAX_PARTICLES * 6 * 5)
  private fbo: WebGLFramebuffer
  private fboTex: WebGLTexture
  private logoTex: WebGLTexture
  private atlasTex: WebGLTexture | null = null
  private logo: LogoTexture | null = null

  private w = 1
  private h = 1
  private scale = 1
  private maxScale = 2
  private slowFrames = 0
  private frames = 0

  private x = new Spring(0)
  private y = new Spring(0)
  private r = new Spring(1)
  private wobble = new Spring(0.004)
  private blur = 7
  private logoAlpha = 0
  private hillAlpha = 0
  private milk = 0
  private reveal = 0
  private stickersOn = 0

  private phase: Phase = 'rest'
  private phaseAt = 0
  private time = 0
  private last = 0
  private raf = 0
  private running = false
  private destroyed = false

  private grab = { x: 0, y: 0, moved: 0, samples: [] as [number, number][] }
  private particles: Particle[] = []
  private nextSpawn = 0
  private nextCell = 0

  private canvas: HTMLCanvasElement
  private theme: WelcomeTheme
  private palette: Palette
  private dark: boolean
  private mode: WelcomeMode
  private on: EngineEvents

  constructor(canvas: HTMLCanvasElement, theme: WelcomeTheme, dark: boolean, mode: WelcomeMode, on: EngineEvents) {
    this.canvas = canvas
    this.theme = theme
    this.dark = dark
    this.palette = dark ? theme.dark : theme.light
    this.mode = mode
    this.on = on

    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false })
    if (!gl) throw new Error('Нет WebGL2')
    this.gl = gl
    this.main = this.program(QUAD_VS, MAIN_FS)
    this.stickerProg = this.program(STICKER_VS, STICKER_FS)

    this.quad = gl.createVertexArray()!
    gl.bindVertexArray(this.quad)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const aPos = gl.getAttribLocation(this.main, 'aPos')
    gl.enableVertexAttribArray(aPos)
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0)

    this.stickerVao = gl.createVertexArray()!
    this.stickerBuf = gl.createBuffer()!
    gl.bindVertexArray(this.stickerVao)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.stickerBuf)
    gl.bufferData(gl.ARRAY_BUFFER, this.stickerData.byteLength, gl.DYNAMIC_DRAW)
    for (const [name, size, offset] of [['aPos', 2, 0], ['aUv', 2, 8], ['aAlpha', 1, 16]] as const) {
      const l = gl.getAttribLocation(this.stickerProg, name)
      gl.enableVertexAttribArray(l)
      gl.vertexAttribPointer(l, size, gl.FLOAT, false, 20, offset)
    }

    this.logoTex = this.texture()
    this.fboTex = this.texture()
    this.fbo = gl.createFramebuffer()!
    canvas.addEventListener('webglcontextlost', this.onLost)
    document.addEventListener('visibilitychange', this.onVisibility)
  }

  async start(w: number, h: number) {
    await this.resize(w, h)
    if (this.destroyed) return
    this.placeAtRest()
    this.play()
    // Стикеры готовим, когда заставка уже на экране: запуск они не держат
    if (this.mode === 'full') void this.loadAtlas()
  }

  async resize(w: number, h: number) {
    if (w < 1 || h < 1) return
    this.w = w
    this.h = h
    this.applyScale()
    const size = clamp(w * 0.245, 64, 132)
    const logo = await makeLogo(this.theme.logo, this.theme.logoOrbLetter, size, Math.min(devicePixelRatio || 1, 3))
    if (this.destroyed) return
    this.logo = logo
    const gl = this.gl
    gl.bindTexture(gl.TEXTURE_2D, this.logoTex)
    this.upload(logo.canvas)
    this.retarget()
  }

  setDark(dark: boolean) {
    this.dark = dark
    this.palette = dark ? this.theme.dark : this.theme.light
  }

  // --- Жест -----------------------------------------------------------

  pointerDown(x: number, y: number) {
    const onOrb = Math.hypot(x - this.x.x, y - this.y.x) < Math.max(this.r.x * 1.3, 36)
    if (this.phase !== 'rest' && !(this.phase === 'dock' && onOrb)) return false
    this.grab = { x: x - this.x.x, y: y - this.y.x, moved: 0, samples: [[performance.now(), y]] }
    if (this.phase === 'rest') this.setPhase('drag')
    this.dragFrom = { x, y }
    this.dragging = true
    return true
  }

  private dragging = false
  private dragFrom = { x: 0, y: 0 }

  pointerMove(x: number, y: number) {
    if (!this.dragging) return
    const dx = x - this.dragFrom.x
    const dy = y - this.dragFrom.y
    this.grab.moved = Math.max(this.grab.moved, Math.hypot(dx, dy))
    this.grab.samples.push([performance.now(), y])
    if (this.grab.samples.length > 6) this.grab.samples.shift()

    if (this.phase === 'dock') {
      this.x.target = clamp(x - this.grab.x, 30, this.w - 30)
      this.y.target = clamp(y - this.grab.y, 60, this.h - 60)
      return
    }
    const rest = this.restPos()
    // Вверх идёт за пальцем, вниз с сопротивлением
    this.y.target = rest.y + (dy < 0 ? dy : dy * 0.15)
    this.x.target = rest.x + dx * 0.45
    this.r.target = rest.r + (this.flyRadius() - rest.r) * smooth(0, this.h * 0.5, -dy)
  }

  pointerUp() {
    if (!this.dragging) return
    this.dragging = false
    const s = this.grab.samples
    const a = s[0]
    const b = s[s.length - 1]
    const v = a && b && b[0] - a[0] > 8 && performance.now() - b[0] < 80 ? (b[1] - a[1]) / (b[0] - a[0]) : 0
    if (this.phase === 'dock') {
      if (this.grab.moved < 8) this.burst()
      this.retarget()
      return
    }
    // Считаем, куда шар долетел бы по инерции: короткого резкого свайпа хватает
    const travel = (b ? b[1] - this.dragFrom.y : 0) + v * 160
    if (this.grab.moved < 8 || travel < -this.h * 0.1) this.launch()
    else {
      this.setPhase('rest')
      this.retarget()
    }
  }

  /** Полёт к логотипу: свайпом, тапом или с клавиатуры */
  launch() {
    if (this.phase !== 'rest' && this.phase !== 'drag') return
    this.setPhase('fly')
    this.retarget()
    this.wobble.v += 0.55
  }

  /** Горсть стикеров по нажатию на шар */
  burst() {
    if (this.phase !== 'dock') return
    this.r.v -= 260
    this.wobble.v += 0.9
    for (let i = 0; i < 7; i++) this.spawn(i * 0.035, 3.6)
  }

  /** Шар раскрывается во весь экран, под ним приложение */
  leave() {
    if (this.phase === 'leave' || this.phase === 'gone') return
    this.setPhase('leave')
    this.retarget()
  }

  destroy() {
    this.destroyed = true
    this.pause()
    this.canvas.removeEventListener('webglcontextlost', this.onLost)
    document.removeEventListener('visibilitychange', this.onVisibility)
    // Иначе Safari держит память до перезагрузки страницы
    this.gl.getExtension('WEBGL_lose_context')?.loseContext()
  }

  // --- Раскладка ------------------------------------------------------

  private restPos() {
    const r = Math.min(this.w * 0.53, this.h * 0.34)
    return { x: this.w / 2, y: this.h * 0.735 + r, r }
  }
  private flyRadius() {
    return Math.min(this.w * 0.25, 130)
  }
  private logoPos() {
    const l = this.logo
    const lw = l?.width ?? 0
    const lh = l?.height ?? 0
    return { x: (this.w - lw) / 2, y: this.h * 0.41 - lh / 2, w: lw, h: lh }
  }
  private letterPos() {
    const p = this.logoPos()
    const o = this.logo?.orb ?? { x: 0, y: 0, r: 20 }
    return { x: p.x + o.x, y: p.y + o.y, r: o.r }
  }
  private dockPos() {
    return { x: this.w / 2, y: this.h * 0.44, r: 31 }
  }

  private placeAtRest() {
    const p = this.restPos()
    this.x.snap(p.x)
    this.r.snap(p.r)
    this.y.snap(p.y)
    // Въезжает снизу
    this.y.x = p.y + p.r * 0.5
  }

  private retarget() {
    const set = (p: { x: number; y: number; r: number }) => {
      this.x.target = p.x
      this.y.target = p.y
      this.r.target = p.r
    }
    if (this.phase === 'rest') set(this.restPos())
    else if (this.phase === 'fly') set({ x: this.w / 2, y: this.letterPos().y, r: this.flyRadius() })
    else if (this.phase === 'land') {
      const o = this.letterPos()
      set({ ...o, r: o.r * 1.32 })
    } else if (this.phase === 'dock') set(this.dockPos())
    else if (this.phase === 'leave') this.r.target = Math.hypot(this.w, this.h) * 1.15
  }

  private setPhase(p: Phase) {
    this.phase = p
    this.phaseAt = this.time
    this.on.phase(p)
  }

  // --- Кадр -----------------------------------------------------------

  private play() {
    if (this.running || this.destroyed || document.hidden) return
    this.running = true
    this.last = performance.now()
    this.raf = requestAnimationFrame(this.tick)
  }
  private pause() {
    this.running = false
    cancelAnimationFrame(this.raf)
  }
  private onVisibility = () => (document.hidden ? this.pause() : this.play())
  private onLost = (e: Event) => {
    e.preventDefault()
    this.pause()
    if (!this.destroyed) this.on.lost()
  }

  private tick = (now: number) => {
    if (!this.running) return
    const raw = (now - this.last) / 1000
    this.last = now
    const dt = clamp(raw, 0, 1 / 20)
    this.watchSpeed(raw)
    this.time += dt
    this.advance(dt)
    if (!this.running) return
    this.render()
    this.raf = requestAnimationFrame(this.tick)
  }

  /** Слабый телефон: снижаем чёткость, а не плавность */
  private watchSpeed(raw: number) {
    this.frames++
    if (this.frames < 20 || raw > 0.2) return
    this.slowFrames = Math.max(0, this.slowFrames + (raw > 0.024 ? 1 : -0.5))
    if (this.slowFrames > 24 && this.maxScale > 1.25) {
      this.maxScale = this.maxScale > 1.5 ? 1.5 : 1.25
      this.slowFrames = 0
      this.applyScale()
    }
  }

  private advance(dt: number) {
    const since = this.time - this.phaseAt
    let response = 0.5
    let damping = 0.85
    let rResponse = 0.5
    let rDamping = 0.9
    if (this.dragging) {
      response = 0.16
      damping = 1
      rResponse = 0.3
    } else if (this.phase === 'rest') {
      response = 0.7
      damping = 0.75
    } else if (this.phase === 'fly') {
      response = 0.62
      damping = 0.9
      rResponse = 0.5
    } else if (this.phase === 'land') {
      response = 0.42
      rResponse = 0.42
      rDamping = 0.7
    } else if (this.phase === 'dock') {
      response = 0.55
      damping = 0.7
      rResponse = 0.45
      rDamping = 0.6
    } else if (this.phase === 'leave') {
      rResponse = 1.15
      rDamping = 1
    }

    // Мелкими шагами: жёсткая пружина на 30 кадрах иначе разлетается
    const steps = Math.max(1, Math.ceil(dt / 0.005))
    const h = dt / steps
    const speed = Math.hypot(this.x.v, this.y.v)
    this.wobble.target = 0.004 + Math.min(speed / 30000, 0.045)
    for (let i = 0; i < steps; i++) {
      this.x.step(h, response, damping)
      this.y.step(h, response, damping)
      this.r.step(h, rResponse, rDamping)
      this.wobble.step(h, 0.42, 0.35)
    }
    this.r.x = Math.max(this.r.x, 6)

    if (this.phase === 'fly' && Math.abs(this.y.x - this.y.target) < this.h * 0.03 && since > 0.25) {
      this.setPhase('land')
      this.retarget()
    } else if (this.phase === 'land' && since > (this.mode === 'full' ? 0.55 : 0.6)) {
      if (this.mode === 'full') {
        this.setPhase('dock')
        this.nextSpawn = this.time + 0.35
        this.retarget()
      } else this.leave()
    } else if (this.phase === 'leave' && since > 1.05) {
      this.setPhase('gone')
      this.pause()
      this.on.done()
      return
    }

    const ease = (from: number, to: number, seconds: number) => from + (to - from) * (1 - Math.exp(-dt / seconds))
    const early = this.phase === 'rest' || this.phase === 'drag'
    const rest = this.restPos()
    const lifted = clamp((rest.y - this.y.x) / (rest.y - this.letterPos().y || 1), 0, 1)

    // Резкость наводится по мере того, как шар подлетает к логотипу
    if (early || this.phase === 'fly') this.blur = 7 * (1 - smooth(0.45, 0.98, lifted))
    else if (this.phase === 'land') this.blur = ease(this.blur, 0, 0.06)
    else if (this.phase === 'dock') this.blur = ease(this.blur, 16, 0.22)
    this.logoAlpha = ease(this.logoAlpha, this.phase === 'dock' ? 0 : 1, this.phase === 'dock' ? 0.13 : 0.3)
    this.hillAlpha = ease(this.hillAlpha, 1, 0.25)
    this.milk = ease(this.milk, this.phase === 'dock' ? 1 : 0, this.phase === 'leave' ? 0.045 : 0.16)
    this.reveal = this.phase === 'leave' ? smooth(0, 0.3, since) : 0
    this.stickersOn = this.phase === 'dock' ? 1 : this.phase === 'leave' ? 1 - smooth(0, 0.35, since) : 0

    if (this.phase === 'dock' && this.atlasTex && this.time > this.nextSpawn) {
      this.spawn(0, 5.8)
      this.nextSpawn = this.time + 0.29
    }
    this.particles = this.particles.filter((p) => this.time - p.born < p.life)

    this.on.frame({ x: this.x.x, y: this.y.x, r: this.r.x, lifted, docked: this.milk })
  }

  private spawn(delay: number, life: number) {
    if (this.particles.length >= MAX_PARTICLES) return
    const cells = Math.min(this.theme.stickers.length, ATLAS_GRID * ATLAS_GRID)
    const cell = this.nextCell % cells
    this.nextCell++
    const bubble = Boolean(this.theme.stickers[cell]?.bubble)
    this.particles.push({
      born: this.time + delay,
      life: life * (0.9 + Math.random() * 0.25),
      cell,
      size: bubble ? 92 + Math.random() * 14 : 58 + Math.random() * 22,
      // Золотой угол: соседи по очереди расходятся в разные стороны
      phase: this.nextCell * 2.39996 + Math.random() * 0.5,
      turn: (Math.random() < 0.5 ? -1 : 1) * (1.6 + Math.random() * 1.6),
      reach: 0.6 + Math.random() * 0.45,
      tilt: (Math.random() - 0.5) * (bubble ? 0.4 : 1.1),
      spin: (Math.random() - 0.5) * (bubble ? 0.4 : 1.6),
    })
  }

  // --- Рисование ------------------------------------------------------

  private render() {
    const gl = this.gl
    if (this.stickersOn > 0 && this.atlasTex) this.renderStickers()

    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, this.canvas.width, this.canvas.height)
    gl.disable(gl.BLEND)
    gl.useProgram(this.main)
    gl.bindVertexArray(this.quad)

    const u = (n: string) => {
      if (!this.loc.has(n)) this.loc.set(n, gl.getUniformLocation(this.main, n))
      return this.loc.get(n) ?? null
    }
    const pal = this.palette
    // Шар вытягивается по ходу движения
    const pull = clamp(this.y.v / (this.h * 7), -0.22, 0.22)
    const bob = this.phase === 'rest' ? Math.sin(this.time * 1.3) * 3 : this.phase === 'dock' ? Math.sin(this.time * 1.7) * 2.5 : 0

    gl.uniform2f(u('uRes'), this.w, this.h)
    gl.uniform1f(u('uScale'), this.scale)
    gl.uniform1f(u('uTime'), this.time)
    gl.uniform4f(u('uOrb'), this.x.x, this.y.x + bob, this.r.x * (1 - Math.abs(pull) * 0.5), this.r.x * (1 + Math.abs(pull)))
    gl.uniform1f(u('uWobble'), this.wobble.x)
    gl.uniform1f(u('uMilk'), this.milk)
    gl.uniform1f(u('uReveal'), this.reveal)

    const hillR = Math.max(this.w * 0.78, this.h * 0.5)
    gl.uniform4f(u('uHill'), this.w / 2, this.h * 0.815 + hillR, hillR, this.hillAlpha)
    gl.uniform3fv(u('uHillCol'), pal.hill.flatMap(rgb))
    gl.uniform3fv(u('uBg'), rgb(pal.bg))
    gl.uniform4fv(u('uBlob'), pal.blobs.flatMap(([c, a]) => [...rgb(c), a]))
    gl.uniform3fv(u('uInk'), rgb(pal.ink))
    gl.uniform1f(u('uDark'), this.dark ? 1 : 0)

    const lp = this.logoPos()
    gl.uniform4f(u('uLogoRect'), lp.x, lp.y, lp.w || 1, lp.h || 1)
    gl.uniform1f(u('uLogoBlur'), this.blur)
    gl.uniform1f(u('uLogoAlpha'), this.logoAlpha)
    gl.uniform1f(u('uLogoTexScale'), this.logo?.scale ?? 1)
    gl.uniform1f(u('uStickersOn'), this.atlasTex ? this.stickersOn : 0)

    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.logoTex)
    gl.uniform1i(u('uLogo'), 0)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, this.fboTex)
    gl.uniform1i(u('uStickers'), 1)
    gl.activeTexture(gl.TEXTURE0)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  private renderStickers() {
    const gl = this.gl
    const out = this.stickerData
    const top = -70
    const ox = this.x.x
    const oy = this.y.x
    const width = Math.min(this.w * 0.37, 210)
    let n = 0
    // Реплики поверх рисунков, иначе их не прочесть
    const isBubble = (p: Particle) => Number(Boolean(this.theme.stickers[p.cell]?.bubble))
    for (const p of [...this.particles].sort((a, b) => isBubble(a) - isBubble(b))) {
      const age = (this.time - p.born) / p.life
      if (age < 0 || age > 1) continue
      // Рождаются внутри шара мелкими, дальше столб расходится
      const rise = Math.pow(age, 0.85)
      const y = oy + (top - oy) * rise
      const sway = Math.sin(p.phase + p.turn * age * 2.4)
      const x = ox + (this.w / 2 - ox) * smooth(0, 0.5, rise) + sway * p.reach * width * smooth(0, 0.42, rise)
      const size = p.size * (0.2 + 0.8 * smooth(0, 0.2, rise))
      const rot = p.tilt + p.spin * age * 2
      const c = (Math.cos(rot) * size) / 2
      const s = (Math.sin(rot) * size) / 2
      const alpha = smooth(0, 0.05, age)
      const u0 = (p.cell % ATLAS_GRID) / ATLAS_GRID
      const v0 = Math.floor(p.cell / ATLAS_GRID) / ATLAS_GRID
      for (const [cx, cy] of [[-1, -1], [1, -1], [-1, 1], [-1, 1], [1, -1], [1, 1]] as const) {
        out[n++] = x + cx * c - cy * s
        out[n++] = y + cx * s + cy * c
        out[n++] = u0 + (cx * 0.5 + 0.5) / ATLAS_GRID
        out[n++] = v0 + (cy * 0.5 + 0.5) / ATLAS_GRID
        out[n++] = alpha
      }
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo)
    gl.viewport(0, 0, this.canvas.width, this.canvas.height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    if (!n) return
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.useProgram(this.stickerProg)
    gl.uniform2f(gl.getUniformLocation(this.stickerProg, 'uRes'), this.w, this.h)
    gl.uniform1i(gl.getUniformLocation(this.stickerProg, 'uAtlas'), 0)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.atlasTex)
    gl.bindVertexArray(this.stickerVao)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.stickerBuf)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, out.subarray(0, n))
    gl.drawArrays(gl.TRIANGLES, 0, n / 5)
  }

  // --- WebGL-мелочи ---------------------------------------------------

  private async loadAtlas() {
    try {
      const canvas = await makeAtlas(this.theme.stickers)
      if (this.destroyed) return
      const tex = this.texture()
      this.upload(canvas)
      this.atlasTex = tex
    } catch (err) {
      // Без стикеров заставка всё равно работает
      console.error(err)
    }
  }

  private applyScale() {
    const gl = this.gl
    this.scale = Math.min(devicePixelRatio || 1, this.maxScale)
    this.canvas.width = Math.round(this.w * this.scale)
    this.canvas.height = Math.round(this.h * this.scale)
    gl.bindTexture(gl.TEXTURE_2D, this.fboTex)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, this.canvas.width, this.canvas.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.fboTex, 0)
  }

  private texture(): WebGLTexture {
    const gl = this.gl
    const t = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    return t
  }

  private upload(source: HTMLCanvasElement) {
    const gl = this.gl
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  }

  private program(vs: string, fs: string): WebGLProgram {
    const gl = this.gl
    const p = gl.createProgram()!
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const s = gl.createShader(type)!
      gl.shaderSource(s, src)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'Шейдер не собрался')
      gl.attachShader(p, s)
    }
    gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'Программа не собралась')
    return p
  }
}
