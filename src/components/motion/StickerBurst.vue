<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { renderSticker, type Sticker } from '../../welcome'

/** Залп стикеров из заставки. Холст живёт только пока они летят. */
const props = defineProps<{ stickers: Sticker[] }>()
const canvas = ref<HTMLCanvasElement>()
const flying = ref(false)
let raf = 0
// Наклейки рисуем при первом залпе и дальше берём готовые
let art: Promise<HTMLCanvasElement[]> | undefined

interface Bit { img: HTMLCanvasElement; x: number; y: number; vx: number; vy: number; rot: number; spin: number; size: number; wait: number }

/** x, y — откуда вылетают, доли ширины и высоты */
async function fire(x = 0.5, y = 0.5) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  art ??= Promise.all(props.stickers.map(renderSticker))
  const images = await art
  const el = canvas.value
  const ctx = el?.getContext('2d')
  if (!el || !ctx) return
  cancelAnimationFrame(raf)
  flying.value = true
  const w = window.innerWidth
  const h = window.innerHeight
  const scale = Math.min(devicePixelRatio || 1, 2)
  el.width = w * scale
  el.height = h * scale

  const gravity = h * 1.9
  const bits: Bit[] = Array.from({ length: 28 }, (_, i) => {
    const side = (i / 27 - 0.5) * 2 + (Math.random() - 0.5) * 0.3
    const bubble = Boolean(props.stickers[i % images.length]!.bubble)
    return {
      img: images[i % images.length]!,
      x: w * x,
      y: h * y,
      vx: side * w * 0.72,
      // Скорость ровно такая, чтобы вершина дуги осталась на экране
      vy: -Math.sqrt(2 * gravity * h * y * (0.5 + Math.random() * 0.45)),
      rot: (Math.random() - 0.5) * 0.8,
      spin: (Math.random() - 0.5) * (bubble ? 1.4 : 5),
      size: bubble ? 92 : 50 + Math.random() * 26,
      wait: Math.random() * 0.22,
    }
  })
  let last = performance.now()
  const tick = (now: number) => {
    const dt = Math.min((now - last) / 1000, 0.04)
    last = now
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    ctx.clearRect(0, 0, w, h)
    let alive = false
    for (const b of bits) {
      if (b.wait > 0) {
        b.wait -= dt
        alive = true
        continue
      }
      b.vy += gravity * dt
      b.x += b.vx * dt
      b.y += b.vy * dt
      b.vx *= 1 - 0.5 * dt
      b.rot += b.spin * dt
      if (b.y > h + 80) continue
      alive = true
      ctx.save()
      ctx.translate(b.x, b.y)
      ctx.rotate(b.rot)
      ctx.drawImage(b.img, -b.size / 2, -b.size / 2, b.size, b.size)
      ctx.restore()
    }
    if (alive) raf = requestAnimationFrame(tick)
    else flying.value = false
  }
  raf = requestAnimationFrame(tick)
}
defineExpose({ fire })
onBeforeUnmount(() => cancelAnimationFrame(raf))
</script>

<template>
  <canvas v-show="flying" ref="canvas" class="pointer-events-none fixed inset-0 z-40 h-full w-full" aria-hidden="true" />
</template>
