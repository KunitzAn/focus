<script setup lang="ts">
import { Clock, Lightbulb, Star, Trash2, X } from '@lucide/vue'
import { ref, watch } from 'vue'
import { shiftDate, todayLocalDate } from '../lib/date'
import type { Idea, Task } from '../lib/db'
import { taskToIdea } from '../lib/ideas'
import { createTask, deleteTask, updateTask } from '../lib/tasks'
import { offerUndo } from '../lib/undo'
import DirectionSelect from './DirectionSelect.vue'

/**
 * Форма задачи — шторка снизу. Одна и та же для создания и правки: поля
 * те же, разница только в заголовке и в кнопке удаления.
 *
 * Правка сохраняется по «Готово», а не на каждое нажатие клавиши: иначе
 * каждая буква — это запись в IndexedDB, `dirty` и дёрганый синк.
 */
const props = withDefaults(
  defineProps<{
    task: Task | null
    open: boolean
    /** Экран направления создаёт задачи сразу в нём. */
    defaultDirectionId?: string | null
    /** Новая задача из идеи: берём её текст и запоминаем связь. */
    idea?: Idea | null
  }>(),
  { defaultDirectionId: null, idea: null },
)
const emit = defineEmits<{ close: [] }>()

const title = ref('')
const note = ref('')
const dueDate = ref('')
/** HH:MM или '' — дело на весь день. Без даты смысла не имеет. */
const dueTime = ref('')
const important = ref(false)
/** '' — считать из срока; 'yes'/'no' — ручной перебив (urgentManual). */
const urgency = ref<'' | 'yes' | 'no'>('')
/** '' — без направления. */
const directionId = ref('')

const URGENCY_OPTIONS = [
  { value: '', label: 'По сроку' },
  { value: 'yes', label: 'Горит' },
  { value: 'no', label: 'Не горит' },
] as const

watch(
  () => [props.open, props.task] as const,
  ([open, task]) => {
    if (!open) return
    title.value = (task ?? props.idea)?.title ?? ''
    note.value = (task ?? props.idea)?.note ?? ''
    dueDate.value = task?.dueDate ?? ''
    dueTime.value = task?.dueTime ?? ''
    important.value = task?.important ?? false
    urgency.value = task?.urgentManual === null || task?.urgentManual === undefined ? '' : task.urgentManual ? 'yes' : 'no'
    directionId.value = task ? (task.directionId ?? '') : (props.idea?.directionId ?? props.defaultDirectionId ?? '')
  },
  { immediate: true },
)

const QUICK_DATES = [
  { label: 'Сегодня', value: () => todayLocalDate() },
  { label: 'Завтра', value: () => shiftDate(todayLocalDate(), 1) },
  { label: 'Через неделю', value: () => shiftDate(todayLocalDate(), 7) },
]

async function save() {
  const t = title.value.trim()
  if (!t) return
  const fields = {
    title: t,
    note: note.value.trim() || null,
    dueDate: dueDate.value || null,
    dueTime: (dueDate.value && dueTime.value) || null,
    important: important.value,
    urgentManual: urgency.value === '' ? null : urgency.value === 'yes',
    directionId: directionId.value || null,
  }
  if (props.task) {
    // Разобранной задача становится в момент правки: если её открыли из
    // инбокса и выставили дату и важность — разбор и есть.
    // Сменили срок или время — ручное место сбрасываем: задача встаёт по новой дате
    // (README «Порядок задач»).
    const dateChanged =
      fields.dueDate !== props.task.dueDate || fields.dueTime !== (props.task.dueTime ?? null)
    await updateTask(props.task.id, { ...fields, inbox: false, ...(dateChanged ? { manualOrder: null, todayOrder: null } : {}) })
  } else {
    const idea = props.idea
    const id = await createTask({ ...fields, ideaId: idea?.id ?? null })
    if (idea) offerUndo(`«${t}» — в планах`, () => deleteTask(id))
  }
  emit('close')
}

/**
 * Не план, а идея: берём то, что сейчас в полях, — правки, сделанные перед
 * нажатием, не должны пропасть.
 */
async function toIdea() {
  const task = props.task
  const t = title.value.trim()
  if (!task || !t) return
  const undo = await taskToIdea(task, {
    title: t,
    note: note.value.trim() || null,
    directionId: directionId.value || null,
  })
  emit('close')
  offerUndo(`«${t}» — в идеях`, undo)
}

/**
 * Без диалога «точно удалить?»: удаление мягкое (ставится `deletedAt`),
 * и вернуть строку плашкой проще и быстрее, чем каждый раз подтверждать.
 */
async function remove() {
  const task = props.task
  if (!task) return
  await deleteTask(task.id)
  emit('close')
  offerUndo(`«${task.title}» удалена`, () => updateTask(task.id, { deletedAt: null }))
}
</script>

<template>
  <!-- Подложка: тап мимо шторки закрывает. Без сохранения — правки в полях
       не трогали базу, терять нечего -->
  <Transition name="fade">
    <div v-if="open" class="fixed inset-0 z-40 bg-black/40 backdrop-blur-[2px]" @click="emit('close')" />
  </Transition>

  <Transition name="sheet">
  <div
    v-if="open"
    class="fixed inset-x-0 bottom-0 z-50 rounded-t-3xl glass p-4 pb-[max(1rem,env(safe-area-inset-bottom))] flex flex-col gap-3 max-h-[85dvh] overflow-y-auto"
  >
    <!-- «Язычок»: знакомый с iOS знак, что это шторка и её можно закрыть -->
    <div class="mx-auto -mt-1.5 mb-0.5 h-1 w-9 shrink-0 rounded-full bg-muted/30" />
    <header class="flex items-center gap-2">
      <h2 class="flex-1 text-base font-semibold text-ink">{{ task ? 'Задача' : 'Новая задача' }}</h2>
      <button v-if="task" type="button" aria-label="Удалить" @click="remove" class="p-2 text-muted">
        <Trash2 :size="18" />
      </button>
      <button type="button" aria-label="Закрыть" @click="emit('close')" class="p-2 text-muted">
        <X :size="18" />
      </button>
    </header>

    <input
      v-model="title"
      type="text"
      placeholder="Что сделать?"
      class="rounded-2xl bg-card-solid/60 border border-line p-3.5 text-base font-medium text-ink outline-none focus:ring-2 focus:ring-accent"
    />

    <textarea
      v-model="note"
      rows="3"
      placeholder="Заметка"
      class="rounded-2xl bg-card-solid/60 border border-line p-3 text-sm text-ink outline-none focus:ring-2 focus:ring-accent resize-none shrink-0"
    />

    <button
      type="button"
      @click="important = !important"
      class="rounded-2xl border p-3 flex items-center gap-2 text-sm font-medium pressable"
      :class="important ? 'border-transparent text-plan' : 'border-line text-muted'"
      :style="important ? { backgroundColor: 'color-mix(in srgb, var(--plan) 12%, transparent)' } : undefined"
    >
      <Star :size="18" :fill="important ? 'currentColor' : 'none'" />
      {{ important ? 'Важная' : 'Не важная' }}
    </button>

    <div class="flex flex-col gap-2">
      <!-- Срок, а не «срочность»: срочность приложение считает само из этой
           даты, вручную её тут не ставят (README «Срочность считается сама») -->
      <span class="label-section text-muted px-1">Срок</span>
      <div class="flex flex-wrap gap-2">
        <button
          v-for="quick in QUICK_DATES"
          :key="quick.label"
          type="button"
          @click="dueDate = quick.value()"
          class="rounded-full border border-line px-3.5 py-2 text-xs font-medium tappable"
          :class="dueDate === quick.value() ? 'text-accent' : 'text-muted'"
          :style="dueDate === quick.value() ? { backgroundColor: 'color-mix(in srgb, var(--accent) 12%, transparent)' } : undefined"
        >
          {{ quick.label }}
        </button>
        <button
          v-if="dueDate"
          type="button"
          @click="dueDate = ''"
          class="rounded-full border border-dashed border-line px-3.5 py-2 text-xs text-muted tappable"
        >
          Без срока
        </button>
      </div>
      <input
        v-model="dueDate"
        type="date"
        class="rounded-2xl bg-card-solid/60 border border-line p-3 text-sm text-ink outline-none focus:ring-2 focus:ring-accent"
      />
      <!-- Подпись обязательна: пустое поле времени на iOS — просто пустой
           прямоугольник, без «--:--» -->
      <div
        v-if="dueDate"
        class="rounded-2xl bg-card-solid/60 border border-line pl-3 pr-1.5 flex items-center gap-2 text-sm focus-within:ring-2 focus-within:ring-accent"
      >
        <Clock :size="16" class="shrink-0" :class="dueTime ? 'text-indigo' : 'text-muted'" />
        <label for="task-due-time" class="flex-1 py-3" :class="dueTime ? 'text-ink' : 'text-muted'">Время начала</label>
        <input
          id="task-due-time"
          v-model="dueTime"
          type="time"
          class="min-w-24 py-3 bg-transparent text-right font-semibold text-ink outline-none"
        />
        <button v-if="dueTime" type="button" aria-label="Убрать время" @click="dueTime = ''" class="p-1.5 text-muted tappable">
          <X :size="16" />
        </button>
      </div>
    </div>

    <DirectionSelect v-model="directionId" />

    <div class="flex flex-col gap-2">
      <span class="label-section text-muted px-1">Срочность</span>
      <div class="flex gap-2">
        <button
          v-for="opt in URGENCY_OPTIONS"
          :key="opt.value"
          type="button"
          @click="urgency = opt.value"
          class="flex-1 rounded-full border px-3 py-2 text-xs font-medium tappable"
          :class="urgency === opt.value ? 'border-transparent text-accent' : 'border-line text-muted'"
          :style="urgency === opt.value ? { backgroundColor: 'color-mix(in srgb, var(--accent) 12%, transparent)' } : undefined"
        >
          {{ opt.label }}
        </button>
      </div>
      <!-- «По сроку» — нормальное состояние: срочность пересчитывается
           каждый день сама. Две другие кнопки — для «срока нет, а горит» и
           наоборот -->
      <p class="text-[11px] text-muted leading-tight">
        Обычно оставляй «по сроку»: тогда задача становится срочной сама, когда срок подходит.
      </p>
    </div>

    <button
      type="button"
      :disabled="!title.trim()"
      @click="save"
      class="mt-1 rounded-2xl py-3.5 text-white font-semibold bg-accent disabled:opacity-40 pressable"
      :style="{ boxShadow: '0 10px 24px -8px color-mix(in srgb, var(--accent) 65%, transparent)' }"
    >
      Готово
    </button>

    <!-- У сделанной кнопки нет: она уже не идея -->
    <button
      v-if="task && !task.doneAt"
      type="button"
      :disabled="!title.trim()"
      @click="toIdea"
      class="self-center px-4 py-2 text-sm font-medium text-idea flex items-center gap-1.5 disabled:opacity-40 tappable"
    >
      <Lightbulb :size="16" />
      Убрать в идеи
    </button>
  </div>
  </Transition>
</template>
