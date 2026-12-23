import { computed, reactive, type WritableComputedRef } from 'vue'

/**
 * Какие блоки свёрнуты. Помним между запусками: как оставили, так и
 * откроется. Это настройка вида, а не данные, поэтому localStorage, а не
 * синк, — на каждом устройстве своя.
 */
const KEY = 'focus.folds'
/** До общей памяти запоминался только блок «Завтра» — в отдельном ключе. */
const OLD_TOMORROW_KEY = 'focus.today.tomorrowOpen'

export function readFolds(): Record<string, boolean> {
  const folds: Record<string, boolean> = {}
  try {
    if (localStorage.getItem(OLD_TOMORROW_KEY) === '1') folds['today.ahead'] = true
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    for (const [id, open] of Object.entries(saved ?? {})) if (typeof open === 'boolean') folds[id] = open
  } catch {
    // нет хранилища или в нём мусор — берём умолчания
  }
  return folds
}

const folds = reactive(readFolds())

/** Раскрыт ли блок `id`. Пока его не трогали — `openByDefault`. */
export function useFold(id: () => string, openByDefault = false): WritableComputedRef<boolean> {
  return computed({
    get: () => folds[id()] ?? openByDefault,
    set(open) {
      folds[id()] = open
      try {
        localStorage.setItem(KEY, JSON.stringify(folds))
      } catch {
        // приватный режим Safari: просто не запомним
      }
    },
  })
}
