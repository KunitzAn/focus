<script setup lang="ts">
import { computed } from 'vue'
import { db, type Direction } from '../lib/db'
import { aliveDirections, byDirectionPosition } from '../lib/directions'
import { useLiveQuery } from '../lib/useLiveQuery'

/** Выбор направления в формах задачи и идеи. '' — без направления. */
const model = defineModel<string>({ required: true })

// Архивные в выборе не показываем, но если уже привязано к архивному —
// показываем, иначе при сохранении связь молча потерялась бы.
const all = useLiveQuery<Direction[]>(() => db.directions.toArray(), [])
const directions = computed(() =>
  aliveDirections(all.value)
    .filter((d) => !d.archivedAt || d.id === model.value)
    .sort(byDirectionPosition),
)
</script>

<template>
  <div class="flex flex-col gap-2">
    <!-- Направление одно и необязательное — вместо тегов, которые
         расползаются (README «Направления») -->
    <span class="label-section text-muted px-1">Направление</span>
    <select
      v-model="model"
      aria-label="Направление"
      class="rounded-2xl bg-card-solid/60 border border-line p-3 text-sm text-ink outline-none focus:ring-2 focus:ring-accent"
    >
      <option value="">Без направления</option>
      <option v-for="d in directions" :key="d.id" :value="d.id">
        {{ d.title }}{{ d.archivedAt ? ' (в архиве)' : '' }}
      </option>
    </select>
  </div>
</template>
