<script setup lang="ts">
import { ChevronLeft, Pencil, Plus, Sprout } from '@lucide/vue'
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import DirectionSheet from '../components/DirectionSheet.vue'
import TaskRow from '../components/TaskRow.vue'
import TaskSheet from '../components/TaskSheet.vue'
import { relativeDayLabel } from '../lib/date'
import { db, type Direction, type Task } from '../lib/db'
import { aliveDirections, directionStats, STALE_WEEKS } from '../lib/directions'
import { alive, byDoneDesc, byDue } from '../lib/tasks'
import { useLiveQuery } from '../lib/useLiveQuery'

/**
 * Одно направление со своими задачами. Особый id `none` — задачи, не
 * привязанные ни к чему: их тоже надо где-то видеть, иначе они теряются.
 */
const route = useRoute()
const id = computed(() => String(route.params.id))
const loose = computed(() => id.value === 'none')

const directions = useLiveQuery<Direction[]>(() => db.directions.toArray(), [])
const allTasks = useLiveQuery<Task[]>(() => db.tasks.toArray(), [])

const direction = computed(
  () => aliveDirections(directions.value).find((d) => d.id === id.value) ?? null,
)

const mine = computed(() =>
  alive(allTasks.value).filter((t) => (loose.value ? !t.directionId : t.directionId === id.value)),
)
const open = computed(() => mine.value.filter((t) => !t.doneAt).sort(byDue))
const done = computed(() => mine.value.filter((t) => t.doneAt).sort(byDoneDesc))
const stats = computed(() => directionStats(mine.value))

const title = computed(() => (loose.value ? 'Без направления' : (direction.value?.title ?? 'Направление')))

const editOpen = ref(false)
const taskSheetOpen = ref(false)
const editingTask = ref<Task | null>(null)

function openTask(task: Task) {
  editingTask.value = task
  taskSheetOpen.value = true
}

function openNewTask() {
  editingTask.value = null
  taskSheetOpen.value = true
}
</script>

<template>
  <main class="min-h-dvh pb-24 px-4 pt-[env(safe-area-inset-top)] bg-bg">
    <div class="mx-auto max-w-md flex flex-col gap-4">
      <header class="pt-5 flex items-center gap-2">
        <RouterLink to="/directions" aria-label="Назад" class="shrink-0 p-1 -ml-1 text-muted">
          <ChevronLeft :size="22" />
        </RouterLink>
        <h1 class="flex-1 min-w-0 text-[1.75rem] font-bold tracking-tight text-ink truncate">{{ title }}</h1>
        <button
          v-if="direction"
          type="button"
          aria-label="Изменить направление"
          @click="editOpen = true"
          class="shrink-0 p-2 text-muted"
        >
          <Pencil :size="18" />
        </button>
        <button
          type="button"
          aria-label="Новая задача"
          @click="openNewTask"
          class="shrink-0 w-11 h-11 rounded-2xl grid place-items-center text-white bg-accent pressable"
          :style="{ boxShadow: '0 8px 20px -6px color-mix(in srgb, var(--accent) 60%, transparent)' }"
        >
          <Plus :size="20" :stroke-width="2.5" />
        </button>
      </header>

      <section v-if="direction" class="glass rounded-2xl p-4 flex flex-col gap-2 glow" style="--glow: var(--direction)">
        <p v-if="direction.note" class="text-sm text-ink whitespace-pre-line">{{ direction.note }}</p>
        <p v-if="direction.archivedAt" class="text-xs text-muted">В архиве</p>
        <div class="flex items-center gap-3 text-xs text-muted">
          <span>В работе: {{ stats.open }}</span>
          <span>Сделано: {{ stats.done }}</span>
        </div>
        <p class="text-xs" :class="stats.stale ? 'text-unload' : 'text-muted'">
          <template v-if="stats.lastDoneAt">
            Последний раз закрывали: {{ relativeDayLabel(stats.lastDoneAt.slice(0, 10)) }}
          </template>
          <template v-else>Пока ничего не закрыто</template>
        </p>
        <p v-if="stats.stale" class="text-xs text-unload flex items-center gap-1.5">
          <Sprout :size="14" />
          Направление стоит без движения больше {{ STALE_WEEKS }} недель.
        </p>
      </section>

      <section v-if="open.length" class="flex flex-col gap-2">
        <h2 class="text-xs font-semibold text-muted px-1">В работе</h2>
        <TaskRow v-for="task in open" :key="task.id" :task="task" @open="openTask" />
      </section>
      <p v-else class="text-sm text-muted text-center py-8">
        {{ loose ? 'Все задачи разложены по направлениям.' : 'Ни одной задачи. Что сделать, чтобы сдвинуть это с места?' }}
      </p>

      <details v-if="done.length" class="glass rounded-2xl p-3">
        <summary class="text-sm text-muted cursor-pointer">Сделано — {{ done.length }}</summary>
        <div class="flex flex-col gap-2 pt-3">
          <TaskRow v-for="task in done" :key="task.id" :task="task" @open="openTask" />
        </div>
      </details>
    </div>

    <DirectionSheet :open="editOpen" :direction="direction" @close="editOpen = false" />
    <TaskSheet
      :open="taskSheetOpen"
      :task="editingTask"
      :default-direction-id="loose ? null : id"
      @close="taskSheetOpen = false"
    />
  </main>
</template>
