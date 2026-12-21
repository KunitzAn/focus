<script setup lang="ts">
import { Inbox, Plus } from '@lucide/vue'
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import TaskRow from '../components/TaskRow.vue'
import TaskSheet from '../components/TaskSheet.vue'
import { isOverdue, todayLocalDate } from '../lib/date'
import { db, type Task } from '../lib/db'
import { addToInbox, alive, byDoneDesc, byDue, moveToToday } from '../lib/tasks'
import { useLiveQuery } from '../lib/useLiveQuery'

/**
 * Главный экран. Три блока сверху вниз: просрочено, на сегодня и важное без
 * даты. Третий — чтобы квадрант «Планировать» не выпадал из поля зрения:
 * без него делается только горящее, а важное-не-срочное копится молча
 * (README «Экраны»).
 */
const all = useLiveQuery<Task[]>(() => db.tasks.toArray(), [])
const open = computed(() => alive(all.value).filter((t) => !t.doneAt))

const today = todayLocalDate()

// Взятое в работу — над всем остальным: это то, что уже начато, и бросать
// его хуже, чем не начинать. Задачи отсюда не повторяются ниже, иначе одна
// и та же карточка висела бы на экране дважды.
const doing = computed(() => open.value.filter((t) => t.startedAt).sort(byDue))
const rest = computed(() => open.value.filter((t) => !t.startedAt))

const overdue = computed(() => rest.value.filter((t) => t.dueDate && isOverdue(t.dueDate)).sort(byDue))
const dueToday = computed(() => rest.value.filter((t) => t.dueDate === today).sort(byDue))
const importantNoDate = computed(() =>
  rest.value.filter((t) => t.important && !t.dueDate && !t.inbox).sort(byDue),
)
const inboxCount = computed(() => open.value.filter((t) => t.inbox).length)

// Сделанное сегодня: видно, что день не прошёл зря. Вчерашнее сюда не
// лезет — для истории будет Архив (этап 5).
const doneToday = computed(() =>
  alive(all.value)
    .filter((t) => t.doneAt && t.doneAt.slice(0, 10) === today)
    .sort(byDoneDesc),
)

const empty = computed(
  () =>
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
  <main class="min-h-dvh pb-24 px-4 pt-[env(safe-area-inset-top)] bg-bg">
    <div class="mx-auto max-w-md flex flex-col gap-4">
      <header class="pt-5 flex items-center gap-3">
        <h1 class="flex-1 text-2xl font-bold text-ink">Сегодня</h1>
        <button
          type="button"
          aria-label="Новая задача"
          @click="openNew"
          class="shrink-0 w-10 h-10 rounded-2xl grid place-items-center text-white bg-accent"
        >
          <Plus :size="20" />
        </button>
      </header>

      <input
        v-model="draft"
        type="text"
        placeholder="Кинуть мысль в инбокс"
        enterkeyhint="done"
        @keyup.enter="capture"
        class="rounded-2xl glass p-3 text-sm text-ink outline-none focus:ring-2 focus:ring-accent"
      />

      <RouterLink
        v-if="inboxCount"
        to="/matrix"
        class="glass rounded-2xl p-3 flex items-center gap-2 text-sm text-ink"
      >
        <Inbox :size="16" class="text-muted" />
        <span class="flex-1">В инбоксе: {{ inboxCount }}</span>
        <span class="text-xs text-accent">Разобрать</span>
      </RouterLink>

      <section v-if="doing.length" class="flex flex-col gap-2">
        <h2 class="text-xs font-semibold text-doing px-1">В работе</h2>
        <TaskRow v-for="task in doing" :key="task.id" :task="task" @open="openTask" />
        <p v-if="doing.length > DOING_LIMIT" class="text-xs text-muted px-1">
          Взято сразу {{ doing.length }}. Что-то из этого стоит отложить — закончится быстрее.
        </p>
      </section>

      <section v-if="overdue.length" class="flex flex-col gap-2">
        <h2 class="text-xs font-semibold text-do px-1">Просрочено</h2>
        <div v-for="task in overdue" :key="task.id" class="flex flex-col gap-1">
          <TaskRow :task="task" @open="openTask" />
          <button type="button" @click="moveToToday(task.id)" class="self-end text-xs text-muted px-2">
            Перенести на сегодня
          </button>
        </div>
      </section>

      <section v-if="dueToday.length" class="flex flex-col gap-2">
        <h2 class="text-xs font-semibold text-muted px-1">На сегодня</h2>
        <TaskRow v-for="task in dueToday" :key="task.id" :task="task" @open="openTask" />
      </section>

      <section v-if="importantNoDate.length" class="flex flex-col gap-2">
        <h2 class="text-xs font-semibold text-plan px-1">Важное без срока</h2>
        <TaskRow v-for="task in importantNoDate" :key="task.id" :task="task" @open="openTask" />
      </section>

      <p v-if="empty" class="text-sm text-muted text-center py-8">
        На сегодня ничего. Можно выдохнуть.
      </p>

      <details v-if="doneToday.length" class="glass rounded-2xl p-3">
        <summary class="text-sm text-muted cursor-pointer">Сделано сегодня — {{ doneToday.length }}</summary>
        <div class="flex flex-col gap-2 pt-3">
          <TaskRow v-for="task in doneToday" :key="task.id" :task="task" @open="openTask" />
        </div>
      </details>
    </div>

    <TaskSheet :open="sheetOpen" :task="editing" @close="sheetOpen = false" />
  </main>
</template>
