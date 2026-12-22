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
        <h1 class="flex-1 text-[1.75rem] font-bold tracking-tight text-ink">Направления</h1>
        <button
          type="button"
          aria-label="Новое направление"
          @click="openNew"
          class="shrink-0 w-11 h-11 rounded-2xl grid place-items-center text-white bg-accent pressable"
          :style="{ boxShadow: '0 8px 20px -6px color-mix(in srgb, var(--accent) 60%, transparent)' }"
        >
          <Plus :size="20" :stroke-width="2.5" />
        </button>
      </header>

      <template v-if="active.length">
        <RouterLink
          v-for="card in active"
          :key="card.direction.id"
          :to="`/directions/${card.direction.id}`"
          class="glass rounded-3xl p-4 flex flex-col gap-2 glow pressable"
          style="--glow: var(--direction)"
        >
          <div class="flex items-start gap-2">
            <h2 class="flex-1 min-w-0 text-[1.0625rem] font-semibold leading-snug text-ink">
              {{ card.direction.title }}
            </h2>
            <span
              class="shrink-0 rounded-full px-2 py-0.5 text-[0.625rem] font-semibold text-direction"
              style="background-color: color-mix(in srgb, var(--direction) 13%, transparent)"
            >
              {{ HORIZON_LABEL[card.direction.horizon] }}
            </span>
          </div>

          <p v-if="card.direction.note" class="text-xs text-muted leading-snug line-clamp-2">
            {{ card.direction.note }}
          </p>

          <!-- Полоска: сколько из всех задач направления уже закрыто. Не
               цель «добить до 100%» — в направление всё время добавляется
               новое, — а просто видно, что по нему вообще что-то делается -->
          <div v-if="card.stats.open + card.stats.done" class="flex items-center gap-2.5">
            <div class="flex-1 h-1.5 rounded-full overflow-hidden bg-line">
              <div
                class="h-full rounded-full"
                :style="{
                  width: `${Math.round((card.stats.done / (card.stats.open + card.stats.done)) * 100)}%`,
                  backgroundColor: 'var(--direction)',
                }"
              />
            </div>
            <span class="text-[0.6875rem] text-muted shrink-0">
              {{ card.stats.done }} из {{ card.stats.open + card.stats.done }}
            </span>
          </div>

          <!-- То, ради чего всё: не «сколько задач», а «давно ли по этой
               цели вообще что-то двигалось» -->
          <p
            v-if="card.stats.stale"
            class="self-start rounded-full px-2.5 py-1 text-[0.6875rem] font-medium text-unload flex items-center gap-1.5"
            style="background-color: color-mix(in srgb, var(--unload) 13%, transparent)"
          >
            <Sprout :size="13" />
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
