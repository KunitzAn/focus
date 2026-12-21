import { liveQuery } from 'dexie'
import { ref } from 'vue'
import { db, newId, type Direction, type Task } from './db'
import { runSync } from './sync'

/**
 * Направления — глобальные планы и хотелки, «зачем» для задач. У задачи
 * направление одно и необязательное: это вместо тегов, которые
 * расползаются (README «Направления»).
 */

function now(): string {
  return new Date().toISOString()
}

/**
 * Названия направлений по id — для подписи под задачей. Одна подписка на
 * приложение: направлений единицы, а заводить live-запрос на каждую строку
 * списка было бы расточительно.
 */
export const directionTitles = ref<Record<string, string>>({})

liveQuery(() => db.directions.toArray()).subscribe({
  next: (rows: Direction[]) => {
    directionTitles.value = Object.fromEntries(
      rows.filter((d) => !d.deletedAt).map((d) => [d.id, d.title]),
    )
  },
  error: (err) => console.error(err),
})

export async function createDirection(fields: {
  title: string
  note?: string | null
  horizon?: Direction['horizon']
}): Promise<string> {
  const title = fields.title.trim()
  if (!title) throw new Error('empty_title')
  const ts = now()
  const direction: Direction = {
    id: newId(),
    title,
    note: fields.note?.trim() || null,
    horizon: fields.horizon ?? 'year',
    // Новое — сверху; дробная позиция, чтобы не перенумеровывать соседей.
    position: -Date.now(),
    archivedAt: null,
    createdAt: ts,
    updatedAt: ts,
    deletedAt: null,
    dirty: true,
  }
  await db.directions.add(direction)
  void runSync()
  return direction.id
}

export async function updateDirection(
  id: string,
  patch: Partial<Omit<Direction, 'id' | 'dirty'>>,
): Promise<void> {
  await db.directions.update(id, { ...patch, updatedAt: now(), dirty: true })
  void runSync()
}

/**
 * Архив — не удаление: задачи направления остаются как есть, со ссылкой на
 * него. Карточка просто уходит из основного списка, чтобы в нём были
 * только живые направления.
 */
export async function archiveDirection(id: string, archived: boolean): Promise<void> {
  await updateDirection(id, { archivedAt: archived ? now() : null })
}

/**
 * Удаление мягкое, как везде. Задачи при этом не трогаем: они остаются со
 * ссылкой на удалённое направление и показываются как «без направления» —
 * терять саму задачу вместе с целью было бы грубо.
 */
export async function deleteDirection(id: string): Promise<void> {
  await updateDirection(id, { deletedAt: now() })
}

export function aliveDirections(list: Direction[]): Direction[] {
  return list.filter((d) => !d.deletedAt)
}

export function byDirectionPosition(a: Direction, b: Direction): number {
  return a.position - b.position || a.createdAt.localeCompare(b.createdAt)
}

/**
 * Сколько недель без единой закрытой задачи, чтобы считать направление
 * голодающим. Три — чтобы отпуск или просто занятая пара недель не
 * поднимали тревогу зря.
 */
export const STALE_WEEKS = 3

export interface DirectionStats {
  /** Незакрытых задач. */
  open: number
  /** Закрытых. */
  done: number
  /** Когда последний раз по направлению что-то закрывалось; null — никогда. */
  lastDoneAt: string | null
  /** Давно ничего не закрывалось, хотя незакрытые задачи есть. */
  stale: boolean
}

/**
 * Главный ответ, ради которого направления и заводились: видно не только
 * что делать, но и какая цель месяц стоит без движения.
 *
 * «Голодает» — только если незакрытые задачи есть: направление, по
 * которому вообще ничего не запланировано, не голодает, а просто ждёт
 * своей очереди, и ругаться на него не за что.
 */
export function directionStats(tasks: Task[], now = new Date()): DirectionStats {
  const live = tasks.filter((t) => !t.deletedAt)
  const done = live.filter((t) => t.doneAt)
  const lastDoneAt = done.reduce<string | null>(
    (max, t) => (!max || (t.doneAt && t.doneAt > max) ? t.doneAt! : max),
    null,
  )
  const open = live.length - done.length
  const threshold = new Date(now)
  threshold.setDate(threshold.getDate() - STALE_WEEKS * 7)
  const stale = open > 0 && (!lastDoneAt || new Date(lastDoneAt) < threshold)
  return { open, done: done.length, lastDoneAt, stale }
}
