<script setup lang="ts">
import { X } from '@lucide/vue'
import type { Task } from '../lib/db'
import { QUADRANTS, quadrantOf, type Quadrant } from '../lib/urgency'

/**
 * Замена перетаскиванию. На iOS в standalone-PWA честного drag нет:
 * HTML5-драг не работает на тач-событиях, а самодельный на долгом нажатии
 * дерётся с системным «Скопировать / Поделиться». Два тапа по сетке 2×2
 * делают то же самое и всегда срабатывают.
 */
const props = defineProps<{ task: Task | null; urgentDays: number }>()
const emit = defineEmits<{ pick: [quadrant: Quadrant]; close: [] }>()

function current(): Quadrant | null {
  return props.task ? quadrantOf(props.task, props.urgentDays) : null
}
</script>

<template>
  <div v-if="task" class="fixed inset-0 z-40 bg-black/40" @click="emit('close')" />

  <div
    v-if="task"
    class="fixed inset-x-0 bottom-0 z-50 rounded-t-3xl glass p-4 pb-[max(1rem,env(safe-area-inset-bottom))] flex flex-col gap-3"
  >
    <header class="flex items-center gap-2">
      <h2 class="flex-1 min-w-0 text-base font-semibold text-ink truncate">{{ task.title }}</h2>
      <button type="button" aria-label="Закрыть" @click="emit('close')" class="p-2 text-muted">
        <X :size="18" />
      </button>
    </header>

    <!-- Сетка именно 2×2, как сама матрица: так видно не только названия,
         но и взаимное расположение квадрантов -->
    <div class="grid grid-cols-2 gap-2">
      <button
        v-for="q in QUADRANTS"
        :key="q.key"
        type="button"
        @click="emit('pick', q.key)"
        class="rounded-2xl border p-3 text-left flex flex-col gap-0.5"
        :class="current() === q.key ? 'border-transparent' : 'border-line'"
        :style="{
          color: q.color,
          backgroundColor: current() === q.key ? `color-mix(in srgb, ${q.color} 14%, transparent)` : undefined,
        }"
      >
        <span class="text-sm font-medium">{{ q.title }}</span>
        <span class="text-[11px] text-muted leading-tight">{{ q.hint }}</span>
      </button>
    </div>

    <p class="text-xs text-muted">
      Срочность обычно считается из срока. Если выбрать вразрез с ним, задача запомнит это как ручную
      пометку.
    </p>
  </div>
</template>
