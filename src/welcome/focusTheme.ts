import { focusStickers } from './focusStickers'
import type { WelcomeTheme } from './theme'

/** Цвета взяты из focus/src/style.css: там же, где палитра квадрантов. */
export const focusTheme: WelcomeTheme = {
  logo: 'focus',
  logoOrbLetter: 1,
  hint: 'Смахни вверх',
  phrase: { before: 'Успевай', struck: 'всё', after: 'важное' },
  endings: ['сегодня', 'на этой неделе', 'в жизни'],
  button: 'Начать',
  stickers: focusStickers,
  light: {
    bg: '#f6f6f9',
    ink: '#1b1a21',
    muted: '#6c6878',
    blobs: [['#aaafff', 0.42], ['#96e2d2', 0.34], ['#c8afff', 0.4], ['#ffd2a0', 0.34]],
    hill: ['#ffb02e', '#ff5f6d', '#9a72ff', '#2f7bff'],
  },
  dark: {
    bg: '#111115',
    ink: '#f2f1f6',
    muted: '#a19db0',
    blobs: [['#5050c8', 0.3], ['#289682', 0.22], ['#785adc', 0.3], ['#c8963c', 0.16]],
    hill: ['#ffb02e', '#ff6b7a', '#8f6bff', '#4b8bff'],
  },
}
