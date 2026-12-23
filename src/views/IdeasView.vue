<script setup lang="ts">
import { vAutoAnimate } from '@formkit/auto-animate/vue'
import { ArrowRight, Plus } from '@lucide/vue'
import { computed, ref } from 'vue'
import IdeaSheet from '../components/IdeaSheet.vue'
import TaskSheet from '../components/TaskSheet.vue'
import { db, type Idea, type Task } from '../lib/db'
import { directionTitles } from '../lib/directions'
import { createIdea, splitIdeas } from '../lib/ideas'
import { useLiveQuery } from '../lib/useLiveQuery'

/**
 * Идеи: место, куда можно вернуться, когда появятся силы. Здесь нет ни
 * сроков, ни чекбоксов — единственный выход отсюда — «В планы»
 * (README «Идеи»).
 */
const ideas = useLiveQuery<Idea[]>(() => db.ideas.toArray(), [])
const tasks = useLiveQuery<Task[]>(() => db.tasks.toArray(), [])
const cards = computed(() => splitIdeas(ideas.value, tasks.value))

const draft = ref('')
async function capture() {
  const title = draft.value.trim()
  if (!title) return
  draft.value = '' // сразу: следующая мысль не должна дописаться к прошлой
  await createIdea(title)
}

// --- форма идеи ------------------------------------------------------------
const ideaOpen = ref(false)
const editing = ref<Idea | null>(null)
const editingTasks = computed(
  () => cards.value.planned.find((c) => c.idea.id === editing.value?.id)?.tasks ?? [],
)
function openIdea(idea: Idea) {
  editing.value = idea
  ideaOpen.value = true
}

// --- форма задачи: новая из идеи или уже заведённая ------------------------
const taskOpen = ref(false)
const task = ref<Task | null>(null)
const source = ref<Idea | null>(null)
function plan(idea: Idea) {
  task.value = null
  source.value = idea
  taskOpen.value = true
}
function openTask(t: Task) {
  ideaOpen.value = false
  source.value = null
  task.value = t
  taskOpen.value = true
}

function plannedLabel(list: Task[]): string {
  const done = list.filter((t) => t.doneAt).length
  if (done === list.length) return 'сделано'
  return list.length === 1 ? 'в планах' : `в планах · сделано ${done} из ${list.length}`
}
</script>

<template>
  <main class="min-h-dvh pb-24 px-4 pt-[env(safe-area-inset-top)] bg-bg">
    <div class="mx-auto max-w-md flex flex-col gap-4">
      <header class="pt-5">
        <h1 class="text-[1.75rem] font-bold tracking-tight text-ink leading-none">Идеи</h1>
        <p class="mt-1 text-xs text-muted">Не планы. Можно вернуться, когда захочется</p>
      </header>

      <div class="relative">
        <input
          v-model="draft"
          type="text"
          placeholder="Записать идею"
          enterkeyhint="done"
          @keyup.enter="capture"
          class="w-full rounded-2xl glass py-3 pl-4 pr-12 text-sm text-ink placeholder:text-muted outline-none focus:ring-2 focus:ring-accent"
        />
        <button
          v-if="draft.trim()"
          type="button"
          aria-label="Добавить идею"
          @click="capture"
          class="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-xl grid place-items-center text-white bg-accent tappable"
        >
          <Plus :size="17" :stroke-width="2.5" />
        </button>
      </div>

      <div v-auto-animate class="flex flex-col gap-2">
        <div
          v-for="{ idea } in cards.waiting"
          :key="idea.id"
          class="glass glow rounded-2xl pl-4 pr-2 py-2.5 flex items-center gap-2 pressable"
          style="--glow: var(--idea)"
        >
          <button type="button" class="flex-1 min-w-0 text-left py-0.5" @click="openIdea(idea)">
            <span class="block text-[0.9375rem] leading-snug text-ink line-clamp-2">{{ idea.title }}</span>
            <span v-if="idea.note" class="mt-0.5 block text-xs text-muted leading-snug line-clamp-2">{{ idea.note }}</span>
            <span
              v-if="idea.directionId && directionTitles[idea.directionId]"
              class="mt-0.5 block text-[0.6875rem] text-direction truncate"
            >
              {{ directionTitles[idea.directionId] }}
            </span>
          </button>
          <button
            type="button"
            :aria-label="`В планы: ${idea.title}`"
            @click="plan(idea)"
            class="shrink-0 rounded-full px-3 py-2 text-xs font-medium text-accent flex items-center gap-1 tappable"
            style="background-color: color-mix(in srgb, var(--accent) 12%, transparent)"
          >
            В планы
            <ArrowRight :size="13" :stroke-width="2.5" />
          </button>
        </div>
      </div>

      <p v-if="!cards.waiting.length" class="text-sm text-muted text-center py-8">
        {{ cards.planned.length ? 'Все идеи уже в планах.' : 'Пока пусто. Сюда — всё интересное, что не обязано случиться.' }}
      </p>

      <details v-if="cards.planned.length" class="glass rounded-3xl p-3">
        <summary class="label-section text-muted cursor-pointer select-none">
          Уже в планах — {{ cards.planned.length }}
        </summary>
        <div class="flex flex-col gap-1 pt-2">
          <button
            v-for="card in cards.planned"
            :key="card.idea.id"
            type="button"
            @click="openIdea(card.idea)"
            class="px-1 py-1.5 text-left tappable"
          >
            <span class="block text-sm text-ink truncate">{{ card.idea.title }}</span>
            <span class="block text-[0.6875rem] text-muted">{{ plannedLabel(card.tasks) }}</span>
          </button>
        </div>
      </details>
    </div>

    <IdeaSheet
      :open="ideaOpen"
      :idea="editing"
      :tasks="editingTasks"
      @close="ideaOpen = false"
      @plan="plan"
      @open-task="openTask"
    />
    <TaskSheet :open="taskOpen" :task="task" :idea="source" @close="taskOpen = false" />
  </main>
</template>
