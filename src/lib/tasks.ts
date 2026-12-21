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
    startedAt: null,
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

/**
 * Закрыли — значит уже не «в работе»: иначе сделанные задачи навсегда
 * оставались бы в этом статусе и засоряли бы и фильтр, и счётчик.
 */
export async function toggleDone(task: Task): Promise<void> {
  const done = task.doneAt ? null : now()
  await updateTask(task.id, { doneAt: done, ...(done ? { startedAt: null } : {}) })
}

/**
 * «Сейчас этим занимаюсь». Храним момент, а не флажок, — по нему видно,
 * сколько задача уже в работе (`daysInWork`), то есть что начато и брошено.
 *
 * Взялись за дело — значит разобрали: задача не может одновременно быть в
 * работе и лежать в инбоксе нетронутой.
 */
export async function toggleStarted(task: Task): Promise<void> {
  const started = task.startedAt ? null : now()
  await updateTask(task.id, { startedAt: started, ...(started ? { inbox: false } : {}) })
}

/** Сколько дней задача в работе; 0 — взялись сегодня. */
export function daysInWork(startedAt: string, now = new Date()): number {
  const start = new Date(startedAt)
  const days = Math.floor((now.getTime() - start.getTime()) / 86_400_000)
  return days > 0 ? days : 0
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
  /** Куда именно внутри квадранта — если бросили между карточками. */
  position?: number,
): Promise<void> {
  const important = quadrant === 'do' || quadrant === 'plan'
  const wantUrgent = quadrant === 'do' || quadrant === 'unload'
  await updateTask(task.id, {
    important,
    urgentManual: urgentManualFor(task, wantUrgent, urgentDays),
    // Разложили по матрице — значит разобрали.
    inbox: false,
    ...(position === undefined ? {} : { position }),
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

/**
 * Порядок открытых задач в любом списке: сначала те, у кого есть срок, —
 * по дате, ближайший сверху; потом всё остальное — ручным порядком.
 *
 * Почему именно так: срок — единственное, что в задаче объективно, и
 * держать его в голове, листая список, не нужно. Обратная сторона — внутри
 * группы со сроком ручная перестановка ничего не решает: там порядок задаёт
 * дата, а `position` остаётся только разделителем задач на один и тот же
 * день. Руками переставляются задачи без срока (см. `positionForDrop`).
 */
export function byDue(a: Task, b: Task): number {
  if (a.dueDate !== b.dueDate) {
    if (a.dueDate === null) return 1
    if (b.dueDate === null) return -1
    return a.dueDate.localeCompare(b.dueDate)
  }
  return byPosition(a, b)
}

/**
 * Куда поставить позицию задачи, которую бросили на место `index` в списке
 * `siblings` (тот же список, что на экране, но без самой перетаскиваемой
 * задачи). Чистая функция — её и тестируем.
 *
 * Соседей берём не как попало, а внутри своей группы сортировки: у задачи
 * без срока соседями могут быть только такие же бессрочные. Иначе середина
 * между позициями задачи со сроком и без него дала бы число, не связанное с
 * порядком бессрочных, и карточка прыгнула бы не туда.
 *
 * Дробная середина, а не перенумерация списка: перенумеровать — значит
 * пометить dirty все соседние строки и погнать их в синк на каждое
 * перетаскивание.
 */
export function positionForDrop(task: Task, siblings: Task[], index: number): number {
  const sameGroup = (t: Task) => (task.dueDate === null) === (t.dueDate === null)
  const group = siblings.filter(sameGroup)
  // Сколько «своих» стоит выше места, куда бросили.
  const above = siblings.slice(0, index).filter(sameGroup).length
  const prev = group[above - 1]
  const next = group[above]
  if (prev && next) return (prev.position + next.position) / 2
  if (next) return next.position - 1
  if (prev) return prev.position + 1
  return task.position
}

/**
 * Переставить задачу внутри блока. `list` — список как на экране, вместе с
 * самой задачей; `index` — место среди остальных.
 */
export async function reorderTask(task: Task, list: Task[], index: number): Promise<void> {
  const siblings = list.filter((t) => t.id !== task.id)
  const position = positionForDrop(task, siblings, index)
  if (position === task.position) return
  await updateTask(task.id, { position })
}

/** Сделанные — свежие сверху. */
export function byDoneDesc(a: Task, b: Task): number {
  return (b.doneAt ?? '').localeCompare(a.doneAt ?? '')
}
