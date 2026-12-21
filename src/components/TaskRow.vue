<script setup lang="ts">
import { Check, GripVertical, Play, Square, Star } from '@lucide/vue'
import { computed } from 'vue'
import { isOverdue, relativeDayLabel } from '../lib/date'
import type { Task } from '../lib/db'
import { directionTitles } from '../lib/directions'
import { daysInWork, toggleDone, toggleImportant, toggleStarted } from '../lib/tasks'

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

// «В работе» показываем только у незакрытых: у сделанной задачи статус
// снимается при закрытии, но пришедшая со старого устройства строка может
// нести и то и другое.
const doing = computed(() => !props.task.doneAt && props.task.startedAt !== null)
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
</script>

<template>
  <!-- data-task-id: по нему перетаскивание понимает, между какими карточками
       палец (useDragToQuadrant.ts). Левая кромка цветом — «в работе»:
       видно в общем списке, не занимая ширины -->
  <div
    :data-task-id="task.id"
    class="glass rounded-2xl p-3 flex items-center gap-3 transition-opacity"
    :class="[dragging ? 'opacity-35' : '', doing ? 'border-l-[3px]' : '']"
    :style="doing ? { borderLeftColor: 'var(--doing)' } : undefined"
  >
    <button
      type="button"
      :aria-label="task.doneAt ? `Вернуть: ${task.title}` : `Выполнено: ${task.title}`"
      @click="toggleDone(task)"
      class="shrink-0 w-6 h-6 rounded-full grid place-items-center border"
      :class="task.doneAt ? 'border-transparent text-done' : 'border-line text-transparent'"
      :style="task.doneAt ? { backgroundColor: 'color-mix(in srgb, var(--done) 16%, transparent)' } : undefined"
    >
      <Check :size="14" />
    </button>

    <!-- Вся строка открывает форму: попадать пальцем в мелкий «карандаш» на
         телефоне неудобно, а отдельная кнопка «изменить» съела бы ширину -->
    <button type="button" class="flex-1 min-w-0 text-left" @click="emit('open', task)">
      <span class="block text-sm text-ink truncate" :class="task.doneAt ? 'line-through text-muted' : ''">
        {{ task.title }}
      </span>
      <span v-if="task.dueDate || direction || doing" class="flex items-center gap-1.5 text-xs">
        <span v-if="doing" class="text-doing shrink-0">{{ workLabel }}</span>
        <span v-if="doing && (task.dueDate || direction)" class="text-muted opacity-50">·</span>
        <span v-if="task.dueDate" :class="overdue ? 'text-do' : 'text-muted'">
          {{ relativeDayLabel(task.dueDate) }}
        </span>
        <span v-if="task.dueDate && direction" class="text-muted opacity-50">·</span>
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
      class="shrink-0 p-1 text-muted opacity-60 cursor-grab select-none touch-none [-webkit-touch-callout:none]"
    >
      <GripVertical :size="18" />
    </button>

    <!-- «Взялась» / «отложила». Прямо в строке, а не только в форме: статус
         ставится по десять раз на дню, ради него лезть в шторку незачем.
         У закрытых задач кнопки нет — там статус уже ничего не значит -->
    <button
      v-if="!task.doneAt"
      type="button"
      :aria-label="doing ? `Отложить: ${task.title}` : `Взяться: ${task.title}`"
      @click="toggleStarted(task)"
      class="shrink-0 p-1"
      :class="doing ? 'text-doing' : 'text-muted opacity-40'"
    >
      <component :is="doing ? Square : Play" :size="16" :fill="doing ? 'currentColor' : 'none'" />
    </button>

    <button
      type="button"
      :aria-label="task.important ? `Не важно: ${task.title}` : `Важно: ${task.title}`"
      @click="toggleImportant(task)"
      class="shrink-0 p-1"
      :class="task.important ? 'text-plan' : 'text-muted opacity-40'"
    >
      <Star :size="18" :fill="task.important ? 'currentColor' : 'none'" />
    </button>
  </div>
</template>
