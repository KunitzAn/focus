<script setup lang="ts">
import { vAutoAnimate } from '@formkit/auto-animate/vue'
import { computed } from 'vue'
import type { Task } from '../lib/db'
import { moveToToday } from '../lib/tasks'
import TaskRow from './TaskRow.vue'

/**
 * Список одного блока на «Сегодня» с перестановкой за ручку. Сам жест живёт
 * на экране (useDragToQuadrant.ts), сюда приходит только его состояние.
 */
const props = defineProps<{
  zone: string
  tasks: Task[]
  /** Цвет полоски «встанет сюда». */
  color: string
  dragging: Task | null
  over: string | null
  overIndex: number
  /** Под каждой задачей — кнопка «Перенести на сегодня». */
  canMoveToToday?: boolean
}>()
const emit = defineEmits<{ open: [task: Task]; grab: [task: Task, event: PointerEvent] }>()

// Перетаскиваемую на время жеста убираем, как в матрице: иначе она была бы
// собственным соседом и полоска показывала бы не то место.
const rows = computed(() => props.tasks.filter((t) => t.id !== props.dragging?.id))
const active = computed(() => props.over === props.zone)
const barStyle = computed(() => ({ backgroundColor: props.color, boxShadow: `0 0 10px ${props.color}` }))
</script>

<template>
  <div v-auto-animate :data-zone="zone" class="flex flex-col gap-2">
    <template v-for="(task, i) in rows" :key="task.id">
      <div v-if="active && overIndex === i" class="h-1 rounded-full" :style="barStyle" />
      <div class="flex flex-col gap-1">
        <!-- Одну задачу переставлять некуда — ручка только съела бы ширину -->
        <TaskRow
          :task="task"
          :movable="tasks.length > 1"
          @open="emit('open', $event)"
          @grab="(t, e) => emit('grab', t, e)"
        />
        <button
          v-if="canMoveToToday"
          type="button"
          @click="moveToToday(task.id)"
          class="self-end text-[0.6875rem] text-muted px-2 py-0.5 tappable"
        >
          Перенести на сегодня
        </button>
      </div>
    </template>
    <div v-if="active && overIndex >= rows.length" class="h-1 rounded-full" :style="barStyle" />
  </div>
</template>
