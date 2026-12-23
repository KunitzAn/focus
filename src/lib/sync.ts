import { ref } from 'vue'
import { api } from './api'
import { checkSession, me } from './auth'
import { db, type Direction, type Idea, type Setting, type Subtask, type Task } from './db'

const LAST_SYNCED_AT_KEY = 'lastSyncedAt'
const SYNCED_USER_ID_KEY = 'syncedUserId'
const SYNC_SCHEMA_KEY = 'syncSchema'
/**
 * Поднимать при каждом новом синкаемом поле или таблице. Старая версия
 * приложения выбрасывает незнакомое из ответа сервера, но курсор `since`
 * всё равно двигает — и новая версия потом никогда не получит строки,
 * пришедшие до её установки (ловили в fuel: мин/макс границы приехали как
 * `undefined`). Смена номера = один полный pull с заменой всех строк,
 * которые локально не правились (`dirty: false`).
 */
// 2 — появился `startedAt` у задач («в работе»).
// 3 — `manualOrder`: ручное место задачи в списке.
// 4 — `todayOrder`: ручное место на «Сегодня».
// 5 — идеи и `ideaId` у задач.
// 6 — `dueTime`: время начала.
const SYNC_SCHEMA = 6
// Сервер апсертит одним запросом на таблицу — в лимит Cloudflare по
// сабзапросам не упираемся. Резать на части всё равно стоит: одна
// VALUES-пачка в тысячи строк (разбор инбокса после долгого офлайна) — это
// и большое тело запроса, и долгая транзакция.
const PUSH_CHUNK_SIZE = 300

export const syncing = ref(false)
export const lastSyncError = ref<string | null>(null)
export const pendingCount = ref(0)
/** Итог последнего синка — для диагностики в Настройках. */
export const lastSyncReport = ref<{ at: string; sent: number; accepted: number; taken: number } | null>(null)

export interface PendingRow {
  table: string
  label: string
  updatedAt: string
}

/** Что именно ждёт отправки — список в Настройках. */
export async function listPendingRows(): Promise<PendingRow[]> {
  const [directions, ideas, tasks, subtasks, settings] = await Promise.all([
    db.directions.filter((r) => r.dirty).toArray(),
    db.ideas.filter((r) => r.dirty).toArray(),
    db.tasks.filter((r) => r.dirty).toArray(),
    db.subtasks.filter((r) => r.dirty).toArray(),
    db.settings.filter((r) => r.dirty).toArray(),
  ])
  const del = (d: string | null) => (d ? ' (удалено)' : '')
  return [
    ...directions.map((r) => ({ table: 'Направление', label: r.title + del(r.deletedAt), updatedAt: r.updatedAt })),
    ...ideas.map((r) => ({ table: 'Идея', label: r.title + del(r.deletedAt), updatedAt: r.updatedAt })),
    ...tasks.map((r) => ({ table: 'Задача', label: r.title + del(r.deletedAt), updatedAt: r.updatedAt })),
    ...subtasks.map((r) => ({ table: 'Подзадача', label: r.title + del(r.deletedAt), updatedAt: r.updatedAt })),
    ...settings.map((r) => ({ table: 'Настройка', label: r.key + del(r.deletedAt), updatedAt: r.updatedAt })),
  ].sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))
}

interface SyncResponse {
  serverTime: string
  directions: Omit<Direction, 'dirty'>[]
  ideas: Omit<Idea, 'dirty'>[]
  tasks: Omit<Task, 'dirty'>[]
  subtasks: Omit<Subtask, 'dirty'>[]
  settings: Omit<Setting, 'dirty'>[]
}

interface PushResponse {
  serverTime: string
  accepted: {
    directions: string[]
    ideas: string[]
    tasks: string[]
    subtasks: string[]
    settings: string[] // ключи, а не id — своего id у настроек нет
  }
  /** Свежие серверные версии отклонённых правок (на сервере новее). */
  current?: Omit<SyncResponse, 'serverTime'>
}

async function getLastSyncedAt(): Promise<string | null> {
  const row = await db.meta.get(LAST_SYNCED_AT_KEY)
  return row?.value ?? null
}

async function setLastSyncedAt(value: string): Promise<void> {
  await db.meta.put({ key: LAST_SYNCED_AT_KEY, value })
}

/** Чьи задачи лежат на устройстве (после первого синка); null — ничьи. */
export async function getSyncedUserId(): Promise<number | null> {
  const row = await db.meta.get(SYNCED_USER_ID_KEY)
  return row ? Number(row.value) : null
}

/**
 * На устройстве сменился аккаунт. Данные прежнего владельца стираем:
 * держать их локально — это и чужие задачи в списке, и сломанный курсор
 * (`since` от прошлого аккаунта заставляет сервер отдавать только то, что
 * новее чужой синхронизации, то есть почти ничего).
 */
async function resetLocalData(): Promise<void> {
  await db.transaction('rw', [db.directions, db.ideas, db.tasks, db.subtasks, db.settings, db.meta], async () => {
    await db.directions.clear()
    await db.ideas.clear()
    await db.tasks.clear()
    await db.subtasks.clear()
    await db.settings.clear()
    await db.meta.delete(LAST_SYNCED_AT_KEY)
  })
}

/**
 * Обычно берём серверную строку, только если она новее локальной. При
 * полном обновлении (сменился SYNC_SCHEMA) — ещё и равную по времени, если
 * локально её не правили: данные те же, но в локальной копии может не
 * хватать полей, добавленных позже.
 */
function shouldTake(
  local: { updatedAt: string; dirty: boolean } | undefined,
  remote: { updatedAt: string },
  fullRefresh: boolean,
): boolean {
  if (!local) return true
  const localTime = new Date(local.updatedAt).getTime()
  const remoteTime = new Date(remote.updatedAt).getTime()
  if (localTime < remoteTime) return true
  return fullRefresh && !local.dirty && localTime === remoteTime
}

/**
 * Правку отклонил сервер — у него версия новее (LWW). Берём её как есть и
 * снимаем dirty: курсор pull уже ушёл дальше, сама она больше не приедет.
 */
async function takeServerVersions(current: NonNullable<PushResponse['current']>): Promise<void> {
  await db.transaction('rw', [db.directions, db.ideas, db.tasks, db.subtasks, db.settings], async () => {
    for (const r of current.directions) await db.directions.put({ ...r, dirty: false })
    for (const r of current.ideas) await db.ideas.put({ ...r, dirty: false })
    for (const r of current.tasks) await db.tasks.put({ ...r, dirty: false })
    for (const r of current.subtasks) await db.subtasks.put({ ...r, dirty: false })
    for (const r of current.settings) await db.settings.put({ ...r, dirty: false })
  })
}

async function mergePulled(res: SyncResponse, fullRefresh: boolean): Promise<void> {
  await db.transaction('rw', [db.directions, db.ideas, db.tasks, db.subtasks, db.settings], async () => {
    for (const d of res.directions) {
      const local = await db.directions.get(d.id)
      if (shouldTake(local, d, fullRefresh)) await db.directions.put({ ...d, dirty: false })
    }
    for (const i of res.ideas) {
      const local = await db.ideas.get(i.id)
      if (shouldTake(local, i, fullRefresh)) await db.ideas.put({ ...i, dirty: false })
    }
    for (const t of res.tasks) {
      const local = await db.tasks.get(t.id)
      if (shouldTake(local, t, fullRefresh)) await db.tasks.put({ ...t, dirty: false })
    }
    for (const s of res.subtasks) {
      const local = await db.subtasks.get(s.id)
      if (shouldTake(local, s, fullRefresh)) await db.subtasks.put({ ...s, dirty: false })
    }
    for (const s of res.settings) {
      const local = await db.settings.get(s.key)
      if (shouldTake(local, s, fullRefresh)) await db.settings.put({ ...s, dirty: false })
    }
  })
}

interface PushChunk {
  directions: Direction[]
  ideas: Idea[]
  tasks: Task[]
  subtasks: Subtask[]
  settings: Setting[]
}

/**
 * Directions и ideas режутся впереди tasks по тому же индексу, tasks —
 * впереди subtasks: у задач FK на direction_id и idea_id, у подзадач — на task_id, а сервер
 * обрабатывает их в этом порядке внутри одного запроса (см.
 * functions/api/sync.ts). Для обычных объёмов (десятки строк) родитель и
 * ребёнок всегда попадают в один и тот же или более ранний чанк.
 */
function chunkPush(
  directionsArr: Direction[],
  ideasArr: Idea[],
  tasksArr: Task[],
  subtasksArr: Subtask[],
  settingsArr: Setting[],
): PushChunk[] {
  const max = Math.max(directionsArr.length, ideasArr.length, tasksArr.length, subtasksArr.length, settingsArr.length)
  if (max === 0) return [{ directions: [], ideas: [], tasks: [], subtasks: [], settings: [] }]
  const chunks: PushChunk[] = []
  for (let i = 0; i < max; i += PUSH_CHUNK_SIZE) {
    chunks.push({
      directions: directionsArr.slice(i, i + PUSH_CHUNK_SIZE),
      ideas: ideasArr.slice(i, i + PUSH_CHUNK_SIZE),
      tasks: tasksArr.slice(i, i + PUSH_CHUNK_SIZE),
      subtasks: subtasksArr.slice(i, i + PUSH_CHUNK_SIZE),
      settings: settingsArr.slice(i, i + PUSH_CHUNK_SIZE),
    })
  }
  return chunks
}

async function updatePendingCount(): Promise<void> {
  const [directions, ideas, tasks, subtasks, settings] = await Promise.all([
    db.directions.toArray(),
    db.ideas.toArray(),
    db.tasks.toArray(),
    db.subtasks.toArray(),
    db.settings.toArray(),
  ])
  pendingCount.value = [...directions, ...ideas, ...tasks, ...subtasks, ...settings].filter((r) => r.dirty).length
}

/**
 * Пуляет и подтягивает изменения. Не блокирует запись, если не вышло — это
 * фоновая операция, вызывающий код её не ждёт как условие для UI.
 *
 * Вызовов `runSync()` много (старт приложения, каждая правка, вход,
 * триггеры online/visibilitychange), и они накладываются друг на друга.
 * Повторный вызов, заставший идущий синк, не должен возвращать промис,
 * который резолвится сразу: экран, ждущий первой подтяжки, считал бы себя
 * готовым раньше, чем данные долетели до Dexie, и мог бы затереть
 * настроенное (ровно это поймали в fuel). Конкурентные вызовы ждут ТОТ ЖЕ
 * промис, что и уже идущий синк.
 */
let inFlight: Promise<void> | null = null
// Вызов, заставший идущий синк, не теряется: правка, сохранённая после
// того, как текущий синк уже собрал «грязные» строки, иначе ждала бы
// следующего повода (переключение вкладки, сеть). Такой вызов ставит флаг,
// и сразу после текущего синка идёт ещё один.
let rerunRequested = false

export function runSync(): Promise<void> {
  if (inFlight) {
    rerunRequested = true
    return inFlight
  }
  inFlight = (async () => {
    do {
      rerunRequested = false
      await runSyncOnce()
    } while (rerunRequested)
  })().finally(() => {
    inFlight = null
  })
  return inFlight
}

async function runSyncOnce(): Promise<void> {
  syncing.value = true
  lastSyncError.value = null

  try {
    const session = me.value ?? (await checkSession())
    if (!session) return // не вошли — синк просто не выполняется, это ок

    const previousUserId = await getSyncedUserId()
    const switchedAccount = previousUserId !== null && previousUserId !== session.userId
    if (switchedAccount) await resetLocalData()

    // Курсор есть, а владельца не записывали — самый первый синк вообще.
    // Сбрасываем курсор: локальные строки не трогаем, среди них могут быть
    // неотправленные, и терять их нельзя.
    if (!switchedAccount && previousUserId === null && (await getLastSyncedAt()) !== null) {
      await db.meta.delete(LAST_SYNCED_AT_KEY)
    }

    const fullRefresh = (await db.meta.get(SYNC_SCHEMA_KEY))?.value !== String(SYNC_SCHEMA)
    if (fullRefresh) await db.meta.delete(LAST_SYNCED_AT_KEY)

    const since = await getLastSyncedAt()
    const pulled = await api.get<SyncResponse>(`/api/sync${since ? `?since=${encodeURIComponent(since)}` : ''}`)
    await mergePulled(pulled, fullRefresh)

    const dirtyDirections = (await db.directions.toArray()).filter((r) => r.dirty)
    const dirtyIdeas = (await db.ideas.toArray()).filter((r) => r.dirty)
    const dirtyTasks = (await db.tasks.toArray()).filter((r) => r.dirty)
    const dirtySubtasks = (await db.subtasks.toArray()).filter((r) => r.dirty)
    const dirtySettings = (await db.settings.toArray()).filter((r) => r.dirty)

    const acceptedDirections = new Set<string>()
    const acceptedIdeas = new Set<string>()
    const acceptedTasks = new Set<string>()
    const acceptedSubtasks = new Set<string>()
    const acceptedSettings = new Set<string>()
    let latestServerTime = pulled.serverTime
    let sent = 0
    let taken = 0

    for (const chunk of chunkPush(dirtyDirections, dirtyIdeas, dirtyTasks, dirtySubtasks, dirtySettings)) {
      const size = Object.values(chunk).reduce((n, rows) => n + rows.length, 0)
      if (size === 0) continue
      sent += size
      const pushed = await api.post<PushResponse>('/api/sync', chunk)
      pushed.accepted.directions.forEach((id) => acceptedDirections.add(id))
      pushed.accepted.ideas.forEach((id) => acceptedIdeas.add(id))
      pushed.accepted.tasks.forEach((id) => acceptedTasks.add(id))
      pushed.accepted.subtasks.forEach((id) => acceptedSubtasks.add(id))
      pushed.accepted.settings.forEach((key) => acceptedSettings.add(key))
      if (pushed.current) {
        await takeServerVersions(pushed.current)
        taken += Object.values(pushed.current).reduce((n, rows) => n + rows.length, 0)
      }
      latestServerTime = pushed.serverTime
    }

    await db.directions.where('id').anyOf([...acceptedDirections]).modify({ dirty: false })
    await db.ideas.where('id').anyOf([...acceptedIdeas]).modify({ dirty: false })
    await db.tasks.where('id').anyOf([...acceptedTasks]).modify({ dirty: false })
    await db.subtasks.where('id').anyOf([...acceptedSubtasks]).modify({ dirty: false })
    await db.settings.where('key').anyOf([...acceptedSettings]).modify({ dirty: false })

    await setLastSyncedAt(latestServerTime)
    await db.meta.put({ key: SYNCED_USER_ID_KEY, value: String(session.userId) })
    await db.meta.put({ key: SYNC_SCHEMA_KEY, value: String(SYNC_SCHEMA) })
    lastSyncReport.value = {
      at: new Date().toISOString(),
      sent,
      accepted:
        acceptedDirections.size + acceptedIdeas.size + acceptedTasks.size + acceptedSubtasks.size + acceptedSettings.size,
      taken,
    }
  } catch (err) {
    lastSyncError.value = err instanceof Error ? err.message : 'sync_failed'
  } finally {
    await updatePendingCount()
    syncing.value = false
  }
}

let triggersInstalled = false

/**
 * Триггеры ретрая: online и visibilitychange — обязательный путь синка на
 * iOS Safari, Background Sync API там нет.
 */
export function installSyncTriggers(): void {
  if (triggersInstalled) return
  triggersInstalled = true

  void updatePendingCount()

  window.addEventListener('online', () => void runSync())
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void runSync()
  })
}
