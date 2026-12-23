import { shallowRef } from 'vue'
import type { Task } from './db'

/**
 * Закрытая задача ещё мгновение стоит на своём месте: галочка дорисовывается,
 * название зачёркивается, и только потом строка уезжает в «Сделано».
 *
 * В базу всё пишется сразу, задержка только на экране: закроют приложение
 * через полсекунды — задача уже сделана. Поэтому здесь не очередь на запись,
 * а список «кого пока показываем на прежнем месте».
 */
export const SETTLE_MS = 720

/** То, что `toggleDone` стирает при закрытии: без этого строка сменила бы блок. */
type Place = Pick<Task, 'startedAt' | 'todayOrder'>

const held = shallowRef(new Map<string, { place: Place; timer: ReturnType<typeof setTimeout> }>())

/** Задача, чья строка только что уехала. По ней «Сегодня» узнаёт, что день закрыт. */
export const lastSettled = shallowRef<Task | null>(null)

function drop(id: string) {
  const next = new Map(held.value)
  next.delete(id)
  held.value = next
}

export function holdClosing(task: Task): void {
  releaseClosing(task.id)
  const snapshot = { ...task }
  const timer = setTimeout(() => {
    drop(task.id)
    lastSettled.value = snapshot
  }, SETTLE_MS)
  const place = { startedAt: task.startedAt, todayOrder: task.todayOrder ?? null }
  held.value = new Map(held.value).set(task.id, { place, timer })
}

/** Галочку сняли, пока строка стояла. Возвращает, что надо вернуть задаче. */
export function releaseClosing(id: string): Place | null {
  const entry = held.value.get(id)
  if (!entry) return null
  clearTimeout(entry.timer)
  drop(id)
  return entry.place
}

export function isClosing(id: string): boolean {
  return held.value.has(id)
}

/** Ещё на экране среди незакрытых. */
export function isOpen(task: Task): boolean {
  return !task.doneAt || isClosing(task.id)
}

/** Задачи как их видит экран: только что закрытые — с прежним местом. */
export function withClosing(tasks: Task[]): Task[] {
  if (!held.value.size) return tasks
  return tasks.map((t) => {
    const entry = t.doneAt ? held.value.get(t.id) : undefined
    return entry ? { ...t, ...entry.place } : t
  })
}
