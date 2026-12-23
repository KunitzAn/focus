<script setup lang="ts">
import { ArrowRight, Check, Circle, Trash2, X } from '@lucide/vue'
import { ref, watch } from 'vue'
import type { Idea, Task } from '../lib/db'
import { deleteIdea, updateIdea } from '../lib/ideas'
import { offerUndo } from '../lib/undo'
import DirectionSelect from './DirectionSelect.vue'

/** Правка идеи. Создаются идеи полем на экране, отдельной формы для этого нет. */
const props = defineProps<{ idea: Idea | null; tasks: Task[]; open: boolean }>()
const emit = defineEmits<{ close: []; plan: [idea: Idea]; openTask: [task: Task] }>()

const title = ref('')
const note = ref('')
const directionId = ref('')

watch(
  () => [props.open, props.idea] as const,
  ([open, idea]) => {
    if (!open || !idea) return
    title.value = idea.title
    note.value = idea.note ?? ''
    directionId.value = idea.directionId ?? ''
  },
  { immediate: true },
)

/** Сохраняет и отдаёт идею уже с правками; null — без названия нельзя. */
async function save(): Promise<Idea | null> {
  const t = title.value.trim()
  if (!props.idea || !t) return null
  const fields = { title: t, note: note.value.trim() || null, directionId: directionId.value || null }
  const saved = { ...props.idea, ...fields }
  await updateIdea(saved.id, fields)
  emit('close')
  return saved
}

async function plan() {
  const idea = await save()
  if (idea) emit('plan', idea)
}

async function remove() {
  const idea = props.idea
  if (!idea) return
  await deleteIdea(idea.id)
  emit('close')
  offerUndo(`«${idea.title}» удалена`, () => updateIdea(idea.id, { deletedAt: null }))
}
</script>

<template>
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
        <h2 class="flex-1 text-base font-semibold text-ink">Идея</h2>
        <button type="button" aria-label="Удалить" @click="remove" class="p-2 text-muted">
          <Trash2 :size="18" />
        </button>
        <button type="button" aria-label="Закрыть" @click="emit('close')" class="p-2 text-muted">
          <X :size="18" />
        </button>
      </header>

      <input
        v-model="title"
        type="text"
        placeholder="Что за идея?"
        class="rounded-2xl bg-card-solid/60 border border-line p-3.5 text-base font-medium text-ink outline-none focus:ring-2 focus:ring-accent"
      />

      <textarea
        v-model="note"
        rows="5"
        placeholder="Подробности, ссылки, зачем это"
        class="rounded-2xl bg-card-solid/60 border border-line p-3 text-sm text-ink outline-none focus:ring-2 focus:ring-accent resize-none shrink-0"
      />

      <DirectionSelect v-model="directionId" />

      <div v-if="tasks.length" class="flex flex-col gap-2">
        <span class="label-section text-muted px-1">Задачи из этой идеи</span>
        <button
          v-for="task in tasks"
          :key="task.id"
          type="button"
          @click="emit('openTask', task)"
          class="rounded-2xl border border-line p-3 flex items-center gap-2 text-left text-sm text-ink pressable"
        >
          <component :is="task.doneAt ? Check : Circle" :size="15" class="shrink-0" :class="task.doneAt ? 'text-done' : 'text-muted'" />
          <span class="flex-1 min-w-0 truncate" :class="task.doneAt ? 'line-through text-muted' : ''">{{ task.title }}</span>
        </button>
      </div>

      <div class="mt-1 flex gap-2">
        <button
          type="button"
          :disabled="!title.trim()"
          @click="plan"
          class="flex-1 rounded-2xl py-3.5 font-semibold text-accent flex items-center justify-center gap-1.5 disabled:opacity-40 pressable"
          style="background-color: color-mix(in srgb, var(--accent) 12%, transparent)"
        >
          {{ tasks.length ? 'Ещё задача' : 'В планы' }}
          <ArrowRight :size="17" />
        </button>
        <button
          type="button"
          :disabled="!title.trim()"
          @click="save"
          class="flex-1 rounded-2xl py-3.5 text-white font-semibold bg-accent disabled:opacity-40 pressable"
        >
          Готово
        </button>
      </div>
    </div>
  </Transition>
</template>
