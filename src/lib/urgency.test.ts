import { describe, expect, it } from 'vitest'
import type { Task } from './db'
import { isUrgent, quadrantOf } from './urgency'

const NOW = '2026-12-20'

function task(fields: Partial<Task> = {}): Task {
  return {
    id: 'id',
    title: 'задача',
    note: null,
    directionId: null,
    important: false,
    dueDate: null,
    urgentManual: null,
    doneAt: null,
    inbox: false,
    position: 0,
    repeatRule: null,
    repeatFrom: null,
    createdAt: `${NOW}T10:00:00.000Z`,
    updatedAt: `${NOW}T10:00:00.000Z`,
    deletedAt: null,
    dirty: false,
    ...fields,
  }
}

describe('isUrgent', () => {
  it('без даты не срочная', () => {
    expect(isUrgent(task(), 3, NOW)).toBe(false)
  })

  it('сегодняшняя срочная', () => {
    expect(isUrgent(task({ dueDate: NOW }), 3, NOW)).toBe(true)
  })

  it('просроченная срочная', () => {
    expect(isUrgent(task({ dueDate: '2026-12-01' }), 3, NOW)).toBe(true)
  })

  it('ровно на границе порога ещё срочная, на день дальше — уже нет', () => {
    expect(isUrgent(task({ dueDate: '2026-12-23' }), 3, NOW)).toBe(true)
    expect(isUrgent(task({ dueDate: '2026-12-24' }), 3, NOW)).toBe(false)
  })

  it('считает через границу месяца', () => {
    expect(isUrgent(task({ dueDate: '2027-01-01' }), 3, '2026-12-30')).toBe(true)
    expect(isUrgent(task({ dueDate: '2027-01-03' }), 3, '2026-12-30')).toBe(false)
  })

  it('ручной перебив сильнее даты — в обе стороны', () => {
    expect(isUrgent(task({ urgentManual: true }), 3, NOW)).toBe(true)
    expect(isUrgent(task({ dueDate: NOW, urgentManual: false }), 3, NOW)).toBe(false)
  })

  it('порог настраивается', () => {
    expect(isUrgent(task({ dueDate: '2026-12-25' }), 3, NOW)).toBe(false)
    expect(isUrgent(task({ dueDate: '2026-12-25' }), 7, NOW)).toBe(true)
  })
})

describe('quadrantOf', () => {
  it('важное и срочное — делать', () => {
    expect(quadrantOf(task({ important: true, dueDate: NOW }), 3, NOW)).toBe('do')
  })

  it('важное без срока — планировать', () => {
    expect(quadrantOf(task({ important: true }), 3, NOW)).toBe('plan')
  })

  it('не важное, но срочное — разгрузить', () => {
    expect(quadrantOf(task({ dueDate: NOW }), 3, NOW)).toBe('unload')
  })

  it('ни то ни другое — когда-нибудь', () => {
    expect(quadrantOf(task(), 3, NOW)).toBe('someday')
  })
})
