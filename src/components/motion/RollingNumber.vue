<script setup lang="ts">
import { computed } from 'vue'

/** Число, у которого прокручиваются разряды. Скринридер читает его целиком. */
const props = defineProps<{ value: number }>()
// Ключ от правого края: у 9 → 10 крутится та же колонка единиц
const digits = computed(() => {
  const s = String(Math.max(0, Math.round(props.value)))
  return [...s].map((d, i) => ({ d: Number(d), key: s.length - i }))
})
</script>

<template>
  <span class="roll">
    <span class="sr-only">{{ value }}</span>
    <span v-for="x in digits" :key="x.key" class="col" aria-hidden="true">
      <span class="strip" :style="{ transform: `translateY(${x.d * -10}%)` }">
        <span v-for="n in 10" :key="n">{{ n - 1 }}</span>
      </span>
    </span>
  </span>
</template>

<style scoped>
.roll {
  display: inline-flex;
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
}
.col {
  height: 1.2em;
  overflow: hidden;
  -webkit-mask: linear-gradient(transparent, #000 18%, #000 82%, transparent);
  mask: linear-gradient(transparent, #000 18%, #000 82%, transparent);
}
.strip {
  display: flex;
  flex-direction: column;
  transition: transform 0.55s cubic-bezier(0.3, 1.25, 0.45, 1);
}
.strip > span { height: 1.2em; }
</style>
