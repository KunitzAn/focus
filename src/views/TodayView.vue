<script setup lang="ts">
import autoAnimate, { type AnimationController } from '@formkit/auto-animate'
import { ArrowRight, ChevronRight, Clock, Inbox, Settings } from '@lucide/vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import FoldCard from '../components/FoldCard.vue'
import DayBar from '../components/motion/DayBar.vue'
import PlusOrb from '../components/motion/PlusOrb.vue'
import RollingNumber from '../components/motion/RollingNumber.vue'
import StickerBurst from '../components/motion/StickerBurst.vue'
import TaskRow from '../components/TaskRow.vue'
import TaskSheet from '../components/TaskSheet.vue'
import TodayBlock from '../components/TodayBlock.vue'
import { isOpen, lastSettled } from '../lib/closing'
import { capitalizeFirst, formatDateWithWeekday, isOverdue, shiftDate, todayLocalDate } from '../lib/date'
import type { Task } from '../lib/db'
import { addToInbox, alive, byDoneDesc, byTime, byToday, isTimed, reorderToday } from '../lib/tasks'
import { useDragToQuadrant } from '../lib/useDragToQuadrant'
import { tasksReady, useTasks } from '../lib/useTasks'
import { focusStickers } from '../welcome'

/**
 * Главный экран. Блоки сверху вниз: по времени, в работе, просрочено, на сегодня,
 * завтра (свёрнут) и важное без даты. Последний — чтобы квадрант «Планировать» не выпадал из поля зрения:
 * без него делается только горящее, а важное-не-срочное копится молча
 * (README «Экраны»).
 */
const all = useTasks()
const open = computed(() => alive(all.value).filter(isOpen))

const today = todayLocalDate()

// Дела на сегодня с назначенным часом — самый верх: день строится вокруг
// них. Взятое в работу отсюда не уезжает, иначе из расписания пропал бы час.
const isTimedToday = (t: Task) => isTimed(t) && t.dueDate === today
const timedToday = computed(() => open.value.filter(isTimedToday).sort(byTime))

// Взятое в работу — над всем остальным: это то, что уже начато, и бросать
// его хуже, чем не начинать. Задачи отсюда не повторяются ниже, иначе одна
// и та же карточка висела бы на экране дважды.
const doing = computed(() => open.value.filter((t) => t.startedAt && !isTimedToday(t)).sort(byToday))
const rest = computed(() => open.value.filter((t) => !t.startedAt))

const overdue = computed(() => rest.value.filter((t) => t.dueDate && isOverdue(t.dueDate)).sort(byToday))
const dueToday = computed(() => rest.value.filter((t) => t.dueDate === today && !isTimed(t)).sort(byToday))
// В пятницу «завтра» — это суббота, а планируешь обычно сразу выходные,
// поэтому блок захватывает оба дня и называется «Выходные».
const isFriday = new Date().getDay() === 5
const aheadDates = isFriday ? [shiftDate(today, 1), shiftDate(today, 2)] : [shiftDate(today, 1)]
const aheadLabel = isFriday ? 'Выходные' : 'Завтра'
const ahead = computed(() => rest.value.filter((t) => t.dueDate && aheadDates.includes(t.dueDate)))
const timedTomorrow = computed(() => ahead.value.filter(isTimed).sort(byTime))
const dueTomorrow = computed(() => ahead.value.filter((t) => !isTimed(t)).sort(byToday))
const importantNoDate = computed(() =>
  rest.value.filter((t) => t.important && !t.dueDate && !t.inbox).sort(byToday),
)
const inboxCount = computed(() => open.value.filter((t) => t.inbox).length)

// Сделанное сегодня: видно, что день не прошёл зря. Вчерашнее сюда не
// лезет — для истории будет Архив (этап 5).
const closedToday = computed(() =>
  alive(all.value)
    .filter((t) => t.doneAt && t.doneAt.slice(0, 10) === today)
    .sort(byDoneDesc),
)
// Только что закрытая ещё стоит на своём месте (closing.ts)
const doneToday = computed(() => closedToday.value.filter((t) => !isOpen(t)))

const empty = computed(
  () =>
    !timedToday.value.length &&
    !doing.value.length &&
    !overdue.value.length &&
    !dueToday.value.length &&
    !importantNoDate.value.length,
)

/**
 * Больше трёх дел «в работе» одновременно — это не работа, а метание.
 * Предупреждение тут по той же причине, по которой матрица сама считает
 * срочность: статус, который никто не снимает, через месяц перестаёт
 * что-либо значить.
 */
const DOING_LIMIT = 3

const todayLabel = computed(() => capitalizeFirst(formatDateWithWeekday(today)))

/**
 * Полоска прогресса дня: сделано из того, что на сегодня вообще было.
 * Считаем от задач этого экрана, а не от всей базы, — иначе «3 из 140»
 * никогда не сдвинется и будет только расстраивать.
 */
const dayTotal = computed(
  () =>
    doneToday.value.length +
    timedToday.value.length +
    doing.value.length +
    overdue.value.length +
    dueToday.value.length +
    importantNoDate.value.length,
)

/**
 * Закрыто последнее дело дня — вылетают стикеры с заставки. Дело дня — то,
 * что не ждёт: по времени, в работе, просрочено, на сегодня. «Важное без
 * срока» не в счёт: оно лежит всегда, и до праздника дело бы не дошло.
 */
const burst = ref<InstanceType<typeof StickerBurst>>()
watch(lastSettled, (task) => {
  const wasDue = task?.startedAt || (task?.dueDate && task.dueDate <= today)
  const left = timedToday.value.length + doing.value.length + overdue.value.length + dueToday.value.length
  if (wasDue && !left) burst.value?.fire(0.5, 0.55).catch(console.error)
})

/**
 * Блоки сдвигаются плавно, когда сосед появился или опустел. Включаем
 * только после первого ответа базы: иначе при запуске весь экран
 * проявлялся бы по частям.
 */
const column = ref<HTMLElement>()
let columnMotion: AnimationController | undefined
onMounted(() => {
  columnMotion = autoAnimate(column.value!, { duration: 260, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' })
  if (tasksReady.value) return
  columnMotion.disable()
  watch(tasksReady, async () => {
    await nextTick()
    setTimeout(() => columnMotion?.enable())
  }, { once: true })
})
onBeforeUnmount(() => columnMotion?.destroy?.())

/**
 * «Завтра» стоит сразу под «На сегодня», чтобы сроки шли подряд, но по
 * умолчанию свёрнут: экран про сегодня, а завтрашнее — подсмотреть, если
 * сегодняшнее кончилось. Раскрыт ли блок, телефон помнит: это настройка
 * вида, а не данные, поэтому localStorage, а не синк.
 */
const TOMORROW_OPEN_KEY = 'focus.today.tomorrowOpen'
function readTomorrowOpen(): boolean {
  try {
    return localStorage.getItem(TOMORROW_OPEN_KEY) === '1'
  } catch {
    return false
  }
}
const tomorrowOpen = ref(readTomorrowOpen())
function toggleTomorrow() {
  tomorrowOpen.value = !tomorrowOpen.value
  try {
    localStorage.setItem(TOMORROW_OPEN_KEY, tomorrowOpen.value ? '1' : '0')
  } catch {
    // приватный режим Safari: просто не запомним
  }
}

// --- захват ---------------------------------------------------------------
const draft = ref('')

async function capture() {
  const title = draft.value.trim()
  if (!title) return
  // Поле чистим сразу, не дожидаясь записи: мысль уже «сдана», и если
  // продолжать печатать следующую, она не должна дописаться к прошлой.
  draft.value = ''
  await addToInbox(title)
}

// --- перестановка ---------------------------------------------------------
type Zone = 'doing' | 'overdue' | 'today' | 'tomorrow' | 'important'
const zones = computed<Record<Zone, Task[]>>(() => ({
  doing: doing.value,
  overdue: overdue.value,
  today: dueToday.value,
  tomorrow: dueTomorrow.value,
  important: importantNoDate.value,
}))

/**
 * Только внутри своего блока: блок определяется сроком и статусом, и бросок
 * в чужой менял бы их незаметно. Для этого есть кнопки в строке и форма.
 */
const { dragging, over, overIndex, point, startDrag } = useDragToQuadrant<Zone>({
  accepts: (task, zone) => zones.value[zone].some((t) => t.id === task.id),
  onDrop: (task, zone, index) => void reorderToday(task, zones.value[zone], index),
  onTap: openTask,
})

// --- форма ----------------------------------------------------------------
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
  <main class="min-h-dvh pb-24 px-4 pt-[env(safe-area-inset-top)]">
    <div ref="column" class="mx-auto max-w-md flex flex-col gap-4">
      <header class="pt-5 flex items-center gap-3">
        <div class="flex-1 min-w-0">
          <p class="label-section text-muted">{{ todayLabel }}</p>
          <h1 class="mt-0.5 text-[1.75rem] font-bold tracking-tight text-ink leading-none">Сегодня</h1>
        </div>
        <RouterLink to="/settings" aria-label="Настройки" class="shrink-0 p-2 text-muted tappable">
          <Settings :size="20" />
        </RouterLink>
        <PlusOrb label="Новая задача" @click="openNew" />
      </header>

      <!-- Полоска дня. Показываем, только когда уже что-то закрыто: пустая
           полоска с утра — это упрёк, а не польза. Первый раз появляется,
           когда строка уже уехала: иначе список прыгнул бы под пальцем -->
      <DayBar v-if="doneToday.length" :done="closedToday.length" :total="dayTotal" />

      <!-- Захват мысли — первое поле на главном экране: чтобы записать, не
           нужно ничего открывать и ни во что целиться -->
      <div class="relative">
        <input
          v-model="draft"
          type="text"
          placeholder="Кинуть мысль в инбокс"
          enterkeyhint="done"
          @keyup.enter="capture"
          class="w-full rounded-2xl glass py-3 pl-4 pr-12 text-sm text-ink placeholder:text-muted outline-none focus:ring-2 focus:ring-accent"
        />
        <Transition name="send">
          <button
            v-if="draft.trim()"
            type="button"
            aria-label="В инбокс"
            @click="capture"
            class="absolute right-1.5 top-1/2 -mt-[18px] w-9 h-9 rounded-xl grid place-items-center text-white bg-accent"
          >
            <ArrowRight :size="17" :stroke-width="2.5" />
          </button>
        </Transition>
      </div>

      <RouterLink
        v-if="inboxCount"
        to="/matrix"
        class="glass rounded-2xl px-3.5 py-3 flex items-center gap-2.5 text-sm text-ink pressable"
      >
        <Inbox :size="16" class="text-indigo" />
        <span class="flex-1 flex items-center gap-1">В инбоксе: <RollingNumber :value="inboxCount" class="font-semibold" /></span>
        <span class="text-xs font-medium text-accent">Разобрать</span>
      </RouterLink>

      <section v-if="timedToday.length" class="flex flex-col gap-2">
        <h2 class="label-section text-indigo px-1">По времени</h2>
        <TaskRow v-for="task in timedToday" :key="task.id" :task="task" @open="openTask" />
      </section>

      <section v-if="doing.length" class="flex flex-col gap-2">
        <h2 class="label-section text-doing px-1">В работе</h2>
        <TodayBlock
          zone="doing"
          :tasks="doing"
          color="var(--doing)"
          :dragging="dragging"
          :over="over"
          :over-index="overIndex"
          @open="openTask"
          @grab="startDrag"
        />
        <p v-if="doing.length > DOING_LIMIT" class="text-xs text-muted px-1 leading-snug">
          Взято сразу {{ doing.length }}. Что-то из этого стоит отложить — закончится быстрее.
        </p>
      </section>

      <section v-if="overdue.length" class="flex flex-col gap-2">
        <h2 class="label-section text-do px-1">Просрочено</h2>
        <TodayBlock
          zone="overdue"
          :tasks="overdue"
          color="var(--do)"
          :dragging="dragging"
          :over="over"
          :over-index="overIndex"
          can-move-to-today
          @open="openTask"
          @grab="startDrag"
        />
      </section>

      <section v-if="dueToday.length" class="flex flex-col gap-2">
        <h2 class="label-section text-muted px-1">На сегодня</h2>
        <TodayBlock
          zone="today"
          :tasks="dueToday"
          color="var(--accent)"
          :dragging="dragging"
          :over="over"
          :over-index="overIndex"
          @open="openTask"
          @grab="startDrag"
        />
      </section>

      <div v-if="empty && tasksReady" class="glass rounded-3xl py-10 px-6 text-center">
        <p class="text-xl font-bold tracking-tight text-ink">
          {{ doneToday.length ? 'Всё на сегодня!' : 'На сегодня ничего' }}
        </p>
        <p class="mt-1 text-sm text-muted">Можно выдохнуть</p>
      </div>

      <section v-if="ahead.length" class="flex flex-col gap-2">
        <button
          type="button"
          :aria-expanded="tomorrowOpen"
          @click="toggleTomorrow"
          class="self-start flex items-center gap-1 px-1 label-section text-muted tappable"
        >
          <ChevronRight
            :size="14"
            :stroke-width="2.5"
            class="transition-transform duration-200"
            :class="tomorrowOpen ? 'rotate-90' : ''"
          />
          {{ aheadLabel }} · {{ ahead.length }}
          <!-- Свёрнутый блок не должен прятать запись на завтрашнее утро -->
          <span v-if="!tomorrowOpen && timedTomorrow.length" class="ml-1 flex items-center gap-1 text-indigo">
            <Clock :size="12" :stroke-width="2.5" />
            {{ timedTomorrow.map((t) => t.dueTime).join(', ') }}
          </span>
        </button>
        <Transition name="fold">
          <div v-if="tomorrowOpen" class="fold">
            <div>
              <div class="flex flex-col gap-2">
                <TaskRow v-for="task in timedTomorrow" :key="task.id" :task="task" @open="openTask" />
                <TodayBlock
                  v-if="dueTomorrow.length"
                  zone="tomorrow"
                  :tasks="dueTomorrow"
                  color="var(--accent)"
                  :dragging="dragging"
                  :over="over"
                  :over-index="overIndex"
                  can-move-to-today
                  @open="openTask"
                  @grab="startDrag"
                />
              </div>
            </div>
          </div>
        </Transition>
      </section>

      <section v-if="importantNoDate.length" class="flex flex-col gap-2">
        <h2 class="label-section text-plan px-1">Важное без срока</h2>
        <TodayBlock
          zone="important"
          :tasks="importantNoDate"
          color="var(--plan)"
          :dragging="dragging"
          :over="over"
          :over-index="overIndex"
          @open="openTask"
          @grab="startDrag"
        />
      </section>

      <FoldCard v-if="doneToday.length" title="Сделано сегодня" :count="doneToday.length">
        <TaskRow v-for="task in doneToday" :key="task.id" :task="task" @open="openTask" />
      </FoldCard>
    </div>

    <!-- «Призрак» под пальцем, как в матрице; pointer-events-none обязателен -->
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

    <StickerBurst ref="burst" :stickers="focusStickers" />
    <TaskSheet :open="sheetOpen" :task="editing" @close="sheetOpen = false" />
  </main>
</template>

<style scoped>
/* Стрелка «в инбокс» выскакивает, когда есть что отправить, и улетает с мыслью */
.send-enter-active {
  transition: transform 0.3s var(--spring), opacity 0.12s ease;
}
.send-leave-active {
  transition: transform 0.14s ease-in, opacity 0.14s ease;
}
.send-enter-from {
  transform: scale(0.4) rotate(-60deg);
  opacity: 0;
}
.send-leave-to {
  transform: translateX(14px) scale(0.6);
  opacity: 0;
}
</style>
