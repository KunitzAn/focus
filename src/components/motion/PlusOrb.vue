<script setup lang="ts">
import { Plus } from '@lucide/vue'

/** «+» как маленький стеклянный шар с заставки. */
defineProps<{ label: string }>()
</script>

<template>
  <button type="button" class="orb" :aria-label="label"><Plus :size="21" :stroke-width="2.6" /></button>
</template>

<style scoped>
.orb {
  position: relative;
  flex: none;
  width: 46px;
  height: 46px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: #fff;
  background:
    radial-gradient(60% 34% at 40% 14%, rgb(255 255 255 / 0.62), transparent 72%),
    radial-gradient(circle at 50% 118%, rgb(255 255 255 / 0.34), transparent 46%),
    linear-gradient(125deg, var(--sun-1) -6%, var(--sun-2) 32%, var(--sun-3) 66%, var(--sun-4));
  box-shadow:
    inset 0 0 0 1px rgb(255 255 255 / 0.32),
    inset 0 -5px 10px rgb(50 20 130 / 0.28),
    inset 0 2px 3px rgb(255 255 255 / 0.55),
    0 9px 20px -7px color-mix(in srgb, var(--sun-3) 85%, transparent);
  transition: transform 0.4s var(--spring);
}
.orb :deep(svg) {
  filter: drop-shadow(0 1px 2px rgb(60 10 90 / 0.5));
  transition: transform 0.4s var(--spring);
}
.orb:active {
  transform: scale(0.88);
  transition-duration: 0.1s;
}
.orb:active :deep(svg) { transform: rotate(90deg); }
</style>
