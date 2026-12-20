<script setup lang="ts">
import { Plus } from '@lucide/vue'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import TaskRow from '../components/TaskRow.vue'
import TaskSheet from '../components/TaskSheet.vue'
import { db, type Task } from '../lib/db'
import { alive, byDoneDesc, byPosition, markReviewed, updateTask } from '../lib/tasks'
import { offerUndo } from '../lib/undo'
import { useLiveQuery } from '../lib/useLiveQuery'

type Filter = 'inbox' | 'open' | 'nodate' | 'done'

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'inbox', label: 'Разобрать' },
  { key: 'open', label: 'Все' },
  { key: 'nodate', label: 'Без срока' },
  { key: 'done', label: 'Сделано' },
]

const route = useRoute()
const router = useRouter()

// Фильтр живёт в адресе, а не только в памяти: «Сегодня» ссылается сюда
// сразу на инбокс, и возврат по «назад» должен вернуть тот же список.
const filter = ref<Filter>(readFilter())

function readFilter(): Filter {
  const q = route.query.filter
  return FILTERS.some((f) => f.key === q) ? (q as Filter) : 'open'
}

watch(() => route.query.filter, () => (filter.value = readFilter()))

function setFilter(key: Filter) {
  filter.value = key
  void router.replace({ query: key === 'open' ? {} : { filter: key } })
}

const all = useLiveQuery<Task[]>(() => db.tasks.toArray(), [])

const tasks = computed(() => {
  const live = alive(all.value)
  switch (filter.value) {
    case 'inbox':
      return live.filter((t) => t.inbox && !t.doneAt).sort(byPosition)
    case 'nodate':
      return live.filter((t) => !t.dueDate && !t.doneAt).sort(byPosition)
    case 'done':
      return live.filter((t) => t.doneAt).sort(byDoneDesc)
    default:
      return live.filter((t) => !t.doneAt).sort(byPosition)
  }
})

const EMPTY_TEXT: Record<Filter, string> = {
  inbox: 'Инбокс разобран.',
  open: 'Задач нет.',
  nodate: 'Всё со сроками.',
  done: 'Пока ничего не сделано.',
}

/**
 * Убрать из инбокса — значит «решение принято, пусть лежит в общем
 * списке». Строка после этого исчезает из «Разобрать», поэтому обязательно
 * с плашкой: иначе непонятно, куда она делась и как вернуть.
 */
async function reviewed(task: Task) {
  await markReviewed(task.id)
  offerUndo(`«${task.title}» — в списке «Все»`, () => updateTask(task.id, { inbox: true }))
}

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
        <h1 class="flex-1 text-2xl font-bold text-ink">Задачи</h1>
        <button
          type="button"
          aria-label="Новая задача"
          @click="openNew"
          class="shrink-0 w-10 h-10 rounded-2xl grid place-items-center text-white bg-accent"
        >
          <Plus :size="20" />
        </button>
      </header>

      <!-- Прокручиваемая полоса, а не выпадающий список: четыре варианта
           помещаются, и видно, какой выбран, без лишнего тапа -->
      <div class="flex gap-2 overflow-x-auto -mx-1 px-1 pb-1">
        <button
          v-for="f in FILTERS"
          :key="f.key"
          type="button"
          @click="setFilter(f.key)"
          class="shrink-0 rounded-xl px-3 py-2 text-xs border"
          :class="filter === f.key ? 'border-transparent text-accent' : 'border-line text-muted'"
          :style="filter === f.key ? { backgroundColor: 'color-mix(in srgb, var(--accent) 12%, transparent)' } : undefined"
        >
          {{ f.label }}
        </button>
      </div>

      <p v-if="filter === 'inbox' && tasks.length" class="text-xs text-muted px-1">
        Что с этим делать? Поставь срок или важность — задача уйдёт отсюда сама. Или просто убери из
        инбокса: она останется в списке «Все».
      </p>

      <div v-if="tasks.length" class="flex flex-col gap-2">
        <div v-for="task in tasks" :key="task.id" class="flex flex-col gap-1">
          <TaskRow :task="task" @open="openTask" />
          <button
            v-if="filter === 'inbox'"
            type="button"
            @click="reviewed(task)"
            class="self-end text-xs text-muted px-2"
          >
            Убрать из инбокса
          </button>
        </div>
      </div>
      <p v-else class="text-sm text-muted text-center py-8">{{ EMPTY_TEXT[filter] }}</p>
    </div>

    <TaskSheet :open="sheetOpen" :task="editing" @close="sheetOpen = false" />
  </main>
</template>
