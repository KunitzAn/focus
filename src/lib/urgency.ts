import { todayLocalDate } from './date'
import type { Task } from './db'

/**
 * Ядро матрицы. Отдельным модулем от `db.ts`, потому что это чистые
 * функции без IndexedDB — их удобно звать откуда угодно и покрыть тестами
 * (urgency.test.ts).
 */

/** Порог срочности по умолчанию, дней. Настраивается (ключ `urgentDays`). */
export const DEFAULT_URGENT_DAYS = 3

/**
 * Срочность — свойство времени, а не задачи: считаем её из даты каждый раз,
 * а не храним флажок, который назавтра протухнет. Ручной перебив
 * (`urgentManual`) нужен для «даты нет, а горит» и наоборот.
 */
export function isUrgent(task: Task, urgentDays = DEFAULT_URGENT_DAYS, now = todayLocalDate()): boolean {
  if (task.urgentManual !== null) return task.urgentManual
  if (!task.dueDate) return false
  // Сравниваем строки YYYY-MM-DD: лексикографический порядок у них
  // совпадает с хронологическим, и никакие часовые пояса в это не лезут.
  const limit = new Date(`${now}T00:00:00`)
  limit.setDate(limit.getDate() + urgentDays)
  const pad = (n: number) => String(n).padStart(2, '0')
  const limitStr = `${limit.getFullYear()}-${pad(limit.getMonth() + 1)}-${pad(limit.getDate())}`
  return task.dueDate <= limitStr
}

export type Quadrant = 'do' | 'plan' | 'unload' | 'someday'

export const QUADRANTS: { key: Quadrant; title: string; hint: string; color: string }[] = [
  { key: 'do', title: 'Делать', hint: 'Сейчас', color: 'var(--do)' },
  { key: 'plan', title: 'Планировать', hint: 'Главный квадрант', color: 'var(--plan)' },
  { key: 'unload', title: 'Разгрузить', hint: 'Быстро закрыть или отказаться', color: 'var(--unload)' },
  { key: 'someday', title: 'Когда-нибудь', hint: 'Парковка', color: 'var(--someday)' },
]

/** Квадрант нигде не хранится — он и есть пара (важно, срочно). */
export function quadrantOf(task: Task, urgentDays = DEFAULT_URGENT_DAYS, now = todayLocalDate()): Quadrant {
  const urgent = isUrgent(task, urgentDays, now)
  if (task.important) return urgent ? 'do' : 'plan'
  return urgent ? 'unload' : 'someday'
}
