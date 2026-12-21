import { onScopeDispose, ref } from 'vue'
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
 */

/** Сдвиг, после которого жест считается перетаскиванием, а не тапом. */
const DRAG_THRESHOLD_PX = 6
/** Ближе этого к краю экрана — подкручиваем список сами. */
const EDGE_PX = 96
const SCROLL_STEP_PX = 14

export function useDragToQuadrant(options: {
  onDrop: (task: Task, quadrant: Quadrant) => void
  onTap: (task: Task) => void
}) {
  /** Задача под пальцем; null — ничего не тащим. */
  const dragging = ref<Task | null>(null)
  /** Квадрант, над которым сейчас палец, — его подсвечиваем. */
  const over = ref<Quadrant | null>(null)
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
  function quadrantAt(x: number, y: number): Quadrant | null {
    const el = document.elementFromPoint(x, y)
    const holder = el?.closest<HTMLElement>('[data-quadrant]')
    return (holder?.dataset.quadrant as Quadrant | undefined) ?? null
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
      over.value = quadrantAt(point.value.x, point.value.y)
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
    over.value = quadrantAt(e.clientX, e.clientY)
    autoScroll(e.clientY)
  }

  function onPointerUp(e: PointerEvent) {
    if (e.pointerId !== pointerId) return
    const task = candidate
    const target = over.value
    const wasDrag = moved
    finish()
    if (!task) return
    if (!wasDrag) options.onTap(task)
    else if (target) options.onDrop(task, target)
    // Отпустили мимо квадрантов — ничего не меняем.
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

  return { dragging, over, point, startDrag }
}
