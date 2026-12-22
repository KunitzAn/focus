<script setup lang="ts">
import { Archive, Trash2, X } from '@lucide/vue'
import { ref, watch } from 'vue'
import type { Direction } from '../lib/db'
import { archiveDirection, createDirection, deleteDirection, updateDirection } from '../lib/directions'
import { offerUndo } from '../lib/undo'

const props = defineProps<{ direction: Direction | null; open: boolean }>()
const emit = defineEmits<{ close: [] }>()

const title = ref('')
const note = ref('')
const horizon = ref<Direction['horizon']>('year')

const HORIZONS = [
  { value: 'year', label: 'В этом году' },
  { value: 'someday', label: 'Когда-нибудь' },
] as const

watch(
  () => [props.open, props.direction] as const,
  ([open, direction]) => {
    if (!open) return
    title.value = direction?.title ?? ''
    note.value = direction?.note ?? ''
    horizon.value = direction?.horizon ?? 'year'
  },
  { immediate: true },
)

async function save() {
  const t = title.value.trim()
  if (!t) return
  const fields = { title: t, note: note.value.trim() || null, horizon: horizon.value }
  if (props.direction) await updateDirection(props.direction.id, fields)
  else await createDirection(fields)
  emit('close')
}

async function archive() {
  const direction = props.direction
  if (!direction) return
  const wasArchived = direction.archivedAt !== null
  await archiveDirection(direction.id, !wasArchived)
  emit('close')
  offerUndo(wasArchived ? `«${direction.title}» снова в списке` : `«${direction.title}» в архиве`, () =>
    archiveDirection(direction.id, wasArchived),
  )
}

async function remove() {
  const direction = props.direction
  if (!direction) return
  await deleteDirection(direction.id)
  emit('close')
  offerUndo(`«${direction.title}» удалено`, () => updateDirection(direction.id, { deletedAt: null }))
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
      <h2 class="flex-1 text-base font-semibold text-ink">
        {{ direction ? 'Направление' : 'Новое направление' }}
      </h2>
      <button
        v-if="direction"
        type="button"
        :aria-label="direction.archivedAt ? 'Вернуть из архива' : 'В архив'"
        @click="archive"
        class="p-2"
        :class="direction.archivedAt ? 'text-accent' : 'text-muted'"
      >
        <Archive :size="18" />
      </button>
      <button v-if="direction" type="button" aria-label="Удалить" @click="remove" class="p-2 text-muted">
        <Trash2 :size="18" />
      </button>
      <button type="button" aria-label="Закрыть" @click="emit('close')" class="p-2 text-muted">
        <X :size="18" />
      </button>
    </header>

    <input
      v-model="title"
      type="text"
      placeholder="Чего хочу?"
      class="rounded-2xl bg-card-solid/60 border border-line p-3 text-sm text-ink outline-none focus:ring-2 focus:ring-accent"
    />

    <textarea
      v-model="note"
      rows="3"
      placeholder="Зачем это мне, как выглядит результат"
      class="rounded-2xl bg-card-solid/60 border border-line p-3 text-sm text-ink outline-none focus:ring-2 focus:ring-accent resize-none"
    />

    <div class="flex flex-col gap-2">
      <!-- Не дедлайн, а горизонт: у направления срока быть не должно,
           иначе это просто большая задача (README «Идея») -->
      <span class="text-xs text-muted">Горизонт</span>
      <div class="flex gap-2">
        <button
          v-for="h in HORIZONS"
          :key="h.value"
          type="button"
          @click="horizon = h.value"
          class="flex-1 rounded-xl border px-3 py-2 text-xs"
          :class="horizon === h.value ? 'border-transparent text-accent' : 'border-line text-muted'"
          :style="horizon === h.value ? { backgroundColor: 'color-mix(in srgb, var(--accent) 12%, transparent)' } : undefined"
        >
          {{ h.label }}
        </button>
      </div>
    </div>

    <button
      type="button"
      :disabled="!title.trim()"
      @click="save"
      class="rounded-2xl py-3 text-white font-medium bg-accent disabled:opacity-40"
    >
      Готово
    </button>
  </div>
  </Transition>
</template>
