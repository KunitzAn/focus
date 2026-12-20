<script setup lang="ts">
import { Check, Plus } from '@lucide/vue'
import { computed, ref } from 'vue'
import { db, type Task } from '../lib/db'
import { addToInbox, alive, deleteTask, toggleDone } from '../lib/tasks'
import { useLiveQuery } from '../lib/useLiveQuery'

/**
 * Этап 0 + первый кусок этапа 1: инбокс. Поле захвата и список — этого
 * достаточно, чтобы проверить сквозь: запись в IndexedDB → dirty → push →
 * pull на втором устройстве. «Сегодня», матрица и направления — этапы 1–3,
 * см. README «План по этапам».
 */
const all = useLiveQuery<Task[]>(() => db.tasks.toArray(), [])
const tasks = computed(() =>
  alive(all.value)
    .filter((t) => !t.doneAt)
    .sort((a, b) => a.position - b.position),
)
const done = computed(() =>
  alive(all.value)
    .filter((t) => t.doneAt)
    .sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? '')),
)

const draft = ref('')

async function submit() {
  const title = draft.value.trim()
  if (!title) return
  // Поле чистим сразу, не дожидаясь записи: мысль уже «сдана», и если
  // продолжать печатать следующую, она не должна дописаться к прошлой.
  draft.value = ''
  await addToInbox(title)
}
</script>

<template>
  <main class="min-h-dvh pb-24 px-4 pt-[env(safe-area-inset-top)] bg-bg">
    <div class="mx-auto max-w-md flex flex-col gap-4">
      <header class="pt-5">
        <h1 class="text-2xl font-bold text-ink">Инбокс</h1>
        <p class="text-sm text-muted">Кинь мысль сюда — разберём потом.</p>
      </header>

      <div class="flex gap-2">
        <input
          v-model="draft"
          type="text"
          placeholder="Что сделать?"
          enterkeyhint="done"
          @keyup.enter="submit"
          class="flex-1 rounded-2xl glass p-3 text-sm text-ink outline-none focus:ring-2 focus:ring-accent"
        />
        <button
          type="button"
          :disabled="!draft.trim()"
          @click="submit"
          aria-label="Добавить"
          class="shrink-0 w-12 rounded-2xl grid place-items-center text-white bg-accent disabled:opacity-40"
        >
          <Plus :size="20" />
        </button>
      </div>

      <ul v-if="tasks.length" class="flex flex-col gap-2">
        <li
          v-for="task in tasks"
          :key="task.id"
          class="glass rounded-2xl p-3 flex items-center gap-3"
        >
          <button
            type="button"
            :aria-label="`Выполнено: ${task.title}`"
            @click="toggleDone(task)"
            class="shrink-0 w-6 h-6 rounded-full border border-line grid place-items-center text-transparent hover:text-muted"
          >
            <Check :size="14" />
          </button>
          <span class="flex-1 text-sm text-ink">{{ task.title }}</span>
          <button
            type="button"
            :aria-label="`Удалить: ${task.title}`"
            @click="deleteTask(task.id)"
            class="shrink-0 text-xs text-muted px-2 py-1"
          >
            Удалить
          </button>
        </li>
      </ul>
      <p v-else class="text-sm text-muted text-center py-8">Пусто. И это нормально.</p>

      <details v-if="done.length" class="glass rounded-2xl p-3">
        <summary class="text-sm text-muted cursor-pointer">Сделано — {{ done.length }}</summary>
        <ul class="flex flex-col gap-2 pt-3">
          <li v-for="task in done" :key="task.id" class="flex items-center gap-3">
            <button
              type="button"
              :aria-label="`Вернуть: ${task.title}`"
              @click="toggleDone(task)"
              class="shrink-0 w-6 h-6 rounded-full grid place-items-center text-done"
              :style="{ backgroundColor: 'color-mix(in srgb, var(--done) 16%, transparent)' }"
            >
              <Check :size="14" />
            </button>
            <span class="flex-1 text-sm text-muted line-through">{{ task.title }}</span>
          </li>
        </ul>
      </details>
    </div>
  </main>
</template>
