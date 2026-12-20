import { ref } from 'vue'
import { api, ApiError } from './api'

export interface Me {
  userId: number
  email: string
}

/**
 * Кто вошёл на этом устройстве. Хранится локально и переживает перезапуск:
 * офлайн ответа `/api/me` нет, а знать, чей это аккаунт, приложению всё
 * равно надо — иначе в Настройках «не вошли» при полном списке своих задач
 * (поймали на телефоне в авиарежиме).
 *
 * Это кэш, а не доказательство сессии: доступ к данным всё так же решает
 * кука и ответ сервера. Протухшую сессию ловит `checkSession` — приходит
 * 401, кэш стирается, `signedOut` уводит на вход.
 */
const ME_KEY = 'focus:me'

function cacheMe(value: Me | null): void {
  try {
    if (value) localStorage.setItem(ME_KEY, JSON.stringify(value))
    else localStorage.removeItem(ME_KEY)
  } catch {
    // нет хранилища (приватный режим, почищенные данные сайта) — не страшно
  }
}

function readCachedMe(): Me | null {
  try {
    const raw = localStorage.getItem(ME_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<Me>
    // Проверяем поля, а не доверяем: в localStorage мог остаться мусор от
    // прошлых версий, а `me` с кривым userId сломал бы сброс при смене
    // аккаунта в sync.ts.
    if (typeof parsed.userId !== 'number' || typeof parsed.email !== 'string') return null
    return { userId: parsed.userId, email: parsed.email }
  } catch {
    return null
  }
}

// Модульный синглтон-стейт — сессия одна на всё приложение,
// Pinia ради одного объекта не нужна.
export const me = ref<Me | null>(readCachedMe())
export const authChecked = ref(false)
/**
 * Сервер точно сказал «не вошли» (401) или нажали «Выйти». Не путать с
 * `me === null`: так бывает и офлайн, когда сессию просто не проверить —
 * по этому флагу роутер отправляет на экран входа (router.ts).
 */
export const signedOut = ref(false)

/** Единственная точка, где меняется `me` — чтобы кэш не разъезжался с ним. */
export function setMe(value: Me | null): void {
  me.value = value
  cacheMe(value)
}

export async function checkSession(): Promise<Me | null> {
  try {
    setMe(await api.get<Me>('/api/me'))
    signedOut.value = false
  } catch (err) {
    // Сбрасываем только на настоящий «не вошли» (401). Нет сети/таймаут —
    // не повод разлогинивать: оставляем то, что уже знали.
    if (err instanceof ApiError && err.status === 401) {
      setMe(null)
      signedOut.value = true
    }
  } finally {
    authChecked.value = true
  }
  return me.value
}

export async function requestLoginCode(email: string): Promise<void> {
  await api.post('/api/auth/request-code', { email })
}

export async function verifyLoginCode(email: string, code: string): Promise<void> {
  const user = await api.post<Me>('/api/auth/verify-code', { email, code })
  setMe(user)
  authChecked.value = true
  signedOut.value = false
  // Почту берём из ответа, а не из поля ввода: сервер приводит её к
  // нижнему регистру, и подставлять потом надо ровно то, что он знает.
  rememberEmail(user.email)
}

// Почта последнего успешного входа — подставляется в форму входа на этом
// устройстве. Удобство, не данные: localStorage может быть недоступен
// (приватный режим, почищенные данные сайта) — тогда просто пустое поле.
const LAST_EMAIL_KEY = 'focus:lastLoginEmail'

function rememberEmail(email: string): void {
  try {
    localStorage.setItem(LAST_EMAIL_KEY, email)
  } catch {
    // нет хранилища — не страшно
  }
}

export function lastLoginEmail(): string {
  try {
    return localStorage.getItem(LAST_EMAIL_KEY) ?? ''
  } catch {
    return ''
  }
}

export async function logout(): Promise<void> {
  await api.post('/api/auth/logout')
  setMe(null)
  signedOut.value = true
}
