import { watch } from 'vue'
import { createRouter, createWebHistory } from 'vue-router'
import { checkSession, me, signedOut } from './lib/auth'
import { getSyncedUserId } from './lib/sync'
import LoginView from './views/LoginView.vue'
import SettingsView from './views/SettingsView.vue'
import DirectionsView from './views/DirectionsView.vue'
import DirectionView from './views/DirectionView.vue'
import IdeasView from './views/IdeasView.vue'
import MatrixView from './views/MatrixView.vue'
import TodayView from './views/TodayView.vue'

declare module 'vue-router' {
  interface RouteMeta {
    /** Таб-бар показываем только на основных экранах. */
    tabBar?: boolean
  }
}

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'today', component: TodayView, meta: { tabBar: true } },
    { path: '/matrix', name: 'matrix', component: MatrixView, meta: { tabBar: true } },
    // Матрица заменила плоский список задач — старая ссылка могла
    // остаться в истории браузера или в закладке на телефоне.
    { path: '/tasks', redirect: '/matrix' },
    { path: '/directions', name: 'directions', component: DirectionsView, meta: { tabBar: true } },
    // `none` вместо id — задачи без направления: их тоже надо где-то
    // видеть, иначе теряются
    { path: '/directions/:id', name: 'direction', component: DirectionView },
    { path: '/ideas', name: 'ideas', component: IdeasView, meta: { tabBar: true } },
    { path: '/settings', name: 'settings', component: SettingsView, meta: { tabBar: true } },
    // не требует сессии для показа — сам логин, страница обязана быть публичной
    { path: '/login', name: 'login', component: LoginView },
    // Любой неизвестный адрес — на «Сегодня». Без этого RouterView не рисует
    // ничего и остаётся пустой экран без таб-бара (iOS может запустить PWA
    // не со start_url, а, например, с /index.html).
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})

// Без входа — сразу на экран почты. После входа LoginView возвращает туда,
// куда шли (`redirect`).
//
// Офлайн-first не ломаем: если на устройстве уже есть данные (был синк),
// пускаем сразу, не дожидаясь сети — на iOS в авиарежиме запрос висит.
// Сессию проверяем фоном; ответит сервер 401 — `signedOut`, и watch ниже
// уведёт на вход. Устройство без данных — ждём ответа сервера.
const FIRST_CHECK_TIMEOUT_MS = 6000

function toLogin(fullPath: string) {
  return { name: 'login', query: fullPath === '/' ? {} : { redirect: fullPath } }
}

function checkSessionWithTimeout() {
  return Promise.race([
    checkSession(),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), FIRST_CHECK_TIMEOUT_MS)),
  ])
}

router.beforeEach(async (to) => {
  // Уже вошла и открыла экран входа (например, перезагрузка на нём) — внутрь
  if (to.name === 'login') {
    if (me.value) return '/'
    if (signedOut.value) return true
    return (await checkSessionWithTimeout()) ? '/' : true
  }
  if (signedOut.value) return toLogin(to.fullPath)
  if (me.value) return true
  if ((await getSyncedUserId()) !== null) {
    void checkSession()
    return true
  }
  return (await checkSessionWithTimeout()) ? true : toLogin(to.fullPath)
})

// «Выйти» или сессия протухла посреди работы — на вход; после входа на
// «Сегодня», а не обратно в Настройки, откуда выходили
watch(signedOut, (out) => {
  if (out && router.currentRoute.value.name !== 'login') void router.replace(toLogin('/'))
})
