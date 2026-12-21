import { describe, expect, it } from 'vitest'
import type { Task } from './db'
import { byDue, daysInWork, positionForDrop } from './tasks'

function task(fields: Partial<Task> = {}): Task {
  return {
    id: Math.random().toString(36),
    title: 'задача',
    note: null,
    directionId: null,
    important: false,
    dueDate: null,
    urgentManual: null,
    startedAt: null,
    doneAt: null,
    inbox: false,
    position: 0,
    repeatRule: null,
    repeatFrom: null,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    deletedAt: null,
    dirty: false,
    ...fields,
  }
}

describe('byDue', () => {
  it('ставит задачи со сроком выше задач без срока', () => {
    const withDate = task({ title: 'со сроком', dueDate: '2027-03-01' })
    const without = task({ title: 'без срока', position: -100 })
    expect([without, withDate].sort(byDue).map((t) => t.title)).toEqual(['со сроком', 'без срока'])
  })

  it('сортирует по дате, ближайший сверху', () => {
    const list = [
      task({ title: 'март', dueDate: '2027-03-01' }),
      task({ title: 'январь', dueDate: '2027-01-15' }),
      task({ title: 'февраль', dueDate: '2027-02-10' }),
    ]
    expect(list.sort(byDue).map((t) => t.title)).toEqual(['январь', 'февраль', 'март'])
  })

  it('на одну и ту же дату оставляет ручной порядок', () => {
    const list = [
      task({ title: 'вторая', dueDate: '2027-01-15', position: 5 }),
      task({ title: 'первая', dueDate: '2027-01-15', position: 1 }),
    ]
    expect(list.sort(byDue).map((t) => t.title)).toEqual(['первая', 'вторая'])
  })

  it('задачи без срока сохраняют ручной порядок', () => {
    const list = [task({ title: 'вторая', position: 2 }), task({ title: 'первая', position: 1 })]
    expect(list.sort(byDue).map((t) => t.title)).toEqual(['первая', 'вторая'])
  })
})

describe('positionForDrop', () => {
  const a = task({ title: 'a', position: 10 })
  const b = task({ title: 'b', position: 20 })
  const c = task({ title: 'c', position: 30 })

  it('между соседями — середина', () => {
    const moved = task({ position: 100 })
    expect(positionForDrop(moved, [a, b, c], 1)).toBe(15)
    expect(positionForDrop(moved, [a, b, c], 2)).toBe(25)
  })

  it('в начало — меньше первого', () => {
    expect(positionForDrop(task({ position: 100 }), [a, b, c], 0)).toBeLessThan(a.position)
  })

  it('в конец — больше последнего', () => {
    expect(positionForDrop(task({ position: 0 }), [a, b, c], 3)).toBeGreaterThan(c.position)
  })

  it('в пустой список — позиция не меняется', () => {
    const moved = task({ position: 7 })
    expect(positionForDrop(moved, [], 0)).toBe(7)
  })

  /**
   * Главное, ради чего функция отдельная: соседи считаются внутри своей
   * группы сортировки. Бессрочную задачу нельзя ставить «между» задачами со
   * сроком — их порядок всё равно задаёт дата, и середина их позиций к
   * порядку бессрочных отношения не имеет.
   */
  it('бессрочная задача считает соседей только среди бессрочных', () => {
    const dated1 = task({ title: 'd1', dueDate: '2027-01-01', position: 1000 })
    const dated2 = task({ title: 'd2', dueDate: '2027-01-02', position: 2000 })
    const free1 = task({ title: 'f1', position: 10 })
    const free2 = task({ title: 'f2', position: 20 })
    const siblings = [dated1, dated2, free1, free2]
    const moved = task({ title: 'moved', position: 999 })

    // Бросили между f1 и f2 — индекс 3 в общем списке.
    expect(positionForDrop(moved, siblings, 3)).toBe(15)
    // Бросили выше всех — выше f1, а не выше задач со сроком.
    expect(positionForDrop(moved, siblings, 0)).toBe(9)
  })

  it('задача со сроком считает соседей только среди задач со сроком', () => {
    const dated1 = task({ dueDate: '2027-01-01', position: 1000 })
    const dated2 = task({ dueDate: '2027-01-02', position: 2000 })
    const free = task({ position: 10 })
    const moved = task({ dueDate: '2027-01-03', position: 5 })
    expect(positionForDrop(moved, [dated1, dated2, free], 1)).toBe(1500)
  })
})

describe('daysInWork', () => {
  const now = new Date('2026-12-21T12:00:00.000Z')

  it('взялись сегодня — ноль дней', () => {
    expect(daysInWork('2026-12-21T09:00:00.000Z', now)).toBe(0)
  })

  it('считает полные сутки', () => {
    expect(daysInWork('2026-12-18T12:00:00.000Z', now)).toBe(3)
  })

  it('не уходит в минус, если часы устройства убежали вперёд', () => {
    expect(daysInWork('2026-12-25T12:00:00.000Z', now)).toBe(0)
  })
})
