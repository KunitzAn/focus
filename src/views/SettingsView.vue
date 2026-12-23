<script setup lang="ts">
import { Fingerprint, RefreshCw } from '@lucide/vue'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { logout, me } from '../lib/auth'
import {
  listPasskeys,
  passkeyAvailable,
  PasskeyCancelled,
  registerPasskey,
  removePasskey,
  type PasskeyInfo,
} from '../lib/passkey'
import { setSetting, urgentDays } from '../lib/settings'
import { playWelcome, welcomeSettings } from '../lib/welcome'
import type { WelcomeMode } from '../welcome'
import { lastSyncError, lastSyncReport, listPendingRows, pendingCount, runSync, syncing, type PendingRow } from '../lib/sync'

// --- Face ID (passkey) ---------------------------------------------------
const canUsePasskey = ref(false)
const passkeys = ref<PasskeyInfo[]>([])
const passkeyBusy = ref(false)
const passkeyError = ref<string | null>(null)

async function refreshPasskeys() {
  try {
    passkeys.value = await listPasskeys()
  } catch {
    // офлайн — список просто не покажем, это не ошибка
  }
}

onMounted(async () => {
  canUsePasskey.value = await passkeyAvailable()
  if (canUsePasskey.value) await refreshPasskeys()
  await refreshPending()
})

async function addPasskey() {
  passkeyBusy.value = true
  passkeyError.value = null
  try {
    await registerPasskey()
    await refreshPasskeys()
  } catch (err) {
    if (err instanceof PasskeyCancelled) return // передумала — не ошибка
    passkeyError.value = 'Не получилось завести ключ. Нужна сеть — попробуйте ещё раз.'
  } finally {
    passkeyBusy.value = false
  }
}

async function dropPasskey(id: string) {
  passkeyBusy.value = true
  passkeyError.value = null
  try {
    await removePasskey(id)
    await refreshPasskeys()
  } catch {
    passkeyError.value = 'Не получилось удалить ключ.'
  } finally {
    passkeyBusy.value = false
  }
}

// --- Синхронизация -------------------------------------------------------
// Показываем, что именно не уехало: иначе «Ждут отправки: 3» — это загадка,
// а не диагностика (ровно на это наступили в fuel).
const pending = ref<PendingRow[]>([])
const pendingOpen = ref(false)

async function refreshPending() {
  pending.value = await listPendingRows()
}

async function syncNow() {
  await runSync()
  await refreshPending()
}

// Офлайн синк падает по таймауту, и в поле ошибки оказывается что-то вроде
// «The user aborted a request» — для меня это не новость, а шум. Пока сети
// нет, показываем причину по-человечески.
const online = ref(navigator.onLine)
const setOnline = () => (online.value = navigator.onLine)
window.addEventListener('online', setOnline)
window.addEventListener('offline', setOnline)
onUnmounted(() => {
  window.removeEventListener('online', setOnline)
  window.removeEventListener('offline', setOnline)
})

const syncMessage = computed(() => {
  if (!online.value) return 'Нет сети. Всё сохранено на устройстве, отправится само, когда сеть появится.'
  return lastSyncError.value
})

// --- Матрица -------------------------------------------------------------
const URGENT_DAYS_OPTIONS = [1, 2, 3, 5, 7]

// --- Заставка ------------------------------------------------------------
const WELCOME_MODES: { value: WelcomeMode; label: string }[] = [
  { value: 'full', label: 'Полная' },
  { value: 'short', label: 'Короткая' },
]

// --- Аккаунт -------------------------------------------------------------
async function signOut() {
  // Локальные данные не стираем: они понадобятся, если войдёт тот же
  // аккаунт. Чужие стираются сами при входе другим (sync.ts, resetLocalData).
  if (!confirm('Выйти? Чтобы войти снова, понадобится код с почты или Face ID.')) return
  await logout()
}
</script>

<template>
  <main class="min-h-dvh pb-24 px-4 pt-[env(safe-area-inset-top)]">
    <div class="mx-auto max-w-md flex flex-col gap-4">
      <header class="pt-5">
        <h1 class="text-[1.75rem] font-bold tracking-tight text-ink">Настройки</h1>
      </header>

      <section class="glass rounded-2xl p-4 flex flex-col gap-2">
        <h2 class="text-sm font-semibold text-ink">Аккаунт</h2>
        <p class="text-sm text-muted">{{ me?.email ?? 'не вошли' }}</p>
        <button type="button" @click="signOut" class="self-start text-sm text-red-500 pt-1">Выйти</button>
      </section>

      <section class="glass rounded-2xl p-4 flex flex-col gap-3">
        <h2 class="text-sm font-semibold text-ink">Матрица</h2>
        <p class="text-sm text-muted">
          За сколько дней до срока задача становится срочной и переезжает в верхние квадранты.
        </p>
        <div class="flex gap-2">
          <button
            v-for="days in URGENT_DAYS_OPTIONS"
            :key="days"
            type="button"
            @click="setSetting('urgentDays', String(days))"
            class="flex-1 rounded-xl border py-2 text-xs"
            :class="urgentDays === days ? 'border-transparent text-accent' : 'border-line text-muted'"
            :style="urgentDays === days ? { backgroundColor: 'color-mix(in srgb, var(--accent) 12%, transparent)' } : undefined"
          >
            {{ days }}
          </button>
        </div>
      </section>

      <section class="glass rounded-2xl p-4 flex flex-col gap-3">
        <label class="flex items-center justify-between gap-3">
          <h2 class="text-sm font-semibold text-ink">Заставка при открытии</h2>
          <input v-model="welcomeSettings.enabled" type="checkbox" role="switch" class="switch" />
        </label>
        <template v-if="welcomeSettings.enabled">
          <p class="text-sm text-muted">Короткая — без стикеров и фразы: смахнула, и сразу приложение.</p>
          <div class="flex gap-2">
            <button
              v-for="mode in WELCOME_MODES"
              :key="mode.value"
              type="button"
              :aria-pressed="welcomeSettings.mode === mode.value"
              @click="welcomeSettings.mode = mode.value"
              class="flex-1 rounded-xl border py-2 text-xs"
              :class="welcomeSettings.mode === mode.value ? 'border-transparent text-accent' : 'border-line text-muted'"
              :style="welcomeSettings.mode === mode.value ? { backgroundColor: 'color-mix(in srgb, var(--accent) 12%, transparent)' } : undefined"
            >
              {{ mode.label }}
            </button>
          </div>
          <button type="button" @click="playWelcome" class="self-start py-1 text-sm font-medium text-accent tappable">
            Посмотреть
          </button>
        </template>
      </section>

      <section v-if="canUsePasskey" class="glass rounded-2xl p-4 flex flex-col gap-3">
        <h2 class="text-sm font-semibold text-ink flex items-center gap-2">
          <Fingerprint :size="16" class="text-accent" /> Вход по Face ID
        </h2>
        <p class="text-sm text-muted">
          Ключ хранится в связке ключей iCloud и переживает переустановку приложения. На сервере — только
          публичная часть. Ключ привязан к домену: заведённый здесь на другом адресе не подойдёт.
        </p>
        <ul v-if="passkeys.length" class="flex flex-col gap-2">
          <li v-for="key in passkeys" :key="key.id" class="flex items-center gap-2 text-sm">
            <span class="flex-1 text-ink">{{ key.label ?? 'Устройство' }}</span>
            <button type="button" :disabled="passkeyBusy" @click="dropPasskey(key.id)" class="text-xs text-muted">
              Удалить
            </button>
          </li>
        </ul>
        <button
          type="button"
          :disabled="passkeyBusy"
          @click="addPasskey"
          class="self-start rounded-xl px-3 py-2 text-sm font-medium text-white bg-accent disabled:opacity-40"
        >
          {{ passkeys.length ? 'Добавить ещё ключ' : 'Включить Face ID' }}
        </button>
        <p v-if="passkeyError" class="text-sm text-red-500">{{ passkeyError }}</p>
      </section>

      <section class="glass rounded-2xl p-4 flex flex-col gap-3">
        <h2 class="text-sm font-semibold text-ink">Синхронизация</h2>
        <div class="flex items-center gap-2">
          <button
            type="button"
            :disabled="syncing || !online"
            @click="syncNow"
            class="rounded-xl px-3 py-2 text-sm font-medium text-white bg-accent disabled:opacity-40 flex items-center gap-2"
          >
            <RefreshCw :size="14" :class="syncing ? 'animate-spin' : ''" />
            {{ syncing ? 'Синхронизирую…' : 'Синхронизировать' }}
          </button>
          <span class="text-sm text-muted">Ждут отправки: {{ pendingCount }}</span>
        </div>

        <p v-if="syncMessage" class="text-sm" :class="online ? 'text-red-500' : 'text-muted'">{{ syncMessage }}</p>
        <p v-else-if="lastSyncReport" class="text-xs text-muted">
          Последний синк: отправлено {{ lastSyncReport.sent }}, принято {{ lastSyncReport.accepted }}, взято с
          сервера {{ lastSyncReport.taken }}.
        </p>

        <template v-if="pending.length">
          <button type="button" @click="pendingOpen = !pendingOpen" class="self-start text-xs text-muted">
            {{ pendingOpen ? 'Скрыть' : 'Подробнее' }}
          </button>
          <ul v-if="pendingOpen" class="flex flex-col gap-1 text-xs text-muted">
            <li v-for="row in pending" :key="`${row.table}-${row.label}-${row.updatedAt}`">
              {{ row.table }}: {{ row.label }}
            </li>
          </ul>
        </template>
      </section>
    </div>
  </main>
</template>

<style scoped>
/* Переключатель как в iOS: нажатый бегунок вытягивается к середине */
.switch {
  appearance: none;
  flex: none;
  width: 51px;
  height: 31px;
  border-radius: 16px;
  background: var(--line);
  transition: background-color 0.2s ease;
}
.switch::before {
  content: '';
  display: block;
  width: 27px;
  height: 27px;
  margin: 2px;
  border-radius: 14px;
  background: #fff;
  box-shadow: 0 1px 4px rgb(0 0 0 / 0.25);
  transition: transform 0.36s var(--spring), width 0.15s ease;
}
.switch:active::before {
  width: 31px;
}
.switch:checked {
  background: var(--done);
}
.switch:checked::before {
  transform: translateX(20px);
}
.switch:checked:active::before {
  transform: translateX(16px);
}
</style>
