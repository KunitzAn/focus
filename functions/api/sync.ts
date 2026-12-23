import { and, eq, gt, inArray, sql } from 'drizzle-orm'
import { directions, ideas, subtasks, tasks, userSettings } from '../../db/schema'
import type { AuthedData } from '../_lib/context'
import { getDb, type Db } from '../_lib/db'
import type { Env } from '../_lib/env'
import { error, json, readJson, sameOrigin } from '../_lib/http'

interface WireDirection {
  id: string
  title: string
  note: string | null
  horizon: 'year' | 'someday'
  position: number
  archivedAt: string | null
  createdAt: string
  updatedAt: string
  deletedAt: string | null
}

interface WireIdea {
  id: string
  directionId: string | null
  title: string
  note: string | null
  position: number
  createdAt: string
  updatedAt: string
  deletedAt: string | null
}

interface WireTask {
  id: string
  title: string
  note: string | null
  directionId: string | null
  important: boolean
  dueDate: string | null
  /** HH:MM — время начала; null — дело на день. */
  dueTime: string | null
  /** null — срочность считаем из dueDate; true/false — ручной перебив. */
  urgentManual: boolean | null
  /** Момент «взялась за дело»; null — не в работе. */
  startedAt: string | null
  doneAt: string | null
  inbox: boolean
  position: number
  /** Ручное место в списке; null — по сроку. */
  manualOrder: number | null
  /** Ручное место на «Сегодня»; null — не двигали. */
  todayOrder: number | null
  /** Идея, из которой выросла задача. */
  ideaId: string | null
  repeatRule: string | null
  repeatFrom: string | null
  createdAt: string
  updatedAt: string
  deletedAt: string | null
}

interface WireSubtask {
  id: string
  taskId: string
  title: string
  doneAt: string | null
  position: number
  createdAt: string
  updatedAt: string
  deletedAt: string | null
}

interface WireSetting {
  key: string
  value: string
  createdAt: string
  updatedAt: string
  deletedAt: string | null
}

// GET /api/sync?since=<ISO8601> — отдаёт всё изменённое после `since`
// (пустой/отсутствующий since — первая синхронизация, отдаём всё).
//
// Фильтр идёт по `server_updated_at` (ставит сервер при каждой записи),
// а не по `updated_at` (ставит клиент со своих часов) — иначе офлайн-правка,
// отправленная позже, чем другое устройство успело синхронизироваться, не
// долетит до него: курсор «после X» сравнивался бы со временем на телефоне,
// которое может быть в прошлом относительно X. Грабли из fuel/daylens.
export const onRequestGet: PagesFunction<Env, string, AuthedData> = async (ctx) => {
  const db = getDb(ctx.env)
  const userId = ctx.data.userId
  const since = new URL(ctx.request.url).searchParams.get('since')
  const sinceDate = since ? new Date(since) : null

  const [directionRows, ideaRows, taskRows, subtaskRows, settingRows] = await Promise.all([
    db
      .select()
      .from(directions)
      .where(
        sinceDate
          ? and(eq(directions.userId, userId), gt(directions.serverUpdatedAt, sinceDate))
          : eq(directions.userId, userId),
      ),
    db
      .select()
      .from(ideas)
      .where(sinceDate ? and(eq(ideas.userId, userId), gt(ideas.serverUpdatedAt, sinceDate)) : eq(ideas.userId, userId)),
    db
      .select()
      .from(tasks)
      .where(sinceDate ? and(eq(tasks.userId, userId), gt(tasks.serverUpdatedAt, sinceDate)) : eq(tasks.userId, userId)),
    db
      .select()
      .from(subtasks)
      .where(
        sinceDate
          ? and(eq(subtasks.userId, userId), gt(subtasks.serverUpdatedAt, sinceDate))
          : eq(subtasks.userId, userId),
      ),
    db
      .select()
      .from(userSettings)
      .where(
        sinceDate
          ? and(eq(userSettings.userId, userId), gt(userSettings.serverUpdatedAt, sinceDate))
          : eq(userSettings.userId, userId),
      ),
  ])

  return json({
    serverTime: new Date().toISOString(),
    directions: directionRows.map(wireDirection),
    ideas: ideaRows.map(wireIdea),
    tasks: taskRows.map(wireTask),
    subtasks: subtaskRows.map(wireSubtask),
    settings: settingRows.map(wireSetting),
  })
}

// Строки в том же виде, что отдаёт GET — ими же POST отвечает на
// отклонённые правки (см. `current` ниже).
function wireDirection(d: typeof directions.$inferSelect) {
  return {
    id: d.id,
    title: d.title,
    note: d.note,
    horizon: d.horizon,
    position: d.position,
    archivedAt: d.archivedAt?.toISOString() ?? null,
    createdAt: d.createdAt.toISOString(),
    updatedAt: d.updatedAt.toISOString(),
    deletedAt: d.deletedAt?.toISOString() ?? null,
  }
}

function wireIdea(i: typeof ideas.$inferSelect) {
  return {
    id: i.id,
    directionId: i.directionId,
    title: i.title,
    note: i.note,
    position: i.position,
    createdAt: i.createdAt.toISOString(),
    updatedAt: i.updatedAt.toISOString(),
    deletedAt: i.deletedAt?.toISOString() ?? null,
  }
}

function wireTask(t: typeof tasks.$inferSelect) {
  return {
    id: t.id,
    title: t.title,
    note: t.note,
    directionId: t.directionId,
    important: t.important,
    dueDate: t.dueDate,
    dueTime: t.dueTime,
    urgentManual: t.urgentManual,
    startedAt: t.startedAt?.toISOString() ?? null,
    doneAt: t.doneAt?.toISOString() ?? null,
    inbox: t.inbox,
    position: t.position,
    manualOrder: t.manualOrder,
    todayOrder: t.todayOrder,
    ideaId: t.ideaId,
    repeatRule: t.repeatRule,
    repeatFrom: t.repeatFrom,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
    deletedAt: t.deletedAt?.toISOString() ?? null,
  }
}

function wireSubtask(s: typeof subtasks.$inferSelect) {
  return {
    id: s.id,
    taskId: s.taskId,
    title: s.title,
    doneAt: s.doneAt?.toISOString() ?? null,
    position: s.position,
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
    deletedAt: s.deletedAt?.toISOString() ?? null,
  }
}

function wireSetting(s: typeof userSettings.$inferSelect) {
  return {
    key: s.key,
    value: s.value,
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
    deletedAt: s.deletedAt?.toISOString() ?? null,
  }
}

/**
 * POST /api/sync — принимает то, что клиент пометил dirty, и апсертит.
 * Last-write-wins по updatedAt (клиентское время — сравнение для конфликта
 * правок одной и той же строки, не для курсора синка, см. GET выше).
 *
 * Порядок directions → ideas → tasks → subtasks важен: у ideas и tasks есть
 * FK на direction_id, у tasks ещё и на idea_id, у subtasks — на task_id. Если офлайн завели направление и
 * задачу в нём за одну сессию, всё уезжает одним POST, и родитель должен
 * попасть в базу раньше ребёнка.
 *
 * Падение POST раньше (в fuel) уходило голым 500 без текста — синк висел с
 * «Ждут отправки», а причину было не видно. Текст ошибки базы возвращаем
 * клиенту: он виден в Настройках → «подробнее».
 */
export const onRequestPost: PagesFunction<Env, string, AuthedData> = async (ctx) => {
  try {
    return await handlePost(ctx)
  } catch (err) {
    const cause = err instanceof Error && err.cause instanceof Error ? err.cause.message : null
    const message = cause ?? (err instanceof Error ? err.message : String(err))
    console.error('sync POST failed', err)
    return error(500, `sync_failed: ${message.slice(0, 400)}`)
  }
}

const handlePost: PagesFunction<Env, string, AuthedData> = async (ctx) => {
  if (!sameOrigin(ctx.request, ctx.env.APP_URL)) return error(403, 'forbidden')

  const db = getDb(ctx.env)
  const userId = ctx.data.userId
  const body = await readJson<{
    directions?: WireDirection[]
    ideas?: WireIdea[]
    tasks?: WireTask[]
    subtasks?: WireSubtask[]
    settings?: WireSetting[]
  }>(ctx.request)
  if (!body) return error(400, 'invalid_body')

  const acceptedDirections = await upsertDirections(db, userId, body.directions ?? [])
  const acceptedIdeas = await upsertIdeas(db, userId, body.ideas ?? [])
  const acceptedTasks = await upsertTasks(db, userId, body.tasks ?? [])
  const acceptedSubtasks = await upsertSubtasks(db, userId, body.subtasks ?? [])
  const acceptedSettings = await upsertSettings(db, userId, body.settings ?? [])

  // Отклонённые правки (на сервере версия новее — LWW) отдаём сразу
  // целиком: иначе клиент так и держал бы их «ждущими отправки» вечно —
  // курсор pull уже ушёл дальше, и свежую серверную версию он бы не
  // получил никогда (ловили в fuel: «Ждут отправки: 23»).
  const rejectedIds = (sent: { id: string }[], accepted: string[]) => {
    const ok = new Set(accepted)
    return sent.map((r) => r.id).filter((id) => !ok.has(id))
  }
  const rejDirections = rejectedIds(body.directions ?? [], acceptedDirections)
  const rejIdeas = rejectedIds(body.ideas ?? [], acceptedIdeas)
  const rejTasks = rejectedIds(body.tasks ?? [], acceptedTasks)
  const rejSubtasks = rejectedIds(body.subtasks ?? [], acceptedSubtasks)
  const acceptedKeys = new Set(acceptedSettings)
  const rejSettings = (body.settings ?? []).map((s) => s.key).filter((k) => !acceptedKeys.has(k))

  const [curDirections, curIdeas, curTasks, curSubtasks, curSettings] = await Promise.all([
    rejDirections.length
      ? db.select().from(directions).where(and(eq(directions.userId, userId), inArray(directions.id, rejDirections)))
      : [],
    rejIdeas.length ? db.select().from(ideas).where(and(eq(ideas.userId, userId), inArray(ideas.id, rejIdeas))) : [],
    rejTasks.length ? db.select().from(tasks).where(and(eq(tasks.userId, userId), inArray(tasks.id, rejTasks))) : [],
    rejSubtasks.length
      ? db.select().from(subtasks).where(and(eq(subtasks.userId, userId), inArray(subtasks.id, rejSubtasks)))
      : [],
    rejSettings.length
      ? db.select().from(userSettings).where(and(eq(userSettings.userId, userId), inArray(userSettings.key, rejSettings)))
      : [],
  ])

  return json({
    serverTime: new Date().toISOString(),
    accepted: {
      directions: acceptedDirections,
      ideas: acceptedIdeas,
      tasks: acceptedTasks,
      subtasks: acceptedSubtasks,
      settings: acceptedSettings,
    },
    current: {
      directions: curDirections.map(wireDirection),
      ideas: curIdeas.map(wireIdea),
      tasks: curTasks.map(wireTask),
      subtasks: curSubtasks.map(wireSubtask),
      settings: curSettings.map(wireSetting),
    },
  })
}

/**
 * Один INSERT ... ON CONFLICT ... RETURNING на всю пачку сразу — не select
 * + insert/update на каждую строку: Cloudflare режет Worker на 50-м
 * сабзапросе, а 2–4 запроса на строку упираются в это на первом же десятке
 * задач. `excluded.<col>` — предложенная (INSERT-нутая) версия строки
 * внутри ON CONFLICT DO UPDATE. `server_updated_at` — всегда `now()`, не
 * значение от клиента (см. GET).
 *
 * `setWhere: excluded.updated_at >= <col>`, не строго `>` — иначе повторная
 * отправка уже принятой (но с тем же updatedAt) строки после потерянного
 * ответа сети навсегда застревала бы как dirty: WHERE не срабатывал,
 * UPDATE молча не выполнялся, `.returning()` её не возвращал, id не попадал
 * в accepted — клиент так и не узнавал, что сервер её уже принял, и «Ждут
 * отправки» не обнулялось. Совпадающий updatedAt от ДРУГОГО устройства (не
 * ретрай) статистически невозможен, так что `>=` ничего не портит.
 */
async function upsertDirections(db: Db, userId: number, rows: WireDirection[]): Promise<string[]> {
  if (rows.length === 0) return []
  const accepted = await db
    .insert(directions)
    .values(
      rows.map((d) => ({
        id: d.id,
        userId,
        title: d.title,
        note: d.note,
        horizon: d.horizon,
        position: d.position,
        archivedAt: d.archivedAt ? new Date(d.archivedAt) : null,
        createdAt: new Date(d.createdAt),
        updatedAt: new Date(d.updatedAt),
        serverUpdatedAt: sql`now()`,
        deletedAt: d.deletedAt ? new Date(d.deletedAt) : null,
      })),
    )
    .onConflictDoUpdate({
      target: directions.id,
      set: {
        title: sql`excluded.title`,
        note: sql`excluded.note`,
        horizon: sql`excluded.horizon`,
        position: sql`excluded.position`,
        archivedAt: sql`excluded.archived_at`,
        updatedAt: sql`excluded.updated_at`,
        serverUpdatedAt: sql`now()`,
        deletedAt: sql`excluded.deleted_at`,
      },
      setWhere: sql`${directions.userId} = ${userId} and excluded.updated_at >= ${directions.updatedAt}`,
    })
    .returning({ id: directions.id })
  return accepted.map((r) => r.id)
}

async function upsertIdeas(db: Db, userId: number, rows: WireIdea[]): Promise<string[]> {
  if (rows.length === 0) return []
  const accepted = await db
    .insert(ideas)
    .values(
      rows.map((i) => ({
        id: i.id,
        userId,
        directionId: i.directionId,
        title: i.title,
        note: i.note,
        position: i.position,
        createdAt: new Date(i.createdAt),
        updatedAt: new Date(i.updatedAt),
        serverUpdatedAt: sql`now()`,
        deletedAt: i.deletedAt ? new Date(i.deletedAt) : null,
      })),
    )
    .onConflictDoUpdate({
      target: ideas.id,
      set: {
        directionId: sql`excluded.direction_id`,
        title: sql`excluded.title`,
        note: sql`excluded.note`,
        position: sql`excluded.position`,
        updatedAt: sql`excluded.updated_at`,
        serverUpdatedAt: sql`now()`,
        deletedAt: sql`excluded.deleted_at`,
      },
      setWhere: sql`${ideas.userId} = ${userId} and excluded.updated_at >= ${ideas.updatedAt}`,
    })
    .returning({ id: ideas.id })
  return accepted.map((r) => r.id)
}

async function upsertTasks(db: Db, userId: number, rows: WireTask[]): Promise<string[]> {
  if (rows.length === 0) return []
  const accepted = await db
    .insert(tasks)
    .values(
      rows.map((t) => ({
        id: t.id,
        userId,
        title: t.title,
        note: t.note,
        directionId: t.directionId,
        important: t.important,
        dueDate: t.dueDate,
        urgentManual: t.urgentManual,
        startedAt: t.startedAt ? new Date(t.startedAt) : null,
        doneAt: t.doneAt ? new Date(t.doneAt) : null,
        inbox: t.inbox,
        position: t.position,
        // ?? null: старый клиент поля не шлёт, undefined в insert — это DEFAULT
        dueTime: t.dueTime ?? null,
        manualOrder: t.manualOrder ?? null,
        todayOrder: t.todayOrder ?? null,
        ideaId: t.ideaId ?? null,
        repeatRule: t.repeatRule,
        repeatFrom: t.repeatFrom,
        createdAt: new Date(t.createdAt),
        updatedAt: new Date(t.updatedAt),
        serverUpdatedAt: sql`now()`,
        deletedAt: t.deletedAt ? new Date(t.deletedAt) : null,
      })),
    )
    .onConflictDoUpdate({
      target: tasks.id,
      set: {
        title: sql`excluded.title`,
        note: sql`excluded.note`,
        directionId: sql`excluded.direction_id`,
        important: sql`excluded.important`,
        dueDate: sql`excluded.due_date`,
        dueTime: sql`excluded.due_time`,
        urgentManual: sql`excluded.urgent_manual`,
        startedAt: sql`excluded.started_at`,
        doneAt: sql`excluded.done_at`,
        inbox: sql`excluded.inbox`,
        position: sql`excluded.position`,
        manualOrder: sql`excluded.manual_order`,
        todayOrder: sql`excluded.today_order`,
        ideaId: sql`excluded.idea_id`,
        repeatRule: sql`excluded.repeat_rule`,
        repeatFrom: sql`excluded.repeat_from`,
        updatedAt: sql`excluded.updated_at`,
        serverUpdatedAt: sql`now()`,
        deletedAt: sql`excluded.deleted_at`,
      },
      setWhere: sql`${tasks.userId} = ${userId} and excluded.updated_at >= ${tasks.updatedAt}`,
    })
    .returning({ id: tasks.id })
  return accepted.map((r) => r.id)
}

async function upsertSubtasks(db: Db, userId: number, rows: WireSubtask[]): Promise<string[]> {
  if (rows.length === 0) return []
  const accepted = await db
    .insert(subtasks)
    .values(
      rows.map((s) => ({
        id: s.id,
        userId,
        taskId: s.taskId,
        title: s.title,
        doneAt: s.doneAt ? new Date(s.doneAt) : null,
        position: s.position,
        createdAt: new Date(s.createdAt),
        updatedAt: new Date(s.updatedAt),
        serverUpdatedAt: sql`now()`,
        deletedAt: s.deletedAt ? new Date(s.deletedAt) : null,
      })),
    )
    .onConflictDoUpdate({
      target: subtasks.id,
      set: {
        taskId: sql`excluded.task_id`,
        title: sql`excluded.title`,
        doneAt: sql`excluded.done_at`,
        position: sql`excluded.position`,
        updatedAt: sql`excluded.updated_at`,
        serverUpdatedAt: sql`now()`,
        deletedAt: sql`excluded.deleted_at`,
      },
      setWhere: sql`${subtasks.userId} = ${userId} and excluded.updated_at >= ${subtasks.updatedAt}`,
    })
    .returning({ id: subtasks.id })
  return accepted.map((r) => r.id)
}

/** Ключ настройки и есть её id — своего `id` у таблицы нет, PK составной. */
async function upsertSettings(db: Db, userId: number, rows: WireSetting[]): Promise<string[]> {
  if (rows.length === 0) return []
  const accepted = await db
    .insert(userSettings)
    .values(
      rows.map((s) => ({
        userId,
        key: s.key,
        value: s.value,
        createdAt: new Date(s.createdAt),
        updatedAt: new Date(s.updatedAt),
        serverUpdatedAt: sql`now()`,
        deletedAt: s.deletedAt ? new Date(s.deletedAt) : null,
      })),
    )
    .onConflictDoUpdate({
      target: [userSettings.userId, userSettings.key],
      set: {
        value: sql`excluded.value`,
        updatedAt: sql`excluded.updated_at`,
        serverUpdatedAt: sql`now()`,
        deletedAt: sql`excluded.deleted_at`,
      },
      setWhere: sql`${userSettings.userId} = ${userId} and excluded.updated_at >= ${userSettings.updatedAt}`,
    })
    .returning({ key: userSettings.key })
  return accepted.map((r) => r.key)
}
