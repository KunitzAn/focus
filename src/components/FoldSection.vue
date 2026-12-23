<script setup lang="ts">
import { ChevronRight } from '@lucide/vue'
import { useFold } from '../lib/folds'

/**
 * Блок «Сегодня», который сворачивается по заголовку: «Завтра», «Важное без
 * срока». Слот `aside` — подсказка в заголовке, пока блок свёрнут.
 */
const props = withDefaults(
  defineProps<{ id: string; title: string; count: number; openByDefault?: boolean; tone?: string }>(),
  { openByDefault: false, tone: 'text-muted' },
)
const open = useFold(() => props.id, props.openByDefault)
</script>

<template>
  <section class="flex flex-col gap-2">
    <button
      type="button"
      :aria-expanded="open"
      @click="open = !open"
      class="self-start flex items-center gap-1 px-1 label-section tappable"
      :class="tone"
    >
      <ChevronRight
        :size="14"
        :stroke-width="2.5"
        class="transition-transform duration-200"
        :class="open ? 'rotate-90' : ''"
      />
      {{ title }} · {{ count }}
      <slot v-if="!open" name="aside" />
    </button>
    <Transition name="fold">
      <div v-if="open" class="fold">
        <div>
          <div class="flex flex-col gap-2"><slot /></div>
        </div>
      </div>
    </Transition>
  </section>
</template>
