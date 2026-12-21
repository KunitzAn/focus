<script setup lang="ts">
import { Plus, Sprout } from '@lucide/vue'
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import DirectionSheet from '../components/DirectionSheet.vue'
import { db, type Direction, type Task } from '../lib/db'
import { aliveDirections, byDirectionPosition, directionStats, STALE_WEEKS } from '../lib/directions'
import { useLiveQuery } from '../lib/useLiveQuery'

/**
 * Направления — ответ на «одной матрицы мне мало». Матрица говорит, что
 * делать сейчас; здесь видно, ради чего, и какая цель давно стоит без
 * движения (README «Направления»).
 */
const directions = useLiveQuery<Direction[]>(() => db.directions.toArray(), [])
const tasks = useLiveQuery<Task[]>(() => db.tasks.toArray(), [])

const cards = computed(() =>
  aliveDirections(directions.value)
    .sort(byDirectionPosition)
    .map((direction) => ({
      direction,
      stats: directionStats(tasks.value.filter((t) => t.directionId === direction.id)),
    })),
)

const active = computed(() => cards.value.filter((c) => !c.direction.archivedAt))
const archived = computed(() => cards.value.filter((c) => c.direction.archivedAt))

/** Задачи без направления — чтобы было видно, что не привязано ни к чему. */
const looseCount = computed(
  () => tasks.value.filter((t) => !t.deletedAt && !t.doneAt && !t.directionId).length,
)

const sheetOpen = ref(false)
const editing = ref<Direction | null>(null)

function openNew() {
  editing.value = null
  sheetOpen.value = true
}

const HORIZON_LABEL: Record<Direction['horizon'], string> = {
  year: 'В этом году',
  someday: 'Когда-нибудь',
}
</script>

<template>
  <main class="min-h-dvh pb-24 px-4 pt-[env(safe-area-inset-top)] bg-bg">
    <div class="mx-auto max-w-md flex flex-col gap-4">
      <header class="pt-5 flex items-center gap-3">
        <h1 class="flex-1 text-2xl font-bold text-ink">Направления</h1>
        <button
          type="button"
          aria-label="Новое направление"
          @click="openNew"
          class="shrink-0 w-10 h-10 rounded-2xl grid place-items-center text-white bg-accent"
        >
          <Plus :size="20" />
        </button>
      </header>

      <template v-if="active.length">
        <RouterLink
          v-for="card in active"
          :key="card.direction.id"
          :to="`/directions/${card.direction.id}`"
          class="glass rounded-2xl p-4 flex flex-col gap-1.5 glow"
          style="--glow: var(--direction)"
        >
          <div class="flex items-baseline gap-2">
            <h2 class="flex-1 min-w-0 text-base font-semibold text-ink truncate">
              {{ card.direction.title }}
            </h2>
            <span class="text-[11px] text-muted shrink-0">{{ HORIZON_LABEL[card.direction.horizon] }}</span>
          </div>

          <p v-if="card.direction.note" class="text-xs text-muted line-clamp-2">{{ card.direction.note }}</p>

          <div class="flex items-center gap-3 text-xs text-muted">
            <span>В работе: {{ card.stats.open }}</span>
            <span>Сделано: {{ card.stats.done }}</span>
          </div>

          <!-- То, ради чего всё: не «сколько задач», а «давно ли по этой
               цели вообще что-то двигалось» -->
          <p v-if="card.stats.stale" class="text-xs text-unload flex items-center gap-1.5">
            <Sprout :size="14" />
            {{ card.stats.lastDoneAt ? `Ничего не закрыто больше ${STALE_WEEKS} недель` : 'Пока ничего не сделано' }}
          </p>
        </RouterLink>
      </template>

      <p v-else class="text-sm text-muted text-center py-8">
        Пока ни одного направления. Это те самые «выучить вьетнамский» и «разобраться с финансами» —
        то, ради чего вообще делаются задачи.
      </p>

      <RouterLink
        v-if="looseCount"
        to="/directions/none"
        class="glass rounded-2xl p-3 flex items-center gap-2 text-sm text-ink"
      >
        <span class="flex-1">Без направления</span>
        <span class="text-xs text-muted">{{ looseCount }}</span>
      </RouterLink>

      <details v-if="archived.length" class="glass rounded-2xl p-3">
        <summary class="text-sm text-muted cursor-pointer">В архиве — {{ archived.length }}</summary>
        <div class="flex flex-col gap-2 pt-3">
          <RouterLink
            v-for="card in archived"
            :key="card.direction.id"
            :to="`/directions/${card.direction.id}`"
            class="text-sm text-muted"
          >
            {{ card.direction.title }}
          </RouterLink>
        </div>
      </details>
    </div>

    <DirectionSheet :open="sheetOpen" :direction="editing" @close="sheetOpen = false" />
  </main>
</template>
