import { liveQuery } from 'dexie'
import { computed, ref } from 'vue'
import { db, type Setting } from './db'
import { runSync } from './sync'
import { DEFAULT_URGENT_DAYS } from './urgency'

/**
 * Настройки пользователя: key/value, синкаются между устройствами.
 * Подписка одна на приложение (модульный синглтон) — настроек единицы, и
 * держать по подписке на каждый экран незачем.
 */
const values = ref<Record<string, string>>({})

liveQuery(() => db.settings.toArray()).subscribe({
  next: (rows: Setting[]) => {
    values.value = Object.fromEntries(rows.filter((r) => !r.deletedAt).map((r) => [r.key, r.value]))
  },
  error: (err) => console.error(err),
})

/**
 * За сколько дней до срока задача считается срочной. Кривое значение
 * (чужая версия, ручная правка в базе) игнорируем и берём умолчание —
 * настройка не повод уронить матрицу.
 */
export const urgentDays = computed(() => {
  const raw = Number(values.value.urgentDays)
  return Number.isInteger(raw) && raw >= 0 && raw <= 365 ? raw : DEFAULT_URGENT_DAYS
})

export async function setSetting(key: string, value: string): Promise<void> {
  const ts = new Date().toISOString()
  const existing = await db.settings.get(key)
  await db.settings.put({
    key,
    value,
    createdAt: existing?.createdAt ?? ts,
    updatedAt: ts,
    deletedAt: null,
    dirty: true,
  })
  void runSync()
}
