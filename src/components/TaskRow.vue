<script setup lang="ts">
import { Clock, GripVertical, Pause, Play } from '@lucide/vue'
import { computed, ref, watch } from 'vue'
import { isClosing } from '../lib/closing'
import { isOverdue, relativeDayLabel } from '../lib/date'
import type { Task } from '../lib/db'
import { directionTitles } from '../lib/directions'
import { urgentDays } from '../lib/settings'
import { daysInWork, isTimed, toggleDone, toggleImportant, toggleStarted } from '../lib/tasks'
import { QUADRANTS, quadrantOf } from '../lib/urgency'
import DoneCheck from './motion/DoneCheck.vue'
import StarToggle from './motion/StarToggle.vue'

const props = withDefaults(defineProps<{ task: Task; movable?: boolean; dragging?: boolean }>(), {
  movable: false,
  dragging: false,
})
const emit = defineEmits<{ open: [task: Task]; grab: [task: Task, event: PointerEvent] }>()

const overdue = computed(() => !props.task.doneAt && props.task.dueDate !== null && isOverdue(props.task.dueDate))

// Направление могло быть удалено — тогда подписи просто нет, а связь в
// задаче остаётся (вдруг направление вернут из удалённых).
const direction = computed(() =>
  props.task.directionId ? (directionTitles.value[props.task.directionId] ?? null) : null,
)

/**
 * Цвет кромки — цвет квадранта этой задачи. Нужен не на матрице (там он и
 * так ясен из блока), а на «Сегодня» и на экране направления: там задачи
 * сгруппированы по датам, и иначе важное от неважного не отличить.
 * У закрытых кромки нет: разбирать их по важности уже незачем.
 */
const edgeColor = computed(() => {
  if (props.task.doneAt || props.task.inbox) return null
  const key = quadrantOf(props.task, urgentDays.value)
  return QUADRANTS.find((q) => q.key === key)?.color ?? null
})

// Дело на конкретное время выделяем: его, в отличие от прочих, не подвинешь.
const timed = computed(() => isTimed(props.task))

// «В работе» показываем только у незакрытых: у сделанной задачи статус
// снимается при закрытии, но пришедшая со старого устройства строка может
// нести и то и другое.
const doing = computed(() => !props.task.doneAt && props.task.startedAt !== null)
// Подпись держим, пока закрытая строка ещё на месте: иначе у задачи без
// срока пропала бы вся вторая строчка, и список дёрнулся бы под пальцем.
const showWork = computed(() => props.task.startedAt !== null && (!props.task.doneAt || isClosing(props.task.id)))
const workLabel = computed(() => {
  if (!props.task.startedAt) return ''
  const days = daysInWork(props.task.startedAt)
  if (days === 0) return 'в работе'
  if (days === 1) return 'в работе день'
  // 2–4 дня — «дня», дальше «дней»; 12–14 — исключение («дней»).
  const tail = days % 10
  const teen = days % 100 >= 12 && days % 100 <= 14
  const word = !teen && tail >= 2 && tail <= 4 ? 'дня' : 'дней'
  return `в работе ${days} ${word}`
})

/**
 * Взялась — по карточке один раз пробегает луч. На «Сегодня» задача при
 * этом переезжает в другой блок, то есть строка рождается заново, поэтому
 * смотрим и на свежесть `startedAt`, а не только на смену статуса.
 */
const JUST_STARTED_MS = 1500
const beam = ref(doing.value && Date.now() - Date.parse(props.task.startedAt!) < JUST_STARTED_MS ? 1 : 0)
watch(doing, (now) => {
  if (now) beam.value++
})
</script>

<template>
  <!--
    data-task-id: по нему перетаскивание понимает, между какими карточками
    палец (useDragToQuadrant.ts).

    Два разных сигнала на карточке и два разных способа их показать:
    кромка слева — квадрант (постоянное свойство задачи), пятно в углу —
    «в работе» (временное состояние). Если бы оба красили кромку, они
    спорили бы за одно место и ни один не читался.
  -->
  <div
    :data-task-id="task.id"
    class="relative glass rounded-2xl pl-3.5 pr-2 py-2.5 flex items-center gap-2.5 pressable"
    :class="[dragging ? 'opacity-35' : '', doing ? 'glow-tr' : timed && !task.doneAt ? 'glow' : '', task.doneAt ? 'is-done' : '']"
    :style="{
      ...(edgeColor ? { '--edge': edgeColor } : {}),
      ...(doing ? { '--glow': 'var(--doing)' } : timed ? { '--glow': 'var(--indigo)' } : {}),
    }"
    :data-edge="edgeColor ? '' : undefined"
  >
    <span v-if="beam && doing" :key="beam" class="beam" aria-hidden="true" />

    <DoneCheck
      :done="Boolean(task.doneAt)"
      :label="task.doneAt ? `Вернуть: ${task.title}` : `Выполнено: ${task.title}`"
      @toggle="toggleDone(task)"
    />

    <!-- Вся строка открывает форму: попадать пальцем в мелкий «карандаш» на
         телефоне неудобно, а отдельная кнопка «изменить» съела бы ширину -->
    <button type="button" class="flex-1 min-w-0 text-left py-0.5" @click="emit('open', task)">
      <span class="block text-[0.9375rem] leading-snug text-ink truncate"><span class="title">{{ task.title }}</span></span>
      <span v-if="task.dueDate || direction || showWork" class="mt-0.5 flex items-center gap-1.5 text-[0.6875rem]">
        <span v-if="showWork" class="shrink-0 font-semibold text-doing">{{ workLabel }}</span>
        <span v-if="showWork && (task.dueDate || direction)" class="text-muted opacity-40">·</span>
        <span
          v-if="timed"
          class="shrink-0 rounded-full bg-indigo text-white font-bold text-xs leading-none pl-1.5 pr-2 py-1 flex items-center gap-1"
        >
          <Clock :size="11" :stroke-width="3" />
          {{ task.dueTime }}
        </span>
        <span v-if="task.dueDate" class="shrink-0" :class="overdue ? 'font-semibold text-do' : 'text-muted'">
          {{ relativeDayLabel(task.dueDate) }}
        </span>
        <span v-if="task.dueDate && direction" class="text-muted opacity-40">·</span>
        <span v-if="direction" class="truncate text-direction">{{ direction }}</span>
      </span>
    </button>

    <!-- Ручка перетаскивания. Тащим только за неё: иначе пришлось бы
         отличать «тащу» от «листаю», а долгое нажатие на iOS дерётся с
         системным «Скопировать». touch-action: none — чтобы жест по ручке
         не прокручивал страницу. Короткий тап по ней открывает выбор
         квадранта списком (useDragToQuadrant.ts). -->
    <button
      v-if="movable"
      type="button"
      :aria-label="`Переместить: ${task.title}`"
      @pointerdown="emit('grab', task, $event)"
      @contextmenu.prevent
      class="shrink-0 px-0.5 py-1 text-muted opacity-40 cursor-grab select-none touch-none [-webkit-touch-callout:none]"
    >
      <GripVertical :size="17" />
    </button>

    <!-- «Взялась» / «отложила». Прямо в строке, а не только в форме: статус
         ставится по десять раз на дню, ради него лезть в шторку незачем.
         У закрытых задач кнопки нет — там статус уже ничего не значит -->
    <button
      v-if="!task.doneAt"
      type="button"
      :aria-label="doing ? `Отложить: ${task.title}` : `Взяться: ${task.title}`"
      @click="toggleStarted(task)"
      class="shrink-0 w-7 h-7 rounded-full grid place-items-center tappable"
      :class="doing ? 'text-doing' : 'text-muted'"
      :style="doing ? { backgroundColor: 'color-mix(in srgb, var(--doing) 14%, transparent)' } : undefined"
    >
      <!-- Обе иконки на месте, меняется только видимость: смена без рывка -->
      <Play :size="14" fill="currentColor" class="swap opacity-40" :class="doing ? 'swap-off' : ''" />
      <Pause :size="14" fill="currentColor" class="swap" :class="doing ? '' : 'swap-off'" />
    </button>

    <StarToggle
      :on="task.important"
      :label="task.important ? `Не важно: ${task.title}` : `Важно: ${task.title}`"
      @toggle="toggleImportant(task)"
    />
  </div>
</template>

<style scoped>
/* Кромка рисуется тенью, а не бордером: бордер сдвинул бы содержимое и
   сломал выравнивание карточек без квадранта (инбокс, закрытые). */
[data-edge] {
  box-shadow: inset 3px 0 0 var(--edge), var(--glass-shadow);
}

/* Зачёркивание — фоном, а не line-through: линию можно провести слева направо */
.title {
  background: linear-gradient(currentColor, currentColor) no-repeat 0 56% / 0% 1.5px;
  transition: background-size 0.16s ease, color 0.2s ease;
}
.is-done .title {
  color: var(--muted);
  background-size: 100% 1.5px;
  transition: background-size 0.36s var(--out) 0.12s, color 0.3s ease 0.12s;
}

.swap {
  grid-area: 1 / 1;
  transition: opacity 0.18s ease, transform 0.32s var(--spring);
}
.swap-off {
  opacity: 0;
  transform: scale(0.3) rotate(-50deg);
}

@property --beam {
  syntax: '<angle>';
  inherits: false;
  initial-value: 0deg;
}
.beam {
  position: absolute;
  inset: -1px;
  padding: 2px;
  border-radius: inherit;
  pointer-events: none;
  opacity: 0;
  background: conic-gradient(from var(--beam), transparent 62%, var(--doing) 88%, #fff 97%, transparent);
  -webkit-mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0);
  mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0);
  animation: beam 1.15s cubic-bezier(0.45, 0.05, 0.3, 1);
}
@keyframes beam {
  0% {
    --beam: 0deg;
    opacity: 0;
  }
  15%,
  75% {
    opacity: 1;
  }
  100% {
    --beam: 400deg;
    opacity: 0;
  }
}
</style>
