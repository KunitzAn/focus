<script setup lang="ts">
import { ref, watch, watchEffect } from 'vue'
import { RouterView, useRoute } from 'vue-router'
import TabBar from './components/TabBar.vue'
import UndoToast from './components/UndoToast.vue'
import { welcomeSettings, welcomeShown, welcomeWaiting } from './lib/welcome'
import { focusTheme, WelcomeScreen } from './welcome'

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

// Карточки поднимаются один раз, когда шар раскрылся. Потом класс снимаем:
// иначе каждая новая строка и каждый экран выезжали бы снизу весь день.
const RISE_MS = 1100
const rising = ref(welcomeWaiting.value)
watch(welcomeWaiting, (waiting) => {
  if (waiting) rising.value = true
  else setTimeout(() => (rising.value = welcomeWaiting.value), RISE_MS)
})
</script>

<template>
  <!-- inert: пока сверху заставка, до кнопок под ней не должны добираться
       ни клавиатура, ни VoiceOver -->
  <div :inert="welcomeShown" :class="{ rise: rising, 'is-waiting': welcomeWaiting }">
    <RouterView />
    <TabBar v-if="route.meta.tabBar" />
    <UndoToast />
  </div>
  <div v-if="welcomeShown" class="fixed inset-0 z-[100]">
    <WelcomeScreen
      :theme="focusTheme"
      :mode="welcomeSettings.mode"
      @reveal="welcomeWaiting = false"
      @done="welcomeShown = false"
    />
  </div>
</template>
