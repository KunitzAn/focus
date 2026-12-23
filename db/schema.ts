import { bigint, boolean, doublePrecision, index, integer, pgTable, primaryKey, serial, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core'

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  email: text('email').notNull().unique(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

/**
 * Коды входа (6 цифр, приходят в письме, вводятся в приложении).
 * Хранится хеш, не сам код — как с паролем. Не ссылка: Resend заворачивает
 * ссылки в click-tracking редирект, который рвётся сам по себе
 * (см. README daylens, раздел «Авторизация» — то же решение здесь).
 */
export const loginCodes = pgTable(
  'login_codes',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    codeHash: text('code_hash').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    /** Неверных попыток ввода — код 6 цифр, короткий TTL один перебор не спасёт. */
    attempts: integer('attempts').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('login_codes_hash_uidx').on(t.codeHash)],
)

/**
 * Passkey (WebAuthn). Второй способ входа рядом с кодом на почту, не вместо:
 * ключ живёт в связке ключей iCloud, то есть переживает удаление приложения и
 * очистку данных Safari — ровно то, чего не умеет ни одно веб-хранилище.
 *
 * Приватного ключа тут нет и быть не может — он не покидает устройство. Мы
 * храним публичный, им только проверяется подпись; утечка этой таблицы не даёт
 * войти ни за кого.
 */
export const passkeys = pgTable(
  'passkeys',
  {
    /** credential ID от аутентификатора, base64url. */
    id: text('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    publicKey: text('public_key').notNull(),
    /**
     * Счётчик подписей — защита от клонированного аутентификатора. bigint, а не
     * integer: по спеке это uint32, а он не влезает в знаковый int4. Платформенные
     * passkey (Face ID) всегда шлют 0, но закладываться на это нельзя — ключ могут
     * завести и с внешнего USB-токена.
     */
    counter: bigint('counter', { mode: 'number' }).notNull().default(0),
    /** JSON-массив: по нему браузер подсказывает, где искать ключ (internal, hybrid…). */
    transports: text('transports'),
    /** Для списка в настройках — иначе непонятно, какой ключ удаляешь. */
    label: text('label'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
  },
  (t) => [index('passkeys_user_idx').on(t.userId)],
)

/** Только для rate-limit проверки в API — не читается фронтендом. */
export const loginCodeRequests = pgTable('login_code_requests', {
  id: serial('id').primaryKey(),
  email: text('email').notNull(),
  ip: text('ip').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

/**
 * Общие для всех синкаемых таблиц колонки времени:
 * - `updatedAt` — ставит клиент, по нему решается last-write-wins при push
 *   (конфликт правок одной строки на двух устройствах)
 * - `serverUpdatedAt` — ставит **сервер** при каждой записи (`now()` в
 *   upsert, не значение от клиента). Pull идёт по ней (`?since=`), а не по
 *   `updatedAt` — иначе офлайн-правка, отправленная позже, чем другое
 *   устройство успело синхронизироваться, не долетит до него: курсор
 *   «после X» сравнивался бы с временем на телефоне, а не с моментом,
 *   когда сервер её реально увидел. См. PLAN.md, этап 1.1
 * - `deletedAt` — мягкое удаление, нужно синку, чтобы отличить «удалено на
 *   другом устройстве» от «ещё не доехало сюда»
 */
const syncColumns = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  serverUpdatedAt: timestamp('server_updated_at', { withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
}

/**
 * Направления — глобальные планы и хотелки, «зачем» для задач.
 * См. README «Функционал» → «Направления».
 */
export const directions = pgTable(
  'directions',
  {
    id: text('id').primaryKey(), // uuid, генерирует клиент — тот же id, что и в Dexie
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    note: text('note'),
    /** 'year' — в этом году; 'someday' — когда-нибудь. Дедлайнов у направлений нет. */
    horizon: text('horizon').notNull().default('year'),
    /**
     * Ручной порядок в списке. double precision, а не real: у real (float4)
     * около 7 значащих цифр, а позиция новых — `-Date.now()` (13 цифр), и
     * задачи, созданные с разницей в пару минут, сливались в одно число.
     * Дробное, а не integer: вставка между соседями —
     * это среднее их позиций, без перенумерации всего списка (и, что важнее
     * для синка, без правки чужих строк, которых на этом устройстве может
     * не быть).
     */
    position: doublePrecision('position').notNull().default(0),
    /** Убрано в архив — задачи остаются, карточка уходит из списка. */
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    ...syncColumns,
  },
  (t) => [index('directions_user_sync_idx').on(t.userId, t.serverUpdatedAt)],
)

/**
 * Идеи — то, к чему хочется вернуться, но что ещё не план: без срока,
 * важности и «сделано». Отдельная таблица, а не флаг у задачи, — чтобы идеи
 * не приходилось исключать из каждого списка и счётчика (README «Идеи»).
 */
export const ideas = pgTable(
  'ideas',
  {
    id: text('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    directionId: text('direction_id').references(() => directions.id),
    title: text('title').notNull(),
    note: text('note'),
    position: doublePrecision('position').notNull().default(0),
    ...syncColumns,
  },
  (t) => [index('ideas_user_sync_idx').on(t.userId, t.serverUpdatedAt)],
)

/**
 * Задачи. Квадрант матрицы здесь НЕ хранится — он вычисляется на клиенте из
 * `important` и срочности, а срочность — из `dueDate` (см. README «Срочность
 * считается сама»). Иначе матрицу пришлось бы руками поддерживать в
 * актуальном состоянии, и она бы протухла.
 */
export const tasks = pgTable(
  'tasks',
  {
    id: text('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    note: text('note'),
    /** Одно направление, необязательно. Вместо тегов — см. README. */
    directionId: text('direction_id').references(() => directions.id),
    important: boolean('important').notNull().default(false),
    /** YYYY-MM-DD, локальная дата клиента. Пусто — задача без срока. */
    dueDate: text('due_date'),
    /**
     * HH:MM, местное время начала — «запись к косметологу в 15:30». Без
     * часового пояса намеренно: это время на часах там, где я нахожусь.
     * Пусто — просто дело на день. Без `due_date` не бывает.
     */
    dueTime: text('due_time'),
    /**
     * Ручной перебив срочности: true — «горит», хотя даты нет; false — «не
     * горит», хотя дата близко. null (обычный случай) — считаем из dueDate.
     */
    urgentManual: boolean('urgent_manual'),
    /**
     * «Сейчас в работе»: отметка времени, а не флажок. Дата даёт то, чего
     * флажок не даёт, — «взялась четыре дня назад», то есть видно начатое и
     * брошенное (README «В работе»).
     */
    startedAt: timestamp('started_at', { withTimezone: true }),
    doneAt: timestamp('done_at', { withTimezone: true }),
    /** Ещё не разобрана: прилетела в инбокс одним полем, без важности и даты. */
    inbox: boolean('inbox').notNull().default(true),
    position: doublePrecision('position').notNull().default(0),
    /**
     * Место, куда задачу поставили руками (перетаскиванием). Пусто — место
     * считается само: по сроку, а без срока — по `position`. Ручное место
     * сильнее даты: перетащила выше просроченной — там и стоит
     * (README «Порядок задач»).
     */
    manualOrder: doublePrecision('manual_order'),
    /**
     * Ручное место внутри блока на «Сегодня» (1, 2, 3…); пусто — не двигали.
     * Отдельно от `manual_order`: то место — в матрице (README «Порядок на
     * „Сегодня“»).
     */
    todayOrder: integer('today_order'),
    /** Из какой идеи выросла задача; пусто — завели сразу задачей. */
    ideaId: text('idea_id').references(() => ideas.id),
    /**
     * Повтор: 'daily' | 'everyN:3' | 'weekly:1,3,5' (1 — понедельник) |
     * 'monthly:15'. Пусто — разовая. Следующая задача создаётся при закрытии
     * текущей, по одной вперёд — серию на год не плодим (README «Повторы»).
     */
    repeatRule: text('repeat_rule'),
    /** От какой даты считать следующее срабатывание. */
    repeatFrom: text('repeat_from'),
    ...syncColumns,
  },
  (t) => [index('tasks_user_sync_idx').on(t.userId, t.serverUpdatedAt)],
)

/** Чеклист внутри задачи. Один уровень, без вложенности — см. README. */
export const subtasks = pgTable(
  'subtasks',
  {
    id: text('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    taskId: text('task_id')
      .notNull()
      .references(() => tasks.id),
    title: text('title').notNull(),
    doneAt: timestamp('done_at', { withTimezone: true }),
    position: doublePrecision('position').notNull().default(0),
    ...syncColumns,
  },
  (t) => [index('subtasks_user_sync_idx').on(t.userId, t.serverUpdatedAt)],
)

/**
 * Настройки пользователя — key/value, синкаются вместе со всем остальным
 * (порог срочности в днях, через сколько недель направление считать
 * голодающим). Отдельная таблица с колонкой на каждую настройку означала бы
 * миграцию на каждую новую галочку.
 */
export const userSettings = pgTable(
  'user_settings',
  {
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    key: text('key').notNull(),
    value: text('value').notNull(),
    ...syncColumns,
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.key] }), // своего id нет — ключ и есть id
    index('user_settings_user_sync_idx').on(t.userId, t.serverUpdatedAt),
  ],
)
