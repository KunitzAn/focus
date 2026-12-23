import { describe, expect, it } from 'vitest'
import type { Task } from './db'
import { byDue, byTime, byToday, daysInWork, isTimed, orderForDrop, pinsForDrop, todayBlockOf } from './tasks'

function task(fields: Partial<Task> = {}): Task {
  return {
    id: Math.random().toString(36),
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

  it('в один день: сначала по часам, потом дела без времени; вчерашнее выше', () => {
    const list = [
      task({ title: 'весь день', dueDate: '2027-01-15', position: -5 }),
      task({ title: 'вечер', dueDate: '2027-01-15', dueTime: '23:59' }),
      task({ title: 'полночь', dueDate: '2027-01-15', dueTime: '00:00' }),
      task({ title: 'утро', dueDate: '2027-01-15', dueTime: '09:05' }),
      task({ title: 'накануне', dueDate: '2027-01-14' }),
    ]
    expect(list.sort(byDue).map((t) => t.title)).toEqual(['накануне', 'полночь', 'утро', 'вечер', 'весь день'])
  })

  it('задачи без срока сохраняют ручной порядок', () => {
    const list = [task({ title: 'вторая', position: 2 }), task({ title: 'первая', position: 1 })]
    expect(list.sort(byDue).map((t) => t.title)).toEqual(['первая', 'вторая'])
  })
})

describe('orderForDrop и ручной порядок', () => {
  const sorted = (list: Task[]) => [...list].sort(byDue).map((t) => t.title)

  /**
   * Ровно то, на что жаловались: в «Делать» срок есть у всех, и карточка
   * не переставлялась — дата перебивала ручное место.
   */
  it('задачу можно поставить выше просроченной', () => {
    const overdue = task({ title: 'просрочена', dueDate: '2026-12-20' })
    const today = task({ title: 'сегодня', dueDate: '2026-12-22' })
    const later = task({ title: 'через неделю', dueDate: '2026-12-29' })
    const list = [overdue, today, later]
    expect(sorted(list)).toEqual(['просрочена', 'сегодня', 'через неделю'])

    // Тащим «через неделю» на самый верх: соседи без неё, место 0.
    const siblings = [overdue, today]
    later.manualOrder = orderForDrop(siblings, 0)
    expect(sorted(list)).toEqual(['через неделю', 'просрочена', 'сегодня'])
  })

  it('между двумя задачами со сроком — встаёт ровно между ними', () => {
    const a = task({ title: 'a', dueDate: '2026-12-20' })
    const b = task({ title: 'b', dueDate: '2026-12-21' })
    const c = task({ title: 'c', dueDate: '2026-12-30' })
    c.manualOrder = orderForDrop([a, b], 1)
    expect(sorted([a, b, c])).toEqual(['a', 'c', 'b'])
  })

  it('задачу без срока можно поставить выше задач со сроком', () => {
    const dated = task({ title: 'со сроком', dueDate: '2026-12-22' })
    const free = task({ title: 'без срока', position: -5 })
    free.manualOrder = orderForDrop([dated], 0)
    expect(sorted([dated, free])).toEqual(['без срока', 'со сроком'])
  })

  it('в конец — ниже последнего', () => {
    const a = task({ title: 'a', dueDate: '2026-12-20' })
    const b = task({ title: 'b', position: 3 })
    const moved = task({ title: 'moved', dueDate: '2026-12-19' })
    moved.manualOrder = orderForDrop([a, b], 2)
    expect(sorted([a, b, moved])).toEqual(['a', 'b', 'moved'])
  })

  it('в пустой список — ручного места нет, встаёт по сроку', () => {
    expect(orderForDrop([], 0)).toBeNull()
  })

  it('без ручного места новые задачи встают по сроку, а не в конец', () => {
    const pinned = task({ title: 'закреплена', dueDate: '2026-12-29' })
    const a = task({ title: 'a', dueDate: '2026-12-20' })
    pinned.manualOrder = orderForDrop([a], 0) // выше a
    const fresh = task({ title: 'новая', dueDate: '2026-12-25' })
    expect(sorted([pinned, a, fresh])).toEqual(['закреплена', 'a', 'новая'])
  })

  it('строка без поля manualOrder (сохранена до его появления) сортируется по сроку', () => {
    const legacy = task({ title: 'старая', dueDate: '2026-12-25' }) as Partial<Task> & Task
    delete (legacy as Partial<Task>).manualOrder
    const a = task({ title: 'a', dueDate: '2026-12-20' })
    expect(sorted([legacy, a])).toEqual(['a', 'старая'])
  })
})

describe('порядок на «Сегодня»', () => {
  const day = '2026-12-23'
  const sorted = (list: Task[]) => [...list].sort(byToday)
  const titles = (list: Task[]) => sorted(list).map((t) => t.title)
  /** Бросок: применяем новые места так же, как reorderToday. */
  function drop(list: Task[], moved: Task, index: number): Map<string, number> {
    const changes = pinsForDrop(sorted(list), moved, index)
    for (const t of list) t.todayOrder = changes.get(t.id) ?? t.todayOrder
    return changes
  }
  function sample() {
    const star = task({ title: 'звезда', dueDate: day, important: true, position: 9 })
    const b = task({ title: 'b', dueDate: day, position: 1 })
    const c = task({ title: 'c', dueDate: day, position: 2 })
    return { star, b, c, list: [c, b, star] }
  }

  it('передвинутое, потом звёзды, потом остальное', () => {
    const { c, list } = sample()
    expect(titles(list)).toEqual(['звезда', 'b', 'c'])
    c.todayOrder = 1
    expect(titles(list)).toEqual(['c', 'звезда', 'b'])
  })

  it('звезда важнее более раннего срока', () => {
    const early = task({ title: 'ранняя', dueDate: '2026-12-01' })
    const star = task({ title: 'звезда', dueDate: '2026-12-20', important: true })
    expect(titles([early, star])).toEqual(['звезда', 'ранняя'])
  })

  it('бросок наверх закрепляет только саму задачу', () => {
    const { c, list } = sample()
    expect(drop(list, c, 0).size).toBe(1)
    expect(titles(list)).toEqual(['c', 'звезда', 'b'])
  })

  it('задача встаёт ровно туда, куда бросили, — и при одинаковом сроке', () => {
    for (const title of ['звезда', 'b', 'c']) {
      for (let index = 0; index < 3; index++) {
        const { list } = sample()
        const moved = list.find((t) => t.title === title)!
        const expected = titles(list).filter((t) => t !== title)
        expected.splice(index, 0, title)
        drop(list, moved, index)
        expect(titles(list)).toEqual(expected)
      }
    }
  })

  it('повторные броски и совпавшие места не ломают порядок', () => {
    const { star, b, c, list } = sample()
    b.todayOrder = 1
    c.todayOrder = 1 // приехали из разных блоков
    drop(list, star, 1)
    expect(titles(list)).toEqual(['b', 'звезда', 'c'])
    drop(list, c, 0)
    expect(titles(list)).toEqual(['c', 'b', 'звезда'])
  })

  it('вернули на то же место — ничего не закрепляем', () => {
    const { b, list } = sample()
    expect(drop(list, b, 1).size).toBe(0)
  })

  it('строка без поля todayOrder считается непередвинутой', () => {
    const { b, c, list } = sample()
    delete (b as Partial<Task>).todayOrder
    c.todayOrder = 1
    expect(titles(list)).toEqual(['c', 'звезда', 'b'])
  })
})

describe('блок на «Сегодня»', () => {
  const block = (fields: Partial<Task>) => todayBlockOf(task(fields), '2026-12-23', ['2026-12-24'])
  const startedAt = '2026-12-23T09:00:00.000Z'

  it('решает срок', () => {
    expect(block({ dueDate: '2026-12-22', dueTime: '10:00' })).toBe('overdue')
    expect(block({ dueDate: '2026-12-23', dueTime: '10:00' })).toBe('timed')
    expect(block({ dueDate: '2026-12-23' })).toBe('today')
    expect(block({ dueDate: '2026-12-24' })).toBe('ahead')
    expect(block({ dueDate: '2026-12-30', important: true })).toBeNull()
    expect(block({ important: true })).toBe('important')
    expect(block({ important: true, inbox: true })).toBeNull()
    expect(block({})).toBeNull()
  })

  it('«в работе» ни блок, ни порядок не меняет', () => {
    const places: Partial<Task>[] = [
      { dueDate: '2026-12-22' },
      { dueDate: '2026-12-23', dueTime: '10:00' },
      { dueDate: '2026-12-23' },
      { dueDate: '2026-12-24' },
      { important: true },
    ]
    for (const fields of places) expect(block({ ...fields, startedAt })).toBe(block(fields))

    const a = task({ title: 'первая', dueDate: '2026-12-23', position: 1 })
    const b = task({ title: 'вторая', dueDate: '2026-12-23', position: 2, startedAt })
    expect([b, a].sort(byToday).map((t) => t.title)).toEqual(['первая', 'вторая'])
  })

  it('начатое, которого на экране не было бы, стоит в «На сегодня» после сегодняшних', () => {
    expect(block({ startedAt })).toBe('today')
    expect(block({ startedAt, dueDate: '2026-12-30' })).toBe('today')
    const due = task({ title: 'сегодня', dueDate: '2026-12-23' })
    const undated = task({ title: 'без срока', startedAt, position: -100 })
    expect([undated, due].sort(byToday).map((t) => t.title)).toEqual(['сегодня', 'без срока'])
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

describe('дела на время', () => {
  it('идут по дню и часам, звезда и ручное место не влияют', () => {
    const list = [
      task({ title: 'вс', dueDate: '2026-12-27', dueTime: '08:00' }),
      task({ title: 'сб вечер', dueDate: '2026-12-26', dueTime: '19:00', important: true, todayOrder: 1 }),
      task({ title: 'сб утро', dueDate: '2026-12-26', dueTime: '09:30', manualOrder: 1e9 }),
    ]
    expect(list.sort(byTime).map((t) => t.title)).toEqual(['сб утро', 'сб вечер', 'вс'])
  })

  it('строка без поля dueTime — обычное дело на день', () => {
    const legacy = task({ dueDate: '2026-12-26' })
    delete (legacy as Partial<Task>).dueTime
    expect(isTimed(legacy)).toBe(false)
    expect(isTimed(task({ dueDate: '2026-12-26', dueTime: '09:30' }))).toBe(true)
  })
})
