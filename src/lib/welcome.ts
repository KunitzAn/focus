import { reactive, ref, watch } from 'vue'
import type { WelcomeMode } from '../welcome'

/**
 * Заставка при открытии приложения. Настройка лежит в localStorage, а не в
 * Dexie, как остальные: показывать ли её, надо знать до первого кадра, а
 * база отвечает не сразу. Поэтому она своя на каждом устройстве.
 */
const KEY = 'focus.welcome'

function read(): { enabled: boolean; mode: WelcomeMode } {
  let saved: { enabled?: unknown; mode?: unknown } = {}
  try {
    saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}
  } catch {
    // нет хранилища или в нём мусор — берём умолчания
  }
  return { enabled: saved.enabled !== false, mode: saved.mode === 'short' ? 'short' : 'full' }
}

export const welcomeSettings = reactive(read())
watch(welcomeSettings, (s) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
  } catch {
    // приватный режим Safari: просто не запомним
  }
})

/** Слой заставки на экране. */
export const welcomeShown = ref(welcomeSettings.enabled)
/** Шар ещё не раскрылся: карточки ждут за заставкой чуть ниже своих мест. */
export const welcomeWaiting = ref(welcomeSettings.enabled)

export function playWelcome(): void {
  welcomeShown.value = true
  welcomeWaiting.value = true
}
