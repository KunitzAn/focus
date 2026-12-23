import { describe, expect, it } from 'vitest'
import type { Idea, Task } from './db'
import { ideaToReturn, splitIdeas } from './ideas'

const idea = (id: string, fields: Partial<Idea> = {}) =>
  ({ id, title: id, position: 0, createdAt: '', deletedAt: null, ...fields }) as Idea
const task = (id: string, ideaId: string | null, fields: Partial<Task> = {}) =>
  ({ id, ideaId, deletedAt: null, doneAt: null, ...fields }) as Task
const ids = (cards: { idea: Idea }[]) => cards.map((c) => c.idea.id)

describe('splitIdeas', () => {
  it('идея с живой задачей — в планах, даже если задача сделана', () => {
    const { waiting, planned } = splitIdeas(
      [idea('a'), idea('b'), idea('c')],
      [task('1', 'a'), task('2', 'b', { doneAt: '2026-12-23' })],
    )
    expect(ids(waiting)).toEqual(['c'])
    expect(ids(planned)).toEqual(['a', 'b'])
  })

  it('задачу удалили — идея вернулась в список', () => {
    const { waiting } = splitIdeas([idea('a')], [task('1', 'a', { deletedAt: '2026-12-23' })])
    expect(ids(waiting)).toEqual(['a'])
  })

  it('удалённых не показывает, новые сверху', () => {
    const { waiting } = splitIdeas(
      [idea('старая', { position: -1 }), idea('новая', { position: -2 }), idea('x', { deletedAt: '2026-12-23' })],
      [],
    )
    expect(ids(waiting)).toEqual(['новая', 'старая'])
  })
})

describe('ideaToReturn', () => {
  const t = task('1', 'a')
  it('возвращает исходную идею единственной задачи', () => {
    expect(ideaToReturn(t, [idea('a')], [t])?.id).toBe('a')
  })
  it('null, если из идеи выросли и другие задачи', () => {
    expect(ideaToReturn(t, [idea('a')], [t, task('2', 'a')])).toBeNull()
  })
  it('null, если идеи нет, она удалена или поля ещё не было', () => {
    expect(ideaToReturn(task('1', null), [idea('a')], [])).toBeNull()
    expect(ideaToReturn(t, [idea('a', { deletedAt: '2026-12-23' })], [t])).toBeNull()
    expect(ideaToReturn({ id: '1' } as Task, [idea('a')], [])).toBeNull()
  })
})
