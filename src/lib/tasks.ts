import { db, newId, type Task } from './db'
import { runSync } from './sync'

/**
 * Любая правка идёт сюда: пишем в IndexedDB, ставим `dirty` и дёргаем синк
 * фоном. Экран не ждёт сети — ни одной операции, которая без неё не
 * выполнится, в приложении нет (README «Офлайн»).
 */

function now(): string {
  return new Date().toISOString()
}

/** Быстрый захват: одно поле, без даты, важности и направления. */
export async function addToInbox(title: string): Promise<string> {
  const t = title.trim()
  if (!t) throw new Error('empty_title')
  const ts = now()
  const task: Task = {
    id: newId(),
    title: t,
    note: null,
    directionId: null,
    important: false,
    dueDate: null,
    urgentManual: null,
    doneAt: null,
    inbox: true,
    // Новое — сверху: позиция меньше всех существующих. Дробная, поэтому
    // перенумеровывать соседей (и дёргать их в синк) не нужно.
    position: Date.now() * -1,
    repeatRule: null,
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
