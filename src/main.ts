import { createApp } from 'vue'
import './style.css'
import App from './App.vue'
import { watchDay } from './lib/date'
import { installErrorOverlay, showError } from './lib/errorOverlay'
import { router } from './router'
import { installSyncTriggers, runSync } from './lib/sync'

installErrorOverlay()

// Без зума: Safari на iOS игнорирует user-scalable=no для щипка — гасим сам
// жест (gesture* — только Safari).
for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
  document.addEventListener(type, (e) => e.preventDefault(), { passive: false })
}

// Монтируем сразу, сеть — фоном. Задачи целиком живут в IndexedDB, для
// показа им сервер не нужен. Ждать здесь проверки сессии нельзя: на iOS в
// авиарежиме запрос не падает, а висит, и холодный старт офлайн навсегда
// застрял бы на заглушке с иконкой (грабли fuel). runSync сам проверит
// сессию и молча ничего не сделает без неё.
const app = createApp(App)
// Ошибки рендера Vue ловит сам, до window.onerror они не доходят — без
// этого сломанный экран был бы просто белым.
app.config.errorHandler = (err) => showError('vue', err)
router.onError((err) => showError('router', err))
app.use(router).mount('#app')
watchDay()
installSyncTriggers()
void runSync()
