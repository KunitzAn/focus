import { db, newId, type Idea, type Task } from './db'
import { runSync } from './sync'

/**
 * Идеи — то, к чему хочется вернуться, но что ещё не план. В матрицу и на
 * «Сегодня» не попадают; в планы уходят задачей (README «Идеи»).
 */

function now(): string {
  return new Date().toISOString()
}

export interface IdeaFields {
  title: string
  note: string | null
  directionId: string | null
}

function newIdea(fields: IdeaFields): Idea {
  const ts = now()
  return {
    id: newId(),
    ...fields,
    position: -Date.now(), // новое — сверху
    createdAt: ts,
    updatedAt: ts,
    deletedAt: null,
    dirty: true,
  }
}

export async function createIdea(title: string): Promise<void> {
  const t = title.trim()
  if (!t) return
  await db.ideas.add(newIdea({ title: t, note: null, directionId: null }))
  void runSync()
}

export async function updateIdea(id: string, patch: Partial<Omit<Idea, 'id' | 'dirty'>>): Promise<void> {
  await db.ideas.update(id, { ...patch, updatedAt: now(), dirty: true })
  void runSync()
}

/** Удаление мягкое. Задачи, выросшие из идеи, остаются. */
export async function deleteIdea(id: string): Promise<void> {
  await updateIdea(id, { deletedAt: now() })
}

export interface IdeaCard {
  idea: Idea
  /** Живые задачи, выросшие из идеи, — и открытые, и сделанные. */
  tasks: Task[]
}

/**
 * «В планах» нигде не хранится — считается: у идеи есть хотя бы одна
 * неудалённая задача. Удалили задачу — идея сама вернулась в список.
 */
export function splitIdeas(ideas: Idea[], tasks: Task[]): { waiting: IdeaCard[]; planned: IdeaCard[] } {
  const cards = ideas
    .filter((i) => !i.deletedAt)
    .sort((a, b) => a.position - b.position || a.createdAt.localeCompare(b.createdAt))
    .map((idea) => ({ idea, tasks: tasks.filter((t) => t.ideaId === idea.id && !t.deletedAt) }))
  return {
    waiting: cards.filter((c) => !c.tasks.length),
    planned: cards.filter((c) => c.tasks.length),
  }
}

/**
 * Задача сама выросла из идеи и других задач у той нет — убирая задачу в
 * идеи, возвращаем ту же идею, а не плодим вторую такую же.
 */
export function ideaToReturn(task: Task, ideas: Idea[], tasks: Task[]): Idea | null {
  const idea = ideas.find((i) => i.id === task.ideaId && !i.deletedAt)
  if (!idea) return null
  return tasks.some((t) => t.ideaId === idea.id && t.id !== task.id && !t.deletedAt) ? null : idea
}

/**
 * Убрать задачу в идеи: идея берёт её текст и направление, сама задача
 * мягко удаляется. Срок и важность идее не нужны, но в удалённой строке они
 * целы, поэтому отмена возвращает задачу как была. Отдаёт функцию отмены.
 */
export async function taskToIdea(task: Task, fields: IdeaFields = task): Promise<() => Promise<void>> {
  const { title, note, directionId } = fields
  const ts = now()
  let created: Idea | null = null
  let returned: Idea | null = null
  // Одной транзакцией: нельзя, чтобы задача удалилась, а идея не появилась.
  await db.transaction('rw', [db.ideas, db.tasks], async () => {
    returned = ideaToReturn(task, await db.ideas.toArray(), await db.tasks.toArray())
    if (returned) {
      await db.ideas.update(returned.id, {
        title,
        note,
        directionId,
        position: -Date.now(),
        updatedAt: ts,
        dirty: true,
      })
    } else {
      created = newIdea({ title, note, directionId })
      await db.ideas.add(created)
    }
    await db.tasks.update(task.id, { deletedAt: ts, updatedAt: ts, dirty: true })
  })
  void runSync()

  return async () => {
    const undoAt = now()
    await db.transaction('rw', [db.ideas, db.tasks], async () => {
      if (returned) await db.ideas.put({ ...returned, updatedAt: undoAt, dirty: true })
      if (created) await db.ideas.update(created.id, { deletedAt: undoAt, updatedAt: undoAt, dirty: true })
      await db.tasks.update(task.id, { deletedAt: null, updatedAt: undoAt, dirty: true })
    })
    void runSync()
  }
}
