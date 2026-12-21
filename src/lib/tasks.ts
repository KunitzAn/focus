import { todayLocalDate } from './date'
import { db, newId, type Task } from './db'
import { runSync } from './sync'
import { DEFAULT_URGENT_DAYS, urgentManualFor, type Quadrant } from './urgency'

/**
 * Любая правка идёт сюда: пишем в IndexedDB, ставим `dirty` и дёргаем синк
 * фоном. Экран не ждёт сети — ни одной операции, которая без неё не
 * выполнится, в приложении нет (README «Офлайн»).
 */

function now(): string {
  return new Date().toISOString()
}

/**
 * Новое — сверху: позиция меньше всех существующих. Дробная и
 * отрицательная, поэтому перенумеровывать соседей (и гнать их все в синк)
 * не нужно.
 */
function topPosition(): number {
  return -Date.now()
}

/** Быстрый захват: одно поле, без даты, важности и направления. */
export async function addToInbox(title: string): Promise<string> {
  return createTask({ title, inbox: true })
}

/**
 * Создание с полями — из формы. Всё, что не передали, берётся по
 * умолчанию: задача без срока, не важная, уже разобранная.
 */
export async function createTask(fields: {
  title: string
  note?: string | null
  dueDate?: string | null
  important?: boolean
  urgentManual?: boolean | null
  directionId?: string | null
  inbox?: boolean
}): Promise<string> {
  const title = fields.title.trim()
  if (!title) throw new Error('empty_title')
  const ts = now()
  const task: Task = {
    id: newId(),
    title,
    note: fields.note?.trim() || null,
    directionId: fields.directionId ?? null,
    important: fields.important ?? false,
    dueDate: fields.dueDate ?? null,
    urgentManual: fields.urgentManual ?? null,
    doneAt: null,
    inbox: fields.inbox ?? false,
    position: topPosition(),
    repeatRule: null, // этап 4
    repeatFrom: null,
    createdAt: ts,
    updatedAt: ts,
    deletedAt: null,
    dirty: true,
  }
  await db.tasks.add(task)
  void runSync()
  return task.id
}

export async function updateTask(id: string, patch: Partial<Omit<Task, 'id' | 'dirty'>>): Promise<void> {
  await db.tasks.update(id, { ...patch, updatedAt: now(), dirty: true })
  void runSync()
}

export async function toggleDone(task: Task): Promise<void> {
  await updateTask(task.id, { doneAt: task.doneAt ? null : now() })
}

export async function toggleImportant(task: Task): Promise<void> {
  await updateTask(task.id, { important: !task.important })
}

/**
 * Разобрана: ушла из инбокса. Отдельный шаг, а не побочный эффект правки —
 * задача может полежать в инбоксе с датой и важностью, пока до неё не
 * дошли руки.
 */
export async function markReviewed(id: string): Promise<void> {
  await updateTask(id, { inbox: false })
}

/**
 * Переложить задачу в другой квадрант. Важность ставим прямо, срочность —
 * через `urgentManualFor` (там же объяснено, почему перебив не застревает).
 */
export async function moveToQuadrant(
  task: Task,
  quadrant: Quadrant,
  urgentDays = DEFAULT_URGENT_DAYS,
): Promise<void> {
  const important = quadrant === 'do' || quadrant === 'plan'
  const wantUrgent = quadrant === 'do' || quadrant === 'unload'
  await updateTask(task.id, {
    important,
    urgentManual: urgentManualFor(task, wantUrgent, urgentDays),
    // Разложили по матрице — значит разобрали.
    inbox: false,
  })
}

/** Перенести на сегодня — одна кнопка у просроченного. */
export async function moveToToday(id: string): Promise<void> {
  await updateTask(id, { dueDate: todayLocalDate(), inbox: false })
}

/**
 * Удаление мягкое: синку нужно отличать «удалено на другом устройстве» от
 * «ещё не доехало сюда». Строка остаётся в базе с `deletedAt`.
 */
export async function deleteTask(id: string): Promise<void> {
  await updateTask(id, { deletedAt: now() })
}

/** Живые (не удалённые) задачи — то, что показывают экраны. */
export function alive(tasks: Task[]): Task[] {
  return tasks.filter((t) => !t.deletedAt)
}

/**
 * Порядок в списках: сначала по позиции (ручной), при равных — по времени
 * создания. Позиция у всех разная, но на всякий случай: Array.sort без
 * второго критерия на равных значениях ведёт себя по-разному в движках.
 */
export function byPosition(a: Task, b: Task): number {
  return a.position - b.position || a.createdAt.localeCompare(b.createdAt)
}

/** Сделанные — свежие сверху. */
export function byDoneDesc(a: Task, b: Task): number {
  return (b.doneAt ?? '').localeCompare(a.doneAt ?? '')
}
