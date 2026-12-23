import { computed, ref, type ComputedRef } from 'vue'
import { withClosing } from './closing'
import { db, type Task } from './db'
import { useLiveQuery } from './useLiveQuery'

/**
 * Все задачи для экрана. Последний ответ базы помним: иначе при каждом
 * переключении вкладки список на миг был бы пустым, и карточки появлялись
 * бы с анимацией, хотя ничего не изменилось.
 */
let last: Task[] = []

/** База ответила хотя бы раз. До этого «На сегодня ничего» — неправда. */
export const tasksReady = ref(false)

async function read(): Promise<Task[]> {
  last = await db.tasks.toArray()
  tasksReady.value = true
  return last
}

export function useTasks(): ComputedRef<Task[]> {
  const rows = useLiveQuery<Task[]>(read, last)
  return computed(() => withClosing(rows.value))
}
