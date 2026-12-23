<script setup lang="ts">
import { ref, watch } from 'vue'

/** Звезда «важно»: пружинит и разбрасывает искры, когда её зажгли. */
const props = defineProps<{ on: boolean; label: string }>()
defineEmits<{ toggle: [] }>()
const burst = ref(0)
watch(() => props.on, (o) => o && burst.value++)
const SPARKS = ['--sun-1', '--sun-2', '--sun-3', '--sun-4', '--sun-1', '--sun-3', '--sun-2']
</script>

<template>
  <button type="button" class="star" :class="{ on }" :aria-label="label" :aria-pressed="on" @click="$emit('toggle')">
    <svg :key="burst" viewBox="0 0 24 24" :class="{ pop: burst && on }" aria-hidden="true">
      <path d="M12 3.2l2.7 5.5 6 .9-4.35 4.25 1.02 6L12 17l-5.37 2.85 1.02-6L3.3 9.6l6-.9z" />
    </svg>
    <span v-if="burst && on" :key="`s${burst}`" class="sparks" aria-hidden="true">
      <i v-for="(c, i) in SPARKS" :key="i" :style="{ '--a': `${(i * 360) / SPARKS.length - 90}deg`, background: `var(${c})` }" />
    </span>
  </button>
</template>

<style scoped>
.star {
  position: relative;
  flex: none;
  width: 28px;
  height: 28px;
  display: grid;
  place-items: center;
  color: color-mix(in srgb, var(--muted) 45%, transparent);
  transition: color 0.18s ease, transform 0.12s ease;
}
.star::after { content: ''; position: absolute; inset: -8px -6px; }
.star:active { transform: scale(0.82); }
.star.on { color: var(--plan); }
svg {
  width: 19px;
  height: 19px;
  fill: transparent;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linejoin: round;
  transition: fill 0.18s ease;
}
.on svg { fill: currentColor; }
.pop { animation: pop 0.5s var(--out); }
@keyframes pop {
  0% { transform: scale(0.5) rotate(-38deg); }
  45% { transform: scale(1.32) rotate(9deg); }
  72% { transform: scale(0.94) rotate(-3deg); }
  100% { transform: none; }
}
.sparks { position: absolute; inset: 50% auto auto 50%; }
.sparks i {
  position: absolute;
  width: 4px;
  height: 4px;
  margin: -2px;
  border-radius: 50%;
  opacity: 0;
  animation: spark 0.52s var(--out) 0.05s;
}
@keyframes spark {
  0% { opacity: 1; transform: rotate(var(--a)) translateX(6px) scale(1); }
  60% { opacity: 1; }
  100% { opacity: 0; transform: rotate(var(--a)) translateX(21px) scale(0.3); }
}
</style>
