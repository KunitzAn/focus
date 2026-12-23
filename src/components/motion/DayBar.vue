<script setup lang="ts">
import { computed } from 'vue'
import RollingNumber from './RollingNumber.vue'

/** Полоска дня: градиент заставки открывается слева направо. */
const props = defineProps<{ done: number; total: number }>()
const part = computed(() => (props.total ? props.done / props.total : 0))
</script>

<template>
  <div class="flex items-center gap-3 px-1">
    <div class="track" :class="{ full: part === 1 }">
      <div class="fill" :style="{ clipPath: `inset(0 ${(1 - part) * 100}% 0 0 round 99px)` }" />
    </div>
    <span class="flex items-center gap-1 text-xs font-semibold text-muted">
      <RollingNumber :value="done" class="text-ink" /> из {{ total }}
    </span>
  </div>
</template>

<style scoped>
.track {
  position: relative;
  flex: 1;
  height: 8px;
  overflow: hidden;
  border-radius: 99px;
  background: var(--line);
}
.fill {
  position: absolute;
  inset: 0;
  background: linear-gradient(rgb(255 255 255 / 0.4), transparent 55%), var(--sun);
  transition: clip-path 0.7s var(--out);
}
.track::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(100deg, transparent 35%, rgb(255 255 255 / 0.85) 50%, transparent 65%);
  transform: translateX(-100%);
}
.full::after { animation: sweep 0.9s ease-in-out 0.45s; }
@keyframes sweep {
  to { transform: translateX(100%); }
}
</style>
