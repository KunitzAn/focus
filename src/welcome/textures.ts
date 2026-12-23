import cyrillic from './fonts/caveat-ru.woff2?url'
import latin from './fonts/caveat-signs.woff2?url'
import nunito from './fonts/nunito-az.woff2?url'
import type { Sticker } from './theme'

// Имена свои, чтобы не пересечься со шрифтами приложения
const LOGO_FONT = 'WelcomeLogo'
const HAND_FONT = 'WelcomeHand'

/** Дольше шрифт не ждём: на iOS без сети запрос не падает, а висит */
const FONT_WAIT_MS = 1200

async function loadFont(family: string, urls: string[]): Promise<void> {
  const loading = urls.map(async (url, i) => {
    const range = i === 0 && urls.length > 1 ? { unicodeRange: 'U+0400-052F, U+2116' } : {}
    const face = await new FontFace(family, `url(${url})`, { weight: '700 800', ...range }).load()
    document.fonts.add(face)
  })
  // Не загрузился шрифт — рисуем системным, заставка из-за этого не падает
  await Promise.race([Promise.allSettled(loading), new Promise((r) => setTimeout(r, FONT_WAIT_MS))])
}

export interface LogoTexture {
  canvas: HTMLCanvasElement
  /** Размер вместе с полями под размытие, CSS-пиксели */
  width: number
  height: number
  /** Пикселей текстуры в CSS-пикселе */
  scale: number
  /** Центр и радиус буквы под шар, от левого верхнего угла */
  orb: { x: number; y: number; r: number }
}

export async function makeLogo(text: string, orbLetter: number, fontSize: number, scale: number): Promise<LogoTexture> {
  await loadFont(LOGO_FONT, [nunito])
  const font = `800 ${fontSize}px ${LOGO_FONT}, ui-rounded, system-ui, sans-serif`
  const spacing = -fontSize * 0.035
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')!
  ctx.font = font

  // Буквы ставим сами: letterSpacing в canvas есть не во всех Safari
  const xs: number[] = []
  const widths: number[] = []
  let total = 0
  for (const ch of text) {
    xs.push(total)
    const w = ctx.measureText(ch).width
    widths.push(w)
    total += w + spacing
  }
  total -= spacing

  const pad = Math.ceil(fontSize * 0.45)
  const width = Math.ceil(total + pad * 2)
  const height = Math.ceil(fontSize + pad * 2)
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  ctx.scale(scale, scale)
  ctx.font = font
  ctx.fillStyle = '#fff'
  ctx.textBaseline = 'alphabetic'
  const base = pad + fontSize * 0.77
  ;[...text].forEach((ch, i) => ctx.fillText(ch, pad + xs[i]!, base))

  const m = ctx.measureText(text[orbLetter] ?? 'o')
  const glyphH = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent
  return {
    canvas,
    width,
    height,
    scale,
    orb: {
      x: pad + (xs[orbLetter] ?? 0) + (widths[orbLetter] ?? 0) / 2,
      y: base - m.actualBoundingBoxAscent + glyphH / 2,
      r: glyphH / 2,
    },
  }
}

export const ATLAS_GRID = 4
const CELL = 320

function loadSvg(svg: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image(CELL, CELL)
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Стикер не нарисовался'))
    img.src = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
  })
}

function makeCell(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas')
  c.width = c.height = CELL
  return [c, c.getContext('2d')!]
}

/** Белая вырубная кромка: силуэт, проштампованный по кругу */
function dieCut(art: CanvasImageSource): HTMLCanvasElement {
  const [mask, m] = makeCell()
  m.drawImage(art, 0, 0, CELL, CELL)
  m.globalCompositeOperation = 'source-in'
  m.fillStyle = '#fff'
  m.fillRect(0, 0, CELL, CELL)

  const [out, o] = makeCell()
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2
    o.drawImage(mask, Math.cos(a) * 9, Math.sin(a) * 9)
  }
  o.drawImage(art, 0, 0, CELL, CELL)
  return out
}

function drawBubble(text: string): HTMLCanvasElement {
  const [out, c] = makeCell()
  const mid = CELL / 2
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  const words = text.split(' ')
  const lines = text.length > 9 && words.length > 1
    ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')]
    : [text]
  let size = lines.length > 1 ? 68 : 84
  const setFont = () => (c.font = `700 ${size}px ${HAND_FONT}, cursive`)
  setFont()
  const widest = () => Math.max(...lines.map((l) => c.measureText(l).width))
  while (widest() > 196 && size > 30) {
    size -= 2
    setFont()
  }
  const rx = Math.min(widest() / 2 + 36, 130)
  const ry = lines.length > 1 ? 88 : 66
  const cy = mid - 14

  c.save()
  c.translate(mid, cy)
  c.rotate(-0.07)
  c.beginPath()
  // Овал с хвостиком снизу слева
  c.ellipse(0, 0, rx, ry, 0, Math.PI * 0.74, Math.PI * 2.62)
  c.lineTo(-rx * 0.62, ry + 34)
  c.closePath()
  c.fillStyle = '#fff'
  c.strokeStyle = '#1b1a21'
  c.lineWidth = 6
  c.lineJoin = 'round'
  c.fill()
  c.stroke()
  c.fillStyle = '#1b1a21'
  lines.forEach((l, i) => c.fillText(l, 0, (i - (lines.length - 1) / 2) * size * 0.84 + 2))
  c.restore()
  return out
}

/** Готовая наклейка с белой кромкой. Пригодится и вне заставки. */
export async function renderSticker(s: Sticker): Promise<HTMLCanvasElement> {
  if (!s.bubble) return dieCut(await loadSvg(s.svg ?? ''))
  handFont ??= loadFont(HAND_FONT, [cyrillic, latin])
  await handFont
  return dieCut(drawBubble(s.bubble))
}
let handFont: Promise<void> | undefined

export async function makeAtlas(stickers: Sticker[]): Promise<HTMLCanvasElement> {
  const atlas = document.createElement('canvas')
  atlas.width = atlas.height = CELL * ATLAS_GRID
  const ctx = atlas.getContext('2d')!
  ctx.shadowColor = 'rgb(30 25 60 / 0.3)'
  ctx.shadowBlur = 12
  ctx.shadowOffsetY = 6

  const cells = await Promise.all(stickers.slice(0, ATLAS_GRID * ATLAS_GRID).map(renderSticker))
  cells.forEach((cell, i) => {
    const x = (i % ATLAS_GRID) * CELL
    const y = Math.floor(i / ATLAS_GRID) * CELL
    // Обрезаем по клетке с запасом, чтобы тень не залезла к соседу
    ctx.save()
    ctx.beginPath()
    ctx.rect(x + 3, y + 3, CELL - 6, CELL - 6)
    ctx.clip()
    ctx.drawImage(cell, x, y)
    ctx.restore()
  })
  return atlas
}
