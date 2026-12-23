<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { WelcomeEngine } from './engine'
import type { WelcomeMode, WelcomeTheme } from './theme'

/**
 * Заставка со стеклянным шаром. Растягивается на родителя, поэтому в
 * приложении её кладут в слой `position: fixed; inset: 0`. Когда шар
 * раскрылся, приходит `done`: слой пора убрать.
 */
const props = withDefaults(defineProps<{ theme: WelcomeTheme; mode?: WelcomeMode; dark?: boolean }>(), {
  mode: 'full',
  dark: undefined,
})
/** reveal: шар начал раскрываться, приложению пора оживать. done: слой можно убрать */
const emit = defineEmits<{ reveal: []; done: [] }>()

const root = ref<HTMLElement>()
const canvas = ref<HTMLCanvasElement>()
const orb = ref<HTMLElement>()
const hint = ref<HTMLElement>()

const phase = ref<string>('rest')
/** Без WebGL и при «Уменьшении движения»: та же картинка, но неподвижная */
const simple = ref(false)
const simpleLeaving = ref(false)
/** Пока холст пуст, под ним лежит фон: иначе на миг мелькнуло бы приложение */
const drawn = ref(false)

const systemDark = window.matchMedia('(prefers-color-scheme: dark)')
const systemIsDark = ref(systemDark.matches)
const isDark = computed(() => props.dark ?? systemIsDark.value)
const palette = computed(() => (isDark.value ? props.theme.dark : props.theme.light))
const talking = computed(() => simple.value || phase.value === 'dock')

const ending = ref(0)
let endingTimer = 0
let engine: WelcomeEngine | undefined
let resizer: ResizeObserver | undefined

const onSystemDark = (e: MediaQueryListEvent) => (systemIsDark.value = e.matches)

function goSimple() {
  engine?.destroy()
  engine = undefined
  simple.value = true
}

onMounted(() => {
  systemDark.addEventListener('change', onSystemDark)
  const el = root.value!
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return goSimple()
  try {
    engine = new WelcomeEngine(canvas.value!, props.theme, isDark.value, props.mode, {
      frame(f) {
        drawn.value = true
        // Мимо реактивности Vue: 60 раз в секунду ей тут делать нечего
        if (orb.value) {
          orb.value.style.transform = `translate(${f.x}px, ${f.y}px) translate(-50%, -50%) scale(${Math.min(f.r / 31, 1.4)})`
          orb.value.style.opacity = String(f.docked)
        }
        if (hint.value) {
          hint.value.style.transform = `translate(-50%, ${f.lifted * -90}px)`
          hint.value.style.opacity = String(Math.max(0, 1 - f.lifted * 7))
        }
      },
      phase(p) {
        phase.value = p
        if (p === 'leave') emit('reveal')
      },
      lost: goSimple,
      done: () => emit('done'),
    })
  } catch (err) {
    console.error(err)
    return goSimple()
  }
  engine.start(el.clientWidth, el.clientHeight).catch((err) => {
    console.error(err)
    goSimple()
  })
  let first = true
  resizer = new ResizeObserver(() => {
    if (first) first = false
    else void engine?.resize(el.clientWidth, el.clientHeight)
  })
  resizer.observe(el)
})

onBeforeUnmount(() => {
  clearInterval(endingTimer)
  systemDark.removeEventListener('change', onSystemDark)
  resizer?.disconnect()
  engine?.destroy()
})

watch(isDark, (d) => engine?.setDark(d))
watch(talking, (on) => {
  clearInterval(endingTimer)
  if (on) endingTimer = window.setInterval(() => (ending.value = (ending.value + 1) % props.theme.endings.length), 2600)
}, { immediate: true })

function local(e: PointerEvent): [number, number] {
  const b = root.value!.getBoundingClientRect()
  return [e.clientX - b.left, e.clientY - b.top]
}
function down(e: PointerEvent) {
  if (!e.isPrimary || (e.target as Element).closest('[data-ui]')) return
  if (engine?.pointerDown(...local(e))) root.value?.setPointerCapture(e.pointerId)
}
function move(e: PointerEvent) {
  if (e.isPrimary) engine?.pointerMove(...local(e))
}
/** Клик с клавиатуры и от VoiceOver: у него нет касаний, detail равен 0 */
function keyClick(e: MouseEvent, action: () => void) {
  if (e.detail === 0) action()
}

function enter() {
  if (engine) return engine.leave()
  simpleLeaving.value = true
  emit('reveal')
  window.setTimeout(() => emit('done'), 260)
}
</script>

<template>
  <div
    ref="root"
    class="welcome"
    :class="{ 'is-simple': simple, 'is-leaving': simpleLeaving, 'is-through': phase === 'leave', 'is-blank': !drawn }"
    :style="{ '--w-ink': palette.ink, '--w-bg': palette.bg, '--w-muted': palette.muted }"
    @pointerdown="down"
    @pointermove="move"
    @pointerup="engine?.pointerUp()"
    @pointercancel="engine?.pointerUp()"
  >
    <canvas v-if="!simple" ref="canvas" class="welcome-canvas" aria-hidden="true" />
    <div v-else class="welcome-still" aria-hidden="true">
      <i v-for="(c, i) in palette.hill" :key="i" :style="{ background: c }" />
      <b>{{ theme.logo }}</b>
    </div>

    <button
      v-if="!simple && (phase === 'rest' || phase === 'drag' || phase === 'fly')"
      ref="hint"
      type="button"
      class="welcome-hint"
      @click="keyClick($event, () => engine?.launch())"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 14.5 12 8.5l6 6" /></svg>
      {{ theme.hint }}
    </button>

    <button
      v-if="!simple && mode === 'full'"
      ref="orb"
      type="button"
      class="welcome-orb"
      aria-label="Ещё стикеров"
      :tabindex="phase === 'dock' ? 0 : -1"
      @click="keyClick($event, () => engine?.burst())"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6.5v11M6.5 12h11" /></svg>
    </button>

    <div v-if="simple || mode === 'full'" class="welcome-talk" :class="{ on: talking }" :inert="!talking">
      <p class="welcome-phrase">
        <span class="line" style="--i: 0">{{ theme.phrase.before }}</span>
        <span class="line" style="--i: 1"><s>{{ theme.phrase.struck }}</s> {{ theme.phrase.after }}</span>
        <span class="line endings" style="--i: 2">
          <Transition name="ending">
            <span :key="ending">{{ theme.endings[ending] }}</span>
          </Transition>
        </span>
      </p>
      <button type="button" data-ui class="welcome-go" @click="enter">{{ theme.button }}</button>
    </div>
  </div>
</template>

<style scoped>
.welcome {
  position: absolute;
  inset: 0;
  overflow: hidden;
  container-type: size;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
  color: var(--w-ink);
  font-family: ui-rounded, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
}
.welcome-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
button {
  font: inherit;
  color: inherit;
  background: none;
  border: 0;
  padding: 0;
  -webkit-tap-highlight-color: transparent;
}
button:focus-visible {
  outline: 3px solid var(--w-ink);
  outline-offset: 4px;
}

.welcome-hint {
  position: absolute;
  left: 50%;
  bottom: calc(env(safe-area-inset-bottom) + 26px);
  transform: translate(-50%, 0);
  display: grid;
  justify-items: center;
  gap: 2px;
  padding: 8px 20px;
  border-radius: 20px;
  font-size: 15px;
  font-weight: 600;
  color: #fff;
  text-shadow: 0 1px 6px rgb(20 10 50 / 0.45);
  white-space: nowrap;
}
.welcome-hint svg {
  width: 22px;
  height: 22px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2.4;
  stroke-linecap: round;
  stroke-linejoin: round;
  animation: nudge 1.8s ease-in-out infinite;
}
@keyframes nudge {
  0%, 100% { transform: translateY(3px); opacity: 0.6; }
  50% { transform: translateY(-3px); opacity: 1; }
}

.welcome-orb {
  position: absolute;
  left: 0;
  top: 0;
  width: 62px;
  height: 62px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  opacity: 0;
  cursor: grab;
}
.welcome-orb svg {
  width: 24px;
  height: 24px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
}

.welcome-talk {
  position: absolute;
  inset: 55% 0 0;
  pointer-events: none;
}
.welcome-phrase {
  margin: 0;
  text-align: center;
  font-size: clamp(24px, 7.2cqw, 32px);
  font-weight: 700;
  line-height: 1.22;
  letter-spacing: -0.02em;
}
.line {
  display: block;
  opacity: 0;
  filter: blur(12px);
  transform: translateY(10px);
  transition: opacity 0.18s ease, filter 0.18s ease, transform 0.18s ease;
}
.on .line {
  opacity: 1;
  filter: blur(0);
  transform: none;
  transition-duration: 0.55s;
  transition-timing-function: cubic-bezier(0.23, 1, 0.32, 1);
  transition-delay: calc(0.22s + var(--i) * 0.13s);
}
s {
  position: relative;
  text-decoration: none;
  color: var(--w-muted);
}
s::after {
  content: '';
  position: absolute;
  left: -4%;
  right: -4%;
  top: 56%;
  height: 0.09em;
  border-radius: 1em;
  background: currentColor;
  transform: scaleX(0) rotate(-3deg);
  transform-origin: left;
}
.on s::after {
  transform: scaleX(1) rotate(-3deg);
  transition: transform 0.32s cubic-bezier(0.23, 1, 0.32, 1) 0.85s;
}
.endings {
  position: relative;
  height: 1.22em;
}
.endings > span {
  position: absolute;
  inset: 0;
}
.ending-enter-active {
  transition: opacity 0.45s ease, filter 0.45s ease, transform 0.45s cubic-bezier(0.23, 1, 0.32, 1);
}
.ending-leave-active {
  transition: opacity 0.22s ease, filter 0.22s ease, transform 0.22s ease;
}
.ending-enter-from {
  opacity: 0;
  filter: blur(9px);
  transform: translateY(9px);
}
.ending-leave-to {
  opacity: 0;
  filter: blur(9px);
  transform: translateY(-7px);
}

.welcome-go {
  position: absolute;
  left: 24px;
  right: 24px;
  bottom: calc(env(safe-area-inset-bottom) + 22px);
  max-width: 380px;
  margin-inline: auto;
  height: 54px;
  border-radius: 27px;
  background: var(--w-ink);
  color: var(--w-bg);
  font-size: 17px;
  font-weight: 600;
  opacity: 0;
  transform: translateY(16px);
  transition: opacity 0.18s ease, transform 0.18s ease;
}
.on .welcome-go {
  pointer-events: auto;
  opacity: 1;
  transform: none;
  transition: opacity 0.4s ease 0.42s, transform 0.5s cubic-bezier(0.23, 1, 0.32, 1) 0.42s;
}
.on .welcome-go:active {
  transform: scale(0.97);
  transition: transform 0.12s ease;
}
.is-through {
  pointer-events: none;
}

.is-blank {
  background: var(--w-bg);
}
.is-simple {
  background: var(--w-bg);
  transition: opacity 0.25s ease;
}
.is-leaving {
  opacity: 0;
}
.welcome-still b {
  position: absolute;
  inset: 34% 0 auto;
  text-align: center;
  font-size: 88px;
  line-height: 1;
  font-weight: 800;
  letter-spacing: -0.035em;
}
.welcome-still i {
  position: absolute;
  bottom: -22%;
  width: 60%;
  height: 40%;
  border-radius: 50%;
  filter: blur(46px);
  opacity: 0.75;
}
.welcome-still i:nth-child(1) { left: -30%; }
.welcome-still i:nth-child(2) { left: 5%; }
.welcome-still i:nth-child(3) { left: 38%; }
.welcome-still i:nth-child(4) { left: 72%; }
</style>
