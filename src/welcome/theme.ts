/**
 * Оформление заставки. Всё, что отличает один проект от другого, лежит
 * здесь: сама анимация о «фокусе» ничего не знает.
 */
export interface Palette {
  /** Фон экрана */
  bg: string
  /** Логотип и текст */
  ink: string
  muted: string
  /** Четыре размытых пятна на фоне: цвет и плотность 0..1 */
  blobs: [string, number][]
  /** Четыре цвета холма слева направо */
  hill: [string, string, string, string]
}

export interface Sticker {
  /** SVG-разметка с viewBox="0 0 128 128" */
  svg?: string
  /** Или реплика в облачке */
  bubble?: string
}

export interface WelcomeTheme {
  /** Логотип: латиница, шрифт Nunito */
  logo: string
  /** Номер буквы, в которую садится стеклянный шар */
  logoOrbLetter: number
  hint: string
  /** Фраза: обычные слова и одно зачёркнутое */
  phrase: { before: string; struck: string; after: string }
  /** Сменяющаяся последняя строка */
  endings: string[]
  button: string
  stickers: Sticker[]
  light: Palette
  dark: Palette
}

/** full: стекло, стикеры, фраза, кнопка. short: свайп и сразу приложение. */
export type WelcomeMode = 'full' | 'short'
