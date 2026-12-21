<script setup lang="ts">
import { Inbox, Plus, TriangleAlert } from '@lucide/vue'
import { computed, ref } from 'vue'
import QuadrantPicker from '../components/QuadrantPicker.vue'
import TaskRow from '../components/TaskRow.vue'
import TaskSheet from '../components/TaskSheet.vue'
import { db, type Task } from '../lib/db'
import { urgentDays } from '../lib/settings'
import { alive, byDoneDesc, byPosition, markReviewed, moveToQuadrant, updateTask } from '../lib/tasks'
import { offerUndo } from '../lib/undo'
import { QUADRANTS, quadrantOf, type Quadrant } from '../lib/urgency'
import { useDragToQuadrant } from '../lib/useDragToQuadrant'
import { useLiveQuery } from '../lib/useLiveQuery'

/**
 * Матрица — не хранилище, а взгляд на задачи: квадрант вычисляется из
 * важности и срочности (README «Матрица — это представление»). Поэтому
 * здесь же лежат все задачи вообще — отдельного плоского списка нет, он
 * показывал бы ровно то же самое второй раз.
 *
 * Инбокс стоит над квадрантами: неразобранная задача ещё не лежит ни в
 * одном из них.
 */
const all = useLiveQuery<Task[]>(() => db.tasks.toArray(), [])
const open = computed(() => alive(all.value).filter((t) => !t.doneAt))

const inbox = computed(() => open.value.filter((t) => t.inbox).sort(byPosition))

const byQuadrant = computed(() => {
  const groups: Record<Quadrant, Task[]> = { do: [], plan: [], unload: [], someday: [] }
  for (const task of open.value) {
    if (task.inbox) continue // ещё не разобрана — не наше дело
    groups[quadrantOf(task, urgentDays.value)].push(task)
  }
  for (const key of Object.keys(groups) as Quadrant[]) groups[key].sort(byPosition)
  return groups
})

/**
 * Больше пяти горящих важных дел — это уже не план, а аврал: подсвечиваем,
 * чтобы было видно, что пора что-то переносить или отменять.
 */
const DO_OVERLOAD = 5

const done = computed(() => alive(all.value).filter((t) => t.doneAt).sort(byDoneDesc))

// --- разбор --------------------------------------------------------------
async function reviewed(task: Task) {
  await markReviewed(task.id)
  offerUndo(`«${task.title}» — в матрице`, () => updateTask(task.id, { inbox: true }))
}

// --- перемещение ---------------------------------------------------------
/**
 * Два пути в одну и ту же операцию: тащить карточку за ручку или
 * коротко тапнуть по ручке и выбрать квадрант списком. Второй нужен не
 * только «на всякий случай» — тащить через весь экран в дальний квадрант
 * долго, а тапнуть быстро.
 */
const moving = ref<Task | null>(null)

async function move(task: Task, quadrant: Quadrant) {
  if (quadrantOf(task, urgentDays.value) === quadrant) return // не сдвинулась
  const before = { important: task.important, urgentManual: task.urgentManual, inbox: task.inbox }
  await moveToQuadrant(task, quadrant, urgentDays.value)
  const title = QUADRANTS.find((q) => q.key === quadrant)?.title ?? ''
  offerUndo(`«${task.title}» → ${title}`, () => updateTask(task.id, before))
}

const { dragging, over, point, startDrag } = useDragToQuadrant({
  onDrop: (task, quadrant) => void move(task, quadrant),
  onTap: (task) => (moving.value = task),
})

async function pick(quadrant: Quadrant) {
  const task = moving.value
  moving.value = null
  if (task) await move(task, quadrant)
}

// --- форма ---------------------------------------------------------------
const sheetOpen = ref(false)
const editing = ref<Task | null>(null)

function openTask(task: Task) {
  editing.value = task
  sheetOpen.value = true
}

function openNew() {
  editing.value = null
  sheetOpen.value = true
}
</script>

<template>
  <main class="min-h-dvh pb-24 px-4 pt-[env(safe-area-inset-top)] bg-bg">
    <div class="mx-auto max-w-md flex flex-col gap-4">
      <header class="pt-5 flex items-center gap-3">
        <h1 class="flex-1 text-2xl font-bold text-ink">Матрица</h1>
        <button
          type="button"
          aria-label="Новая задача"
          @click="openNew"
          class="shrink-0 w-10 h-10 rounded-2xl grid place-items-center text-white bg-accent"
        >
          <Plus :size="20" />
        </button>
      </header>

      <section v-if="inbox.length" class="glass rounded-2xl p-3 flex flex-col gap-2">
        <h2 class="text-sm font-semibold text-ink flex items-center gap-2">
          <Inbox :size="16" class="text-muted" />
          Разобрать — {{ inbox.length }}
        </h2>
        <p class="text-xs text-muted">
          Поставь срок или важность — задача встанет в свой квадрант сама. Или убери из инбокса, и она
          уйдёт в «Когда-нибудь».
        </p>
        <div v-for="task in inbox" :key="task.id" class="flex flex-col gap-1">
          <TaskRow
            :task="task"
            movable
            :dragging="dragging?.id === task.id"
            @open="openTask"
            @grab="startDrag"
          />
          <button type="button" @click="reviewed(task)" class="self-end text-xs text-muted px-2">
            Убрать из инбокса
          </button>
        </div>
      </section>

      <!-- data-quadrant: по нему useDragToQuadrant находит зону под пальцем
           через elementFromPoint. min-h, чтобы в пустой квадрант было куда
           целиться -->
      <section
        v-for="q in QUADRANTS"
        :key="q.key"
        :data-quadrant="q.key"
        class="flex flex-col gap-2 rounded-2xl p-2 -mx-2 border border-transparent transition-colors min-h-24"
        :class="over === q.key ? 'border-dashed' : ''"
        :style="
          over === q.key
            ? { borderColor: q.color, backgroundColor: `color-mix(in srgb, ${q.color} 10%, transparent)` }
            : undefined
        "
      >
        <header class="flex items-baseline gap-2 px-1">
          <h2 class="text-sm font-semibold" :style="{ color: q.color }">{{ q.title }}</h2>
          <span class="text-xs text-muted">{{ q.hint }}</span>
          <span class="flex-1" />
          <span class="text-xs text-muted">{{ byQuadrant[q.key].length }}</span>
        </header>

        <p
          v-if="q.key === 'do' && byQuadrant.do.length > DO_OVERLOAD"
          class="text-xs text-do flex items-center gap-1.5 px-1"
        >
          <TriangleAlert :size="14" />
          Это уже не план, а аврал. Что-то стоит перенести или отменить.
        </p>

        <TaskRow
          v-for="task in byQuadrant[q.key]"
          :key="task.id"
          :task="task"
          movable
          :dragging="dragging?.id === task.id"
          @open="openTask"
          @grab="startDrag"
        />
        <p v-if="!byQuadrant[q.key].length" class="text-xs text-muted px-1 py-1">
          {{ dragging ? 'Перетащи сюда' : 'Пусто' }}
        </p>
      </section>

      <details v-if="done.length" class="glass rounded-2xl p-3">
        <summary class="text-sm text-muted cursor-pointer">Сделано — {{ done.length }}</summary>
        <div class="flex flex-col gap-2 pt-3">
          <TaskRow v-for="task in done" :key="task.id" :task="task" @open="openTask" />
        </div>
      </details>
    </div>

    <!-- «Призрак» под пальцем. pointer-events-none обязателен: иначе он сам
         оказывался бы под курсором в elementFromPoint, и квадрант под ним
         никогда бы не находился -->
    <div
      v-if="dragging"
      class="fixed z-50 pointer-events-none -translate-x-1/2 -translate-y-1/2 max-w-[70vw] rounded-xl bg-card-solid border border-line shadow-lg px-3 py-2 text-sm text-ink truncate"
      :style="{ left: `${point.x}px`, top: `${point.y}px` }"
    >
      {{ dragging.title }}
    </div>

    <QuadrantPicker :task="moving" :urgent-days="urgentDays" @pick="pick" @close="moving = null" />
    <TaskSheet :open="sheetOpen" :task="editing" @close="sheetOpen = false" />
  </main>
</template>
