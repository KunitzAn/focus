import { beforeEach, describe, expect, it, vi } from 'vitest'

const store = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
})

/** Приложение закрыли и открыли: модуль читает память заново. */
async function launch() {
  vi.resetModules()
  return import('./folds')
}

beforeEach(() => store.clear())

describe('свёрнутые блоки', () => {
  it('пока блок не трогали — как задумано на экране', async () => {
    const { useFold } = await launch()
    expect(useFold(() => 'today.ahead').value).toBe(false)
    expect(useFold(() => 'today.important', true).value).toBe(true)
  })

  it('после перезапуска остаются как оставили', async () => {
    const before = await launch()
    before.useFold(() => 'today.important', true).value = false
    before.useFold(() => 'today.done').value = true

    const { useFold } = await launch()
    expect(useFold(() => 'today.important', true).value).toBe(false)
    expect(useFold(() => 'today.done').value).toBe(true)
    expect(useFold(() => 'matrix.done').value).toBe(false)
  })

  it('«Завтра» помнит и то, что запомнила прошлая версия', async () => {
    store.set('focus.today.tomorrowOpen', '1')
    const first = await launch()
    const ahead = first.useFold(() => 'today.ahead')
    expect(ahead.value).toBe(true)
    ahead.value = false
    expect((await launch()).useFold(() => 'today.ahead').value).toBe(false)
  })

  it('мусор в памяти не ломает экран', async () => {
    store.set('focus.folds', '{"a":1,"b":true')
    expect((await launch()).useFold(() => 'b').value).toBe(false)
  })
})
