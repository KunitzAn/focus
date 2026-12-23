<script setup lang="ts">
import { ref, watch } from 'vue'

/** Кружок «сделано»: заливка из центра, галочка рисуется, наружу уходит кольцо. */
const props = defineProps<{ done: boolean; label: string }>()
defineEmits<{ toggle: [] }>()

// Кольцо только на нажатие: список закрытых задач при открытии не должен мигать
const ring = ref(0)
watch(() => props.done, (d) => d && ring.value++)
</script>

<template>
  <button type="button" class="check" :class="{ on: done }" :aria-label="label" :aria-pressed="done" @click="$emit('toggle')">
    <span class="fill" />
    <span v-if="ring" :key="ring" class="ring" />
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 12.5 10.5 16.5 17.5 8.5" pathLength="1" /></svg>
  </button>
</template>

<style scoped>
.check {
  position: relative;
  flex: none;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 2px solid var(--line);
  transition: border-color 0.2s ease, transform 0.12s ease;
}
/* Зона нажатия 44px, хотя кружок маленький */
.check::after {
  content: '';
  position: absolute;
  inset: -13px -9px -13px -13px;
}
.check:active { transform: scale(0.86); }
.check.on { border-color: var(--done); }
.fill {
  position: absolute;
  inset: -2px;
  border-radius: 50%;
  background: var(--done);
  transform: scale(0);
  transition: transform 0.16s ease-in;
}
.on .fill {
  transform: scale(1);
  transition: transform 0.34s var(--spring);
}
svg {
  position: absolute;
  inset: -2px;
  fill: none;
  stroke: #fff;
  stroke-width: 3;
  stroke-linecap: round;
  stroke-linejoin: round;
}
path {
  stroke-dasharray: 1 2;
  stroke-dashoffset: 1.1;
  transition: stroke-dashoffset 0.1s ease;
}
.on path {
  stroke-dashoffset: 0;
  transition: stroke-dashoffset 0.26s var(--out) 0.1s;
}
.ring {
  position: absolute;
  inset: -2px;
  border-radius: 50%;
  border: 2px solid var(--done);
  opacity: 0;
  animation: ring 0.55s var(--out);
}
@keyframes ring {
  from { opacity: 0.8; transform: scale(1); }
  to { opacity: 0; transform: scale(2.3); }
}
</style>
