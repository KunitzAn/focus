<script setup lang="ts">
import { watchEffect } from 'vue'
import { RouterView, useRoute } from 'vue-router'
import TabBar from './components/TabBar.vue'
import UndoToast from './components/UndoToast.vue'

const route = useRoute()

// `--accent` — не бренд, а цвет текущего раздела: им красятся кнопки,
// активные вкладки и поля ввода внутри раздела.
const SECTION_COLOR: Record<string, string> = {
  matrix: 'var(--plan)',
  directions: 'var(--direction)',
  direction: 'var(--direction)',
  ideas: 'var(--idea)',
  settings: 'var(--someday)',
}
watchEffect(() => {
  const color = SECTION_COLOR[String(route.name)] ?? 'var(--indigo)'
  document.documentElement.style.setProperty('--accent', color)
})
</script>

<template>
  <RouterView />
  <TabBar v-if="route.meta.tabBar" />
  <UndoToast />
</template>
