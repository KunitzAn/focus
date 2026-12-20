import Dexie, { type EntityTable } from 'dexie'

/**
 * Локальная база (IndexedDB). Она — источник правды для интерфейса: всё
 * пишется сюда и сразу видно, сеть нужна только синку (src/lib/sync.ts).
 * Поэтому у каждой синкаемой строки есть `dirty` (не отправлена) и
 * `deletedAt` (мягкое удаление — иначе синк не отличит «удалено на другом
 * устройстве» от «ещё не доехало сюда»).
 *
 * `id` везде uuid и генерит его клиент (`crypto.randomUUID()`): строка
 * создаётся офлайн и не ждёт, пока сервер выдаст номер.
 */

export interface Direction {
  id: string
  title: string
  note: string | null
  /** 'year' — в этом году; 'someday' — когда-нибудь. Дедлайнов тут нет. */
  horizon: 'year' | 'someday'
  /** Ручной порядок. Дробное: вставка между соседями — среднее их позиций. */
  position: number
  /** Убрано в архив — задачи остаются, карточка уходит из списка. */
  archivedAt: string | null
  createdAt: string
  updatedAt: string
  deletedAt: string | null
  dirty: boolean
}

export interface Task {
  id: string
  title: string
  note: string | null
  /** Одно направление, необязательно. Вместо тегов — см. README. */
  directionId: string | null
  important: boolean
  /** YYYY-MM-DD, локальная дата. Пусто — задача без срока. */
  dueDate: string | null
  /**
   * Ручной перебив срочности: true — «горит», хотя даты нет; false — «не
   * горит», хотя дата близко. null (обычный случай) — считаем из dueDate,
   * см. `isUrgent` ниже.
   */
  urgentManual: boolean | null
  doneAt: string | null
  /** Ещё не разобрана: прилетела в инбокс одним полем. */
  inbox: boolean
  position: number
  /** 'daily' | 'everyN:3' | 'weekly:1,3,5' | 'monthly:15'; пусто — разовая. */
  repeatRule: string | null
  repeatFrom: string | null
  createdAt: string
  updatedAt: string
  deletedAt: string | null
  dirty: boolean
}

export interface Subtask {
  id: string
  taskId: string
  title: string
  doneAt: string | null
  position: number
  createdAt: string
  updatedAt: string
  deletedAt: string | null
  dirty: boolean
}

/** Настройки пользователя — синкаются между устройствами. */
export interface Setting {
  key: string
  value: string
  createdAt: string
  updatedAt: string
  deletedAt: string | null
  dirty: boolean
}

/**
 * Служебное состояние этого устройства: курсор синка, чей аккаунт, версия
 * схемы синка. Не синкается и не должно — у каждого телефона своё.
 */
export interface Meta {
  key: string
  value: string
}

export const db = new Dexie('focus') as Dexie & {
  directions: EntityTable<Direction, 'id'>
  tasks: EntityTable<Task, 'id'>
  subtasks: EntityTable<Subtask, 'id'>
  settings: EntityTable<Setting, 'key'>
  meta: EntityTable<Meta, 'key'>
}

// Булевы поля (important, inbox, dirty) в индексы не кладём: IndexedDB не
// умеет boolean как ключ — по ним фильтруем уже в памяти, строк тут сотни,
// а не миллионы.
db.version(1).stores({
  directions: 'id, position',
  tasks: 'id, dueDate, directionId',
  subtasks: 'id, taskId',
  settings: 'key',
  meta: 'key',
})

export function newId(): string {
  return crypto.randomUUID()
}

/** Сегодня в виде YYYY-MM-DD по локальному времени устройства. */
export function today(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Порог срочности по умолчанию, дней. Настраивается (ключ `urgentDays`). */
export const DEFAULT_URGENT_DAYS = 3

/**
 * Срочность — свойство времени, а не задачи: считаем её из даты каждый раз,
 * а не храним флажок, который назавтра протухнет. Ручной перебив
 * (`urgentManual`) нужен для «даты нет, а горит» и наоборот.
 */
export function isUrgent(task: Task, urgentDays = DEFAULT_URGENT_DAYS, now = today()): boolean {
  if (task.urgentManual !== null) return task.urgentManual
  if (!task.dueDate) return false
  const limit = new Date(`${now}T00:00:00`)
  limit.setDate(limit.getDate() + urgentDays)
  return new Date(`${task.dueDate}T00:00:00`) <= limit
}

export type Quadrant = 'do' | 'plan' | 'unload' | 'someday'

/** Квадрант нигде не хранится — он и есть пара (важно, срочно). */
export function quadrantOf(task: Task, urgentDays = DEFAULT_URGENT_DAYS, now = today()): Quadrant {
  const urgent = isUrgent(task, urgentDays, now)
  if (task.important) return urgent ? 'do' : 'plan'
  return urgent ? 'unload' : 'someday'
}
