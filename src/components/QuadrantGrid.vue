<script setup lang="ts">
import { TriangleAlert } from '@lucide/vue'
import { QUADRANTS, type Quadrant } from '../lib/urgency'
import RollingNumber from './motion/RollingNumber.vue'

/**
 * Матрица квадратом — карта, а не список. Сами задачи живут ниже, блоками
 * во всю ширину: в ячейке шириной в полэкрана названия режутся на двух
 * словах, и список перестаёт читаться.
 *
 * Зачем тогда квадрат: по нему с одного взгляда виден перекос — «семь дел
 * горит, а важное-не-срочное стоит». Ровно то, ради чего матрицу и рисуют;
 * в колонке из четырёх блоков это пропадает, потому что одновременно видно
 * только один блок.
 *
 * Оси подписаны по краям: без подписей квадрат превращается в четыре
 * цветных прямоугольника, и каждый раз приходится вспоминать, где какой.
 */
defineProps<{
  counts: Record<Quadrant, number>
  /** Сколько «горящего и важного» — уже аврал. */
  overloadAt: number
}>()
const emit = defineEmits<{ pick: [quadrant: Quadrant] }>()
</script>

<template>
  <div class="flex gap-1.5">
    <!-- Подпись вертикальной оси. writing-mode, а не поворот картинки:
         текст остаётся текстом и читается скринридером -->
    <div class="flex flex-col items-center justify-around shrink-0 w-4 text-muted">
      <span class="[writing-mode:vertical-rl] rotate-180 label-section opacity-70">Важно</span>
      <span class="[writing-mode:vertical-rl] rotate-180 label-section opacity-40">Не важно</span>
    </div>

    <div class="flex-1 min-w-0 flex flex-col gap-1.5">
      <div class="flex justify-around text-muted">
        <span class="label-section opacity-70">Горит</span>
        <span class="label-section opacity-40">Не горит</span>
      </div>

      <div class="grid grid-cols-2 gap-1.5">
        <button
          v-for="q in QUADRANTS"
          :key="q.key"
          type="button"
          @click="emit('pick', q.key)"
          class="glass glow rounded-2xl px-3 py-2.5 h-[5.25rem] flex flex-col items-start justify-between text-left pressable"
          :style="{ '--glow': q.color, borderColor: `color-mix(in srgb, ${q.color} 28%, transparent)` }"
        >
          <span class="label-section" :style="{ color: q.color }">{{ q.title }}</span>
          <span class="flex items-end gap-1.5">
            <RollingNumber
              :value="counts[q.key]"
              class="text-2xl font-bold"
              :class="counts[q.key] ? 'text-ink' : 'text-muted opacity-40'"
            />
            <TriangleAlert
              v-if="q.key === 'do' && counts.do > overloadAt"
              :size="14"
              class="text-do mb-1.5"
            />
          </span>
        </button>
      </div>
    </div>
  </div>
</template>
