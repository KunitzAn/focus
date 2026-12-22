<script setup lang="ts">
import { X } from '@lucide/vue'
import type { Task } from '../lib/db'
import { QUADRANTS, quadrantOf, type Quadrant } from '../lib/urgency'

/**
 * Второй путь к тому же, что делает перетаскивание (useDragToQuadrant.ts):
 * короткий тап по ручке карточки открывает этот выбор. Нужен не только для
 * доступности — тащить карточку через весь экран в дальний квадрант долго,
 * а тапнуть быстро.
 */
const props = defineProps<{ task: Task | null; urgentDays: number }>()
const emit = defineEmits<{ pick: [quadrant: Quadrant]; close: [] }>()

function current(): Quadrant | null {
  return props.task ? quadrantOf(props.task, props.urgentDays) : null
}
</script>

<template>
  <Transition name="fade">
    <div v-if="task" class="fixed inset-0 z-40 bg-black/40 backdrop-blur-[2px]" @click="emit('close')" />
  </Transition>

  <Transition name="sheet">
  <div
    v-if="task"
    class="fixed inset-x-0 bottom-0 z-50 rounded-t-3xl glass p-4 pb-[max(1rem,env(safe-area-inset-bottom))] flex flex-col gap-3"
  >
    <!-- «Язычок»: знакомый с iOS знак, что это шторка и её можно закрыть -->
    <div class="mx-auto -mt-1.5 mb-0.5 h-1 w-9 shrink-0 rounded-full bg-muted/30" />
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
        class="rounded-2xl border-2 p-3 aspect-[1.6] text-left flex flex-col justify-between pressable"
        :style="{
          color: q.color,
          borderColor: current() === q.key ? q.color : `color-mix(in srgb, ${q.color} 22%, transparent)`,
          backgroundColor: `color-mix(in srgb, ${q.color} ${current() === q.key ? 16 : 6}%, transparent)`,
        }"
      >
        <span class="label-section">{{ q.title }}</span>
        <span class="text-[11px] text-muted leading-tight">{{ q.hint }}</span>
      </button>
    </div>

    <p class="text-xs text-muted">
      Срочность обычно считается из срока. Если выбрать вразрез с ним, задача запомнит это как ручную
      пометку.
    </p>
  </div>
  </Transition>
</template>
