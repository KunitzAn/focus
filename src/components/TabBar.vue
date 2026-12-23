<script setup lang="ts">
import { CalendarCheck, Compass, Grid2x2, Lightbulb } from '@lucide/vue'
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'

// Четыре вкладки — потолок: пятая уже не читается на телефоне. Поэтому
// настройки, куда заходят редко, — шестерёнкой в шапке «Сегодня».
const tabs = [
  { to: '/', label: 'Сегодня', icon: CalendarCheck, color: 'var(--indigo)', names: ['today'] },
  { to: '/matrix', label: 'Матрица', icon: Grid2x2, color: 'var(--plan)', names: ['matrix'] },
  { to: '/directions', label: 'Цели', icon: Compass, color: 'var(--direction)', names: ['directions', 'direction'] },
  { to: '/ideas', label: 'Идеи', icon: Lightbulb, color: 'var(--idea)', names: ['ideas'] },
]
const route = useRoute()
const index = computed(() => tabs.findIndex((t) => t.names.includes(String(route.name))))

/**
 * Подсветка — капля, которая перетекает между вкладками: передний край
 * убегает, задний догоняет, на лету она чуть худеет. Сами экраны не едут:
 * вкладки переключают весь день, ждать движения всего экрана надоело бы.
 */
const last = ref(Math.max(index.value, 0))
const forward = ref(true)
const drop = ref<HTMLElement>()
watch(index, (now) => {
  // Настройки без вкладки: капля гаснет и ждёт на прежнем месте
  if (now < 0) return
  const steps = Math.abs(now - last.value)
  forward.value = now > last.value
  last.value = now
  if (!steps || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const thin = 1 - 0.1 * Math.min(steps, 2)
  drop.value?.animate(
    { transform: ['scaleY(1)', `scaleY(${thin})`, 'scaleY(1.04)', 'scaleY(1)'] },
    { duration: 460, easing: 'ease-out' },
  )
})
</script>

<template>
  <!-- Отсвет холма с заставки: лежит под карточками и просвечивает сквозь стекло -->
  <div class="sunrise" aria-hidden="true" />
  <nav class="fixed bottom-0 inset-x-0 z-30 glass !border-x-0 !border-b-0 pb-[env(safe-area-inset-bottom)]">
    <div class="relative mx-auto max-w-md flex px-2 py-1.5">
      <div
        ref="drop"
        class="drop"
        :class="[forward ? 'to-right' : 'to-left', index < 0 ? 'opacity-0' : '']"
        :style="{
          '--l': `${last * 25}%`,
          '--r': `${(tabs.length - 1 - last) * 25}%`,
          '--tint': tabs[last]!.color,
        }"
      />
      <RouterLink
        v-for="(tab, i) in tabs"
        :key="tab.to"
        :to="tab.to"
        class="tab"
        :class="i === index ? 'on' : ''"
        :style="{ '--tint': tab.color }"
      >
        <component :is="tab.icon" :size="21" :stroke-width="i === index ? 2.4 : 2" />
        <span>{{ tab.label }}</span>
      </RouterLink>
    </div>
  </nav>
</template>

<style scoped>
.sunrise {
  position: fixed;
  inset: auto -10% -46px;
  height: calc(120px + env(safe-area-inset-bottom));
  z-index: -1;
  pointer-events: none;
  border-radius: 50%;
  background: var(--sun);
  filter: blur(26px);
  opacity: 0.45;
}

/* Края капли едут с разной скоростью, для этого им нужны свои свойства */
@property --l {
  syntax: '<percentage>';
  inherits: false;
  initial-value: 0%;
}
@property --r {
  syntax: '<percentage>';
  inherits: false;
  initial-value: 75%;
}
.drop {
  position: absolute;
  inset: 6px 8px;
  background:
    linear-gradient(var(--drop-shine), transparent 60%),
    color-mix(in srgb, var(--tint) 20%, transparent);
  clip-path: inset(0 var(--r) 0 var(--l) round 18px);
}
.to-right {
  transition: --r 0.26s var(--out), --l 0.5s var(--out), background-color 0.3s ease, opacity 0.2s ease;
}
.to-left {
  transition: --l 0.26s var(--out), --r 0.5s var(--out), background-color 0.3s ease, opacity 0.2s ease;
}

.tab {
  position: relative;
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 7px 0 6px;
  font-size: 10px;
  line-height: 1;
  font-weight: 500;
  color: var(--muted);
  transition: color 0.2s ease;
}
.tab.on {
  color: var(--tint);
  font-weight: 650;
}
.tab :deep(svg) {
  transition: transform 0.12s ease;
}
.tab:active :deep(svg) {
  transform: scale(0.84);
}
.tab.on :deep(svg) {
  animation: hop 0.42s var(--out) 0.06s;
}
@keyframes hop {
  0% {
    transform: scale(0.84);
  }
  50% {
    transform: scale(1.14) translateY(-1.5px);
  }
  100% {
    transform: none;
  }
}
</style>
