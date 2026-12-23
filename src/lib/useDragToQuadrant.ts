import { onScopeDispose, ref, shallowRef } from 'vue'
import type { Task } from './db'
import type { Quadrant } from './urgency'

/**
 * Перетаскивание карточек между квадрантами на телефоне.
 *
 * Почему именно так, а не HTML5 drag-and-drop: его события (`dragstart` и
 * компания) на тач-устройствах просто не стреляют. Поэтому всё на Pointer
 * Events — они одинаковы для пальца, мыши и трекпада.
 *
 * Тащим **только за ручку**, а не за всю карточку. Это снимает главную
 * проблему самодельного драга на телефоне: если жест начинается где
 * угодно, приходится отличать «тащу карточку» от «листаю список», и
 * обычно это делают долгим нажатием — которое на iOS дерётся с системным
 * «Скопировать / Поделиться». С отдельной ручкой (`touch-action: none` на
 * ней) список листается как обычно, а драг начинается сразу и без
 * задержки.
 *
 * Короткий тап по ручке, без движения, — это не драг: открываем выбор
 * квадранта списком. Так остаётся путь для тех, кому тащить неудобно, и
 * для доступности.
 *
 * Жест решает сразу две задачи: в какой квадрант положить и на какое место
 * внутри него. Поэтому вместе с квадрантом считаем `overIndex` — номер
 * места среди карточек этого квадранта, куда встанет задача.
 *
 * На «Сегодня» тот же жест переставляет карточки внутри блока: зоны там —
 * блоки экрана, а не квадранты. Поэтому зона — любая строка из `data-zone`.
 */

/** Сдвиг, после которого жест считается перетаскиванием, а не тапом. */
const DRAG_THRESHOLD_PX = 6
/** Ближе этого к краю экрана — подкручиваем список сами. */
const EDGE_PX = 96
const SCROLL_STEP_PX = 14

export function useDragToQuadrant<Zone extends string = Quadrant>(options: {
  onDrop: (task: Task, zone: Zone, index: number) => void
  /** Можно ли бросить задачу в эту зону; не передали — можно в любую. */
  accepts?: (task: Task, zone: Zone) => boolean
  onTap: (task: Task) => void
}) {
  /** Задача под пальцем; null — ничего не тащим. */
  const dragging = ref<Task | null>(null)
  /** Зона (квадрант), над которой сейчас палец, — её подсвечиваем. */
  const over = shallowRef<Zone | null>(null)
  /**
   * Место внутри этого квадранта: перед какой по счёту карточкой (не считая
   * саму перетаскиваемую) встанет задача. По нему рисуем полоску-разделитель
   * и считаем новую позицию.
   */
  const overIndex = ref(0)
  /** Куда рисовать «призрак» карточки. */
  const point = ref({ x: 0, y: 0 })

  let pointerId: number | null = null
  let startX = 0
  let startY = 0
  let moved = false
  let candidate: Task | null = null
  let scrollTimer: ReturnType<typeof setInterval> | undefined

  /**
   * Квадрант под пальцем ищем через elementFromPoint, а не по заранее
   * снятым координатам секций: список прокручивается прямо во время
   * перетаскивания, и запомненные прямоугольники сразу врут.
   */
  function zoneAt(x: number, y: number): Zone | null {
    const el = document.elementFromPoint(x, y)
    const holder = el?.closest<HTMLElement>('[data-zone]')
    const zone = (holder?.dataset.zone as Zone | undefined) ?? null
    if (zone && candidate && options.accepts && !options.accepts(candidate, zone)) return null
    return zone
  }

  /**
   * На какое место внутри квадранта встанет карточка. Считаем по середине
   * каждой соседней карточки: палец выше середины — встаём перед ней.
   * Саму перетаскиваемую карточку пропускаем, иначе она считалась бы
   * собственным соседом и номер места сбивался бы на единицу.
   *
   * Координаты берём живьём (`getBoundingClientRect` на каждое движение) по
   * той же причине, что и квадрант: список едет под пальцем.
   */
  function indexAt(zone: Zone, y: number): number {
    const holder = document.querySelector<HTMLElement>(`[data-zone="${zone}"]`)
    if (!holder) return 0
    const cards = [...holder.querySelectorAll<HTMLElement>('[data-task-id]')].filter(
      (el) => el.dataset.taskId !== candidate?.id,
    )
    for (let i = 0; i < cards.length; i++) {
      const box = cards[i]!.getBoundingClientRect()
      if (y < box.top + box.height / 2) return i
    }
    return cards.length
  }

  function updateTarget(x: number, y: number) {
    const zone = zoneAt(x, y)
    over.value = zone
    overIndex.value = zone ? indexAt(zone, y) : 0
  }

  function autoScroll(y: number) {
    stopAutoScroll()
    const up = y < EDGE_PX
    const down = y > window.innerHeight - EDGE_PX
    if (!up && !down) return
    // Интервалом, а не на каждом pointermove: палец у края может стоять
    // неподвижно, а список всё равно должен ехать.
    scrollTimer = setInterval(() => {
      window.scrollBy(0, up ? -SCROLL_STEP_PX : SCROLL_STEP_PX)
      updateTarget(point.value.x, point.value.y)
    }, 16)
  }

  function stopAutoScroll() {
    clearInterval(scrollTimer)
    scrollTimer = undefined
  }

  function onPointerMove(e: PointerEvent) {
    if (e.pointerId !== pointerId) return
    point.value = { x: e.clientX, y: e.clientY }
    if (!moved && Math.hypot(e.clientX - startX, e.clientY - startY) < DRAG_THRESHOLD_PX) return
    if (!moved) {
      moved = true
      dragging.value = candidate
    }
    e.preventDefault()
    updateTarget(e.clientX, e.clientY)
    autoScroll(e.clientY)
  }

  function onPointerUp(e: PointerEvent) {
    if (e.pointerId !== pointerId) return
    const task = candidate
    const target = over.value
    const index = overIndex.value
    const wasDrag = moved
    finish()
    if (!task) return
    if (!wasDrag) options.onTap(task)
    else if (target) options.onDrop(task, target, index)
    // Отпустили мимо зон — ничего не меняем.
  }

  function onPointerCancel(e: PointerEvent) {
    if (e.pointerId !== pointerId) return
    finish()
  }

  function finish() {
    stopAutoScroll()
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('pointerup', onPointerUp)
    window.removeEventListener('pointercancel', onPointerCancel)
    pointerId = null
    candidate = null
    moved = false
    dragging.value = null
    over.value = null
    overIndex.value = 0
  }

  /** Вешается на ручку карточки: `@pointerdown="startDrag(task, $event)"`. */
  function startDrag(task: Task, e: PointerEvent) {
    if (pointerId !== null) return // уже тащим другим пальцем
    pointerId = e.pointerId
    candidate = task
    moved = false
    startX = e.clientX
    startY = e.clientY
    point.value = { x: e.clientX, y: e.clientY }
    // passive: false — внутри зовём preventDefault, чтобы браузер не начал
    // прокручивать страницу вместо нашего перетаскивания.
    window.addEventListener('pointermove', onPointerMove, { passive: false })
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerCancel)
  }

  // Ушли с экрана посреди жеста — снимаем слушатели с window, иначе они
  // переживут компонент.
  onScopeDispose(finish)

  return { dragging, over, overIndex, point, startDrag }
}
