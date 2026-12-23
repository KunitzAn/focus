import { describe, expect, it } from 'vitest'
import type { Task } from './db'
import { isUrgent, quadrantOf, urgentManualFor } from './urgency'

const NOW = '2026-12-20'

function task(fields: Partial<Task> = {}): Task {
  return {
    id: 'id',
    title: 'задача',
    note: null,
    directionId: null,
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

describe('urgentManualFor', () => {
  it('не ставит перебив, когда срок и так даёт нужное', () => {
    // хотим срочную, срок сегодня — дата уже всё сказала
    expect(urgentManualFor(task({ dueDate: NOW }), true, 3, NOW)).toBe(null)
    // хотим несрочную, срока нет — тоже совпало
    expect(urgentManualFor(task(), false, 3, NOW)).toBe(null)
  })

  it('ставит перебив, когда желаемое расходится со сроком', () => {
    expect(urgentManualFor(task(), true, 3, NOW)).toBe(true)
    expect(urgentManualFor(task({ dueDate: NOW }), false, 3, NOW)).toBe(false)
  })

  it('стирает ставший ненужным перебив', () => {
    // «горит» без срока, потом задаче дали сегодняшний срок: теперь дата
    // и так делает её срочной — перебив больше не нужен
    const stale = task({ dueDate: NOW, urgentManual: true })
    expect(urgentManualFor(stale, true, 3, NOW)).toBe(null)
  })

  it('не смотрит на собственный перебив задачи, только на срок', () => {
    // задача помечена «не горит», но срок сегодня; хотим срочную —
    // дата это и даёт, перебив должен исчезнуть
    expect(urgentManualFor(task({ dueDate: NOW, urgentManual: false }), true, 3, NOW)).toBe(null)
  })
})
