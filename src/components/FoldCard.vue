<script setup lang="ts">
import { ChevronRight } from '@lucide/vue'
import { useFold } from '../lib/folds'
import RollingNumber from './motion/RollingNumber.vue'

/**
 * Свёрнутая карточка-список: «Сделано сегодня». Не `<details>`: тот
 * раскрывается рывком. Содержимое рисуем только раскрытым — сделанных за
 * месяцы сотни, и держать их стекло на экране незачем.
 */
const props = defineProps<{ id: string; title: string; count: number }>()
const open = useFold(() => props.id)
</script>

<template>
  <section class="glass rounded-3xl p-3">
    <button
      type="button"
      :aria-expanded="open"
      @click="open = !open"
      class="w-full flex items-center gap-1.5 py-1 label-section text-muted"
    >
      <ChevronRight
        :size="14"
        :stroke-width="2.5"
        class="transition-transform duration-200"
        :class="open ? 'rotate-90' : ''"
      />
      {{ title }} ·
      <RollingNumber :value="count" />
    </button>
    <Transition name="fold">
      <div v-if="open" class="fold">
        <div>
          <div class="flex flex-col gap-2 pt-3"><slot /></div>
        </div>
      </div>
    </Transition>
  </section>
</template>
