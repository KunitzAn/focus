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

/** Идея: вернуться позже. Без срока, важности и «сделано» (README «Идеи»). */
export interface Idea {
  id: string
  title: string
  note: string | null
  directionId: string | null
  position: number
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
  /** HH:MM, местное время начала; null — дело на день. Без dueDate не бывает. */
  dueTime: string | null
  /**
   * Ручной перебив срочности: true — «горит», хотя даты нет; false — «не
   * горит», хотя дата близко. null (обычный случай) — считаем из dueDate,
   * см. `isUrgent` ниже.
   */
  urgentManual: boolean | null
  /**
   * Взялась за неё: отметка времени, не флажок. Нужна не только как статус —
   * по ней видно, сколько задача уже «в работе», то есть что начато и
   * брошено. Пусто — не в работе.
   */
  startedAt: string | null
  doneAt: string | null
  /** Ещё не разобрана: прилетела в инбокс одним полем. */
  inbox: boolean
  position: number
  /**
   * Место, куда задачу поставили руками. null — место считается само (по
   * сроку). Число лежит в том же пространстве, что `sortKey` в tasks.ts.
   */
  manualOrder: number | null
  /**
   * Место внутри блока на «Сегодня», куда задачу поставили руками; null —
   * не двигали. Отдельно от `manualOrder`: то место — в матрице, на оси дат.
   */
  todayOrder: number | null
  /** Идея, из которой выросла задача; null — завели сразу задачей. */
  ideaId: string | null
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
  ideas: EntityTable<Idea, 'id'>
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

// 2 — идеи. Остальные таблицы Dexie переносит из прошлой версии сам.
db.version(2).stores({ ideas: 'id' })

export function newId(): string {
  return crypto.randomUUID()
}
