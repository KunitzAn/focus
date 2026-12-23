<script setup lang="ts">
import { vAutoAnimate } from '@formkit/auto-animate/vue'
import { Inbox, Play, Plus, TriangleAlert } from '@lucide/vue'
import { computed, ref } from 'vue'
import QuadrantGrid from '../components/QuadrantGrid.vue'
import QuadrantPicker from '../components/QuadrantPicker.vue'
import TaskRow from '../components/TaskRow.vue'
import TaskSheet from '../components/TaskSheet.vue'
import { db, type Task } from '../lib/db'
import { taskToIdea } from '../lib/ideas'
import { urgentDays } from '../lib/settings'
import {
  alive,
  byDoneDesc,
  byDue,
  markReviewed,
  moveToQuadrant,
  orderForDrop,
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

async function toIdea(task: Task) {
  const undo = await taskToIdea(task)
  offerUndo(`«${task.title}» — в идеях`, undo)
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
 * Бросили карточку (или выбрали квадрант списком — тогда `index` null).
 *
 * — В свой же квадрант: перестановка внутри блока, трогаем только ручное
 *   место. Отменять её плашкой не предлагаем — вернуть перетаскиванием
 *   быстрее, чем прочитать предложение.
 * — В другой квадрант: меняем важность и срочность, а место — то, куда
 *   бросили. При выборе списком места нет: задача встаёт по сроку.
 *
 * Задача из инбокса ещё ни в каком квадранте не лежит, даже если по
 * важности и сроку ей «положен» именно этот. Иначе бросок туда считался бы
 * перестановкой, и она так и оставалась бы в инбоксе.
 */
async function drop(task: Task, quadrant: Quadrant, index: number | null) {
  const from = task.inbox ? null : quadrantOf(task, urgentDays.value)
  if (from === quadrant) {
    if (index !== null) await reorderTask(task, byQuadrant.value[quadrant], index)
    return
  }
  const before = {
    important: task.important,
    urgentManual: task.urgentManual,
    inbox: task.inbox,
    manualOrder: task.manualOrder ?? null,
  }
  const manualOrder = index === null ? null : orderForDrop(byQuadrant.value[quadrant], index)
  await moveToQuadrant(task, quadrant, urgentDays.value, manualOrder)
  const title = QUADRANTS.find((q) => q.key === quadrant)?.title ?? ''
  offerUndo(`«${task.title}» → ${title}`, () => updateTask(task.id, before))
}

const { dragging, over, overIndex, point, startDrag } = useDragToQuadrant({
  onDrop: (task, quadrant, index) => void drop(task, quadrant, index),
  onTap: (task) => (moving.value = task),
})

async function pick(quadrant: Quadrant) {
  const task = moving.value
  moving.value = null
  if (task) await drop(task, quadrant, null)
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

const counts = computed(
  () =>
    ({
      do: byQuadrant.value.do.length,
      plan: byQuadrant.value.plan.length,
      unload: byQuadrant.value.unload.length,
      someday: byQuadrant.value.someday.length,
    }) satisfies Record<Quadrant, number>,
)

/**
 * Тап по ячейке квадрата — прокрутка к её блоку. Квадрат отвечает на «где
 * перекос», блок — на «какие это задачи»; тап связывает одно с другим,
 * иначе до «Когда-нибудь» приходится листать весь экран.
 */
function scrollToQuadrant(quadrant: Quadrant) {
  const el = document.querySelector(`[data-zone="${quadrant}"]`)
  el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
</script>

<template>
  <main class="min-h-dvh pb-24 px-4 pt-[env(safe-area-inset-top)] bg-bg">
    <div class="mx-auto max-w-md flex flex-col gap-4">
      <header class="pt-5 flex items-center gap-3">
        <div class="flex-1 min-w-0">
          <h1 class="text-[1.75rem] font-bold tracking-tight text-ink leading-none">Матрица</h1>
          <p class="mt-1 text-xs text-muted">Квадрант считается сам — из важности и срока</p>
        </div>
        <button
          type="button"
          aria-label="Новая задача"
          @click="openNew"
          class="shrink-0 w-11 h-11 rounded-2xl grid place-items-center text-white bg-accent shadow-lg pressable"
          :style="{ boxShadow: '0 8px 20px -6px color-mix(in srgb, var(--accent) 60%, transparent)' }"
        >
          <Plus :size="20" :stroke-width="2.5" />
        </button>
      </header>

      <QuadrantGrid :counts="counts" :overload-at="DO_OVERLOAD" @pick="scrollToQuadrant" />

      <!-- Фильтр показываем, только когда есть что фильтровать: пустая
           кнопка «В работе — 0» каждый день мозолила бы глаза -->
      <button
        v-if="doingCount || onlyDoing"
        type="button"
        @click="onlyDoing = !onlyDoing"
        class="self-start rounded-full border px-3.5 py-2 text-xs font-medium flex items-center gap-1.5 tappable"
        :class="onlyDoing ? 'border-transparent text-doing' : 'border-line text-muted'"
        :style="onlyDoing ? { backgroundColor: 'color-mix(in srgb, var(--doing) 14%, transparent)' } : undefined"
      >
        <Play :size="12" fill="currentColor" />
        {{ onlyDoing ? 'Только в работе' : `В работе — ${doingCount}` }}
      </button>

      <section v-if="inbox.length" class="glass glow rounded-3xl p-3 flex flex-col gap-2" :style="{ '--glow': 'var(--indigo)' }">
        <h2 class="label-section text-ink flex items-center gap-2">
          <Inbox :size="15" class="text-indigo" />
          Разобрать
          <span class="rounded-full px-1.5 py-0.5 text-[0.625rem] bg-indigo/15 text-indigo">{{ inbox.length }}</span>
        </h2>
        <p class="text-xs text-muted leading-snug">
          Поставь срок или важность — задача встанет в свой квадрант сама. Или убери из инбокса, и она
          уйдёт в «Когда-нибудь». Не план, а просто мысль на потом — кидай в идеи.
        </p>
        <div v-for="task in inbox" :key="task.id" class="flex flex-col gap-1">
          <TaskRow
            :task="task"
            movable
            :dragging="dragging?.id === task.id"
            @open="openTask"
            @grab="startDrag"
          />
          <div class="self-end flex gap-2 text-[0.6875rem]">
            <button type="button" @click="toIdea(task)" class="text-idea font-medium px-2 py-0.5 tappable">В идеи</button>
            <button type="button" @click="reviewed(task)" class="text-muted px-2 py-0.5 tappable">Убрать из инбокса</button>
          </div>
        </div>
      </section>

      <!-- data-zone: по нему useDragToQuadrant находит зону под пальцем
           через elementFromPoint. min-h, чтобы в пустой квадрант было куда
           целиться -->
      <section
        v-for="q in QUADRANTS"
        :key="q.key"
        :data-zone="q.key"
        class="flex flex-col gap-2 rounded-3xl p-2 -mx-2 border-2 border-transparent transition-colors scroll-mt-3"
        :class="over === q.key ? 'border-dashed' : ''"
        :style="
          over === q.key
            ? { borderColor: q.color, backgroundColor: `color-mix(in srgb, ${q.color} 8%, transparent)` }
            : undefined
        "
      >
        <!-- Шапка блока: подпись капслоком и счётчик кружком в цвет
             квадранта. Крупный жирный заголовок спорил бы за внимание с
             самими задачами, а он тут только разделитель -->
        <header class="flex items-center gap-2 px-1">
          <h2 class="label-section" :style="{ color: q.color }">{{ q.title }}</h2>
          <span
            class="rounded-full px-1.5 py-0.5 text-[0.625rem] font-semibold"
            :style="{
              color: q.color,
              backgroundColor: `color-mix(in srgb, ${q.color} 14%, transparent)`,
            }"
          >
            {{ byQuadrant[q.key].length }}
          </span>
          <span class="flex-1" />
          <span class="text-[0.6875rem] text-muted opacity-70">{{ q.hint }}</span>
        </header>

        <p
          v-if="q.key === 'do' && byQuadrant.do.length > DO_OVERLOAD"
          class="rounded-2xl px-3 py-2 text-xs text-do flex items-center gap-2 leading-snug"
          :style="{ backgroundColor: 'color-mix(in srgb, var(--do) 10%, transparent)' }"
        >
          <TriangleAlert :size="15" class="shrink-0" />
          Это уже не план, а аврал. Что-то стоит перенести или отменить.
        </p>

        <!-- Полоска «встанет сюда»: карточку из списка на время жеста
             убираем, вместо неё едет полоска — так видно место, а не только
             квадрант. Индексы те же, что считает useDragToQuadrant -->
        <div v-auto-animate class="flex flex-col gap-2">
          <template v-for="(task, i) in rows(q.key)" :key="task.id">
            <div
              v-if="over === q.key && overIndex === i"
              class="h-1 rounded-full"
              :style="{ backgroundColor: q.color, boxShadow: `0 0 10px ${q.color}` }"
            />
            <TaskRow :task="task" movable @open="openTask" @grab="startDrag" />
          </template>
          <div
            v-if="over === q.key && overIndex >= rows(q.key).length && rows(q.key).length"
            class="h-1 rounded-full"
            :style="{ backgroundColor: q.color, boxShadow: `0 0 10px ${q.color}` }"
          />

          <!-- Пустой квадрант — не ошибка, а норма (и цель для «Делать»).
               Поэтому пунктирная рамка-место, а не сухое «Пусто» -->
          <p
            v-if="!rows(q.key).length"
            class="rounded-2xl border border-dashed border-line px-3 py-4 text-center text-xs text-muted"
            :style="dragging ? { borderColor: q.color, color: q.color } : undefined"
          >
            {{ dragging ? 'Перетащи сюда' : 'Пусто' }}
          </p>
        </div>
      </section>

      <details v-if="done.length" class="glass rounded-3xl p-3">
        <summary class="label-section text-muted cursor-pointer select-none">Сделано — {{ done.length }}</summary>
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
      class="fixed z-50 pointer-events-none -translate-x-1/2 -translate-y-1/2 -rotate-2 max-w-[70vw] rounded-2xl bg-card-solid border border-line px-3.5 py-2.5 text-sm font-medium text-ink truncate"
      :style="{
        left: `${point.x}px`,
        top: `${point.y}px`,
        boxShadow: '0 16px 40px -8px rgb(40 35 80 / 0.45)',
      }"
    >
      {{ dragging.title }}
    </div>

    <QuadrantPicker :task="moving" :urgent-days="urgentDays" @pick="pick" @close="moving = null" />
    <TaskSheet :open="sheetOpen" :task="editing" @close="sheetOpen = false" />
  </main>
</template>
