<script setup lang="ts">
import { CalendarCheck, Compass, Grid2x2, Lightbulb } from '@lucide/vue'
import { RouterLink, useRoute } from 'vue-router'

// Четыре вкладки — потолок: пятая уже не читается на телефоне. Поэтому
// настройки, куда заходят редко, — шестерёнкой в шапке «Сегодня».
const tabs = [
  { to: '/', label: 'Сегодня', icon: CalendarCheck, color: 'var(--indigo)', match: (n: string) => n === 'today' },
  { to: '/matrix', label: 'Матрица', icon: Grid2x2, color: 'var(--plan)', match: (n: string) => n === 'matrix' },
  { to: '/directions', label: 'Цели', icon: Compass, color: 'var(--direction)', match: (n: string) => n === 'directions' || n === 'direction' },
  { to: '/ideas', label: 'Идеи', icon: Lightbulb, color: 'var(--idea)', match: (n: string) => n === 'ideas' },
]
const route = useRoute()
</script>

<template>
  <nav class="fixed bottom-0 inset-x-0 z-30 glass !border-x-0 !border-b-0 pb-[env(safe-area-inset-bottom)]">
    <div class="mx-auto max-w-md flex items-center justify-around py-1.5">
      <RouterLink
        v-for="tab in tabs"
        :key="tab.to"
        :to="tab.to"
        class="flex flex-col items-center gap-1 px-5 py-1.5 rounded-2xl transition-all duration-200 tappable"
        :class="tab.match(String(route.name)) ? 'font-semibold' : 'opacity-45 grayscale'"
        :style="{
          color: tab.color,
          backgroundColor: tab.match(String(route.name)) ? `color-mix(in srgb, ${tab.color} 14%, transparent)` : undefined,
        }"
      >
        <component
          :is="tab.icon"
          :size="21"
          :stroke-width="tab.match(String(route.name)) ? 2.4 : 2"
        />
        <span class="text-[10px] leading-none">{{ tab.label }}</span>
      </RouterLink>
    </div>
  </nav>
</template>
