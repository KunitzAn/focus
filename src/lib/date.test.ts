import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { computed } from 'vue'
import { checkDay, localDateOf, todayLocalDate } from './date'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

describe('местный день', () => {
  it('закрытое ночью относится к новому дню, а не ко вчерашнему по UTC', () => {
    expect(localDateOf(new Date(2026, 11, 24, 0, 30).toISOString())).toBe('2026-12-24')
    expect(localDateOf(new Date(2026, 11, 24, 23, 30).toISOString())).toBe('2026-12-24')
  })

  it('открытое с вечера приложение после полуночи переходит на новый день', () => {
    vi.setSystemTime(new Date(2026, 11, 23, 23, 59))
    checkDay()
    const today = computed(todayLocalDate)
    expect(today.value).toBe('2026-12-23')
    vi.setSystemTime(new Date(2026, 11, 24, 0, 1))
    checkDay()
    expect(today.value).toBe('2026-12-24')
  })
})
