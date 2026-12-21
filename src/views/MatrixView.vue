<script setup lang="ts">
import { Inbox, Play, Plus, TriangleAlert } from '@lucide/vue'
import { computed, ref } from 'vue'
import QuadrantPicker from '../components/QuadrantPicker.vue'
import TaskRow from '../components/TaskRow.vue'
import TaskSheet from '../components/TaskSheet.vue'
import { db, type Task } from '../lib/db'
import { urgentDays } from '../lib/settings'
import {
  alive,
  byDoneDesc,
  byDue,
  markReviewed,
  moveToQuadrant,
  positionForDrop,
  reorderTask,
  updateTask,
} from '../lib/tasks'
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
const openTasks = computed(() => alive(all.value).filter((t) => !t.doneAt))

/**
 * Фильтр «в работе»: оставляет только начатое. Нужен, чтобы ответить на
 * вопрос «что у меня сейчас на руках» — без него начатое размазано по
 * четырём квадрантам.
 */
const onlyDoing = ref(false)
const doingCount = computed(() => openTasks.value.filter((t) => t.startedAt).length)
const shown = computed(() => (onlyDoing.value ? openTasks.value.filter((t) => t.startedAt) : openTasks.value))

const inbox = computed(() => shown.value.filter((t) => t.inbox).sort(byDue))

const byQuadrant = computed(() => {
  const groups: Record<Quadrant, Task[]> = { do: [], plan: [], unload: [], someday: [] }
  for (const task of shown.value) {
    if (task.inbox) continue // ещё не разобрана — не наше дело
    groups[quadrantOf(task, urgentDays.value)].push(task)
  }
  for (const key of Object.keys(groups) as Quadrant[]) groups[key].sort(byDue)
  return groups
})

/**
 * Что рисуем в квадранте во время перетаскивания: ту же карточку, что висит
 * под пальцем, из списка убираем. Иначе она считалась бы собственным
 * соседом, и полоска «встанет сюда» показывала бы не то место.
 */
function rows(quadrant: Quadrant): Task[] {
  const list = byQuadrant.value[quadrant]
  return dragging.value ? list.filter((t) => t.id !== dragging.value!.id) : list
}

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

/**
 * Бросили карточку. Два разных случая в одном жесте:
 *
 * — в другой квадрант: меняем важность и срочность, заодно ставим позицию
 *   по месту, куда бросили;
 * — в свой же квадрант: это перестановка внутри блока, трогаем только
 *   позицию. Отменять её плашкой не предлагаем — вернуть перетаскиванием
 *   быстрее, чем прочитать предложение.
 */
async function drop(task: Task, quadrant: Quadrant, index: number) {
  const from = quadrantOf(task, urgentDays.value)
  if (from === quadrant) {
    await reorderTask(task, byQuadrant.value[quadrant], index)
    return
  }
  const before = {
    important: task.important,
    urgentManual: task.urgentManual,
    inbox: task.inbox,
    position: task.position,
  }
  const position = positionForDrop(task, byQuadrant.value[quadrant], index)
  await moveToQuadrant(task, quadrant, urgentDays.value, position)
  const title = QUADRANTS.find((q) => q.key === quadrant)?.title ?? ''
  offerUndo(`«${task.title}» → ${title}`, () => updateTask(task.id, before))
}

/** Выбор квадранта списком (короткий тап по ручке) — место не задаёт. */
async function move(task: Task, quadrant: Quadrant) {
  if (quadrantOf(task, urgentDays.value) === quadrant) return // не сдвинулась
  await drop(task, quadrant, byQuadrant.value[quadrant].length)
}

const { dragging, over, overIndex, point, startDrag } = useDragToQuadrant({
  onDrop: (task, quadrant, index) => void drop(task, quadrant, index),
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

      <!-- Фильтр показываем, только когда есть что фильтровать: пустая
           кнопка «В работе — 0» каждый день мозолила бы глаза -->
      <button
        v-if="doingCount || onlyDoing"
        type="button"
        @click="onlyDoing = !onlyDoing"
        class="self-start rounded-xl border px-3 py-2 text-xs flex items-center gap-1.5"
        :class="onlyDoing ? 'border-transparent text-doing' : 'border-line text-muted'"
        :style="onlyDoing ? { backgroundColor: 'color-mix(in srgb, var(--doing) 12%, transparent)' } : undefined"
      >
        <Play :size="13" :fill="onlyDoing ? 'currentColor' : 'none'" />
        {{ onlyDoing ? 'Только в работе' : `В работе — ${doingCount}` }}
      </button>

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

        <!-- Полоска «встанет сюда»: карточку из списка на время жеста
             убираем, вместо неё едет полоска — так видно место, а не только
             квадрант. Индексы те же, что считает useDragToQuadrant -->
        <template v-for="(task, i) in rows(q.key)" :key="task.id">
          <div
            v-if="over === q.key && overIndex === i"
            class="h-0.5 rounded-full"
            :style="{ backgroundColor: q.color }"
          />
          <TaskRow :task="task" movable @open="openTask" @grab="startDrag" />
        </template>
        <div
          v-if="over === q.key && overIndex >= rows(q.key).length && rows(q.key).length"
          class="h-0.5 rounded-full"
          :style="{ backgroundColor: q.color }"
        />

        <p v-if="!rows(q.key).length" class="text-xs text-muted px-1 py-1">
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
