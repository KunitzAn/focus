import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { holdClosing, isClosing, isOpen, lastSettled, releaseClosing, SETTLE_MS, withClosing } from './closing'
import type { Task } from './db'

const task = (fields: Partial<Task>): Task => ({ id: 'a', title: 'задача', startedAt: null, doneAt: null, ...fields }) as Task

beforeEach(() => {
  vi.useFakeTimers()
  lastSettled.value = null
})
afterEach(() => {
  releaseClosing('a')
  vi.useRealTimers()
})

describe('закрытая задача', () => {
  const open = task({ startedAt: '2026-12-20T10:00:00.000Z' })
  // Так её запишет toggleDone
  const saved = task({ doneAt: '2026-12-23T10:00:00.000Z' })

  it('стоит на прежнем месте, пока доигрывает галочка', () => {
    holdClosing(open)
    const [shown] = withClosing([saved])
    expect(isOpen(shown!)).toBe(true)
    expect(shown).toMatchObject({ doneAt: saved.doneAt, startedAt: open.startedAt })
  })

  it('потом уезжает, и экран узнаёт, какая именно', () => {
    holdClosing(open)
    vi.advanceTimersByTime(SETTLE_MS)
    expect(isOpen(saved)).toBe(false)
    expect(withClosing([saved])[0]).toBe(saved)
    expect(lastSettled.value?.id).toBe('a')
  })

  it('если галочку сняли сразу, возвращает «в работе»', () => {
    holdClosing(open)
    expect(releaseClosing('a')).toEqual({ startedAt: open.startedAt })
    vi.advanceTimersByTime(SETTLE_MS)
    expect(isClosing('a')).toBe(false)
    expect(lastSettled.value).toBeNull()
  })
})
