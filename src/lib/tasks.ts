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
    manualOrder: null,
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
  /**
   * Ручное место внутри квадранта, если бросили между карточками; null —
   * место посчитается само (выбор квадранта списком).
   */
  manualOrder: number | null = null,
): Promise<void> {
  const important = quadrant === 'do' || quadrant === 'plan'
  const wantUrgent = quadrant === 'do' || quadrant === 'unload'
  await updateTask(task.id, {
    important,
    urgentManual: urgentManualFor(task, wantUrgent, urgentDays),
    // Разложили по матрице — значит разобрали.
    inbox: false,
    manualOrder,
  })
}

/**
 * Перенести на сегодня — одна кнопка у просроченного. Срок сменился —
 * ручное место сбрасываем: задача встаёт по новой дате.
 */
export async function moveToToday(id: string): Promise<void> {
  await updateTask(id, { dueDate: todayLocalDate(), inbox: false, manualOrder: null })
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
 * Порядок открытых задач в любом списке — одно число на задачу, `sortKey`.
 *
 * По умолчанию место считается само: задачи со сроком — по дате, ближайшая
 * сверху; без срока — ниже всех со сроком, новые сверху. Но если задачу
 * переставили руками (`manualOrder`), ручное место сильнее даты:
 * перетащила выше просроченной — там она и стоит. Сбрасывается ручное
 * место, только когда задаче меняют срок: новый срок — новый повод
 * поставить её по дате.
 *
 * Почему одно число, а не «сначала по дате, потом по ручному порядку»:
 * при двух критериях ручная перестановка внутри задач со сроком ничего бы
 * не решала — дата всё равно перебивала бы. Так было в первой версии, и
 * в «Делать», где срок есть у всех, карточки просто не переставлялись.
 * Когда и дата, и ручное место лежат на одной числовой оси, бросить
 * карточку можно куда угодно: ей достаётся середина между ключами соседей.
 *
 * Ось: дата — номер дня (≈ 20 000 для наших лет); бессрочные — далеко
 * ниже, `UNDATED_BASE + position` (position у новых `-Date.now()`, то есть
 * чем новее, тем меньше ключ и тем выше среди бессрочных).
 */
const UNDATED_BASE = 1e13

function dayNumber(date: string): number {
  const [y, m, d] = date.split('-').map(Number)
  return Date.UTC(y!, m! - 1, d!) / 86_400_000
}

export function sortKey(t: Task): number {
  // `?? null`: у строк, сохранённых до появления поля, его просто нет
  const manual = t.manualOrder ?? null
  if (manual !== null) return manual
  if (t.dueDate) return dayNumber(t.dueDate)
  return UNDATED_BASE + t.position
}

export function byDue(a: Task, b: Task): number {
  return sortKey(a) - sortKey(b) || byPosition(a, b)
}

/**
 * Ручное место для задачи, которую бросили на место `index` в списке
 * `siblings` (тот же список, что на экране, но без самой перетаскиваемой
 * задачи). null — список пуст, ставить не между кем: пусть место
 * считается само. Чистая функция — её и тестируем.
 *
 * Дробная середина, а не перенумерация списка: перенумеровать — значит
 * пометить dirty все соседние строки и погнать их в синк на каждое
 * перетаскивание.
 */
export function orderForDrop(siblings: Task[], index: number): number | null {
  const prev = siblings[index - 1]
  const next = siblings[index]
  if (prev && next) return (sortKey(prev) + sortKey(next)) / 2
  if (next) return sortKey(next) - 1
  if (prev) return sortKey(prev) + 1
  return null
}

/**
 * Переставить задачу внутри блока. `list` — список как на экране, вместе с
 * самой задачей; `index` — место среди остальных.
 */
export async function reorderTask(task: Task, list: Task[], index: number): Promise<void> {
  const siblings = list.filter((t) => t.id !== task.id)
  const manualOrder = orderForDrop(siblings, index)
  if (manualOrder === null || manualOrder === task.manualOrder) return
  await updateTask(task.id, { manualOrder })
}

/** Сделанные — свежие сверху. */
export function byDoneDesc(a: Task, b: Task): number {
  return (b.doneAt ?? '').localeCompare(a.doneAt ?? '')
}
