import { describe, expect, it } from 'vitest'
import type { Task } from './db'
import { directionStats, STALE_WEEKS } from './directions'

const NOW = new Date('2026-12-21T12:00:00.000Z')

function task(fields: Partial<Task> = {}): Task {
  return {
    id: Math.random().toString(36),
    title: 'задача',
    note: null,
    directionId: 'dir',
    important: false,
    dueDate: null,
    dueTime: null,
    urgentManual: null,
    startedAt: null,
    doneAt: null,
    inbox: false,
    position: 0,
    manualOrder: null,
    todayOrder: null,
    ideaId: null,
    repeatRule: null,
    repeatFrom: null,
    createdAt: '2026-10-01T10:00:00.000Z',
    updatedAt: '2026-10-01T10:00:00.000Z',
    deletedAt: null,
    dirty: false,
    ...fields,
  }
}

/** Сколько-то дней назад от NOW, в ISO. */
function daysAgo(days: number): string {
  const d = new Date(NOW)
  d.setDate(d.getDate() - days)
  return d.toISOString()
}

describe('directionStats', () => {
  it('считает открытые и закрытые, не считая удалённых', () => {
    const stats = directionStats(
      [task(), task({ doneAt: daysAgo(1) }), task({ deletedAt: daysAgo(1) })],
      NOW,
    )
    expect(stats.open).toBe(1)
    expect(stats.done).toBe(1)
  })

  it('берёт самую свежую дату закрытия', () => {
    const stats = directionStats([task({ doneAt: daysAgo(30) }), task({ doneAt: daysAgo(2) })], NOW)
    expect(stats.lastDoneAt).toBe(daysAgo(2))
  })

  it('голодает, если давно ничего не закрывали, а дела есть', () => {
    const long = STALE_WEEKS * 7 + 1
    expect(directionStats([task(), task({ doneAt: daysAgo(long) })], NOW).stale).toBe(true)
  })

  it('не голодает, если недавно что-то закрыли', () => {
    expect(directionStats([task(), task({ doneAt: daysAgo(2) })], NOW).stale).toBe(false)
  })

  it('не голодает, если незакрытых задач нет — ругаться не за что', () => {
    const long = STALE_WEEKS * 7 + 1
    expect(directionStats([task({ doneAt: daysAgo(long) })], NOW).stale).toBe(false)
    expect(directionStats([], NOW).stale).toBe(false)
  })

  it('голодает, если задачи есть, а закрытых не было вовсе', () => {
    expect(directionStats([task()], NOW).stale).toBe(true)
  })
})
