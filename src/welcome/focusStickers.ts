import type { Sticker } from './theme'

/** Рисунки в поле 128×128. Белую кромку и тень добавляет textures.ts. */
const art = (id: string, defs: string, body: string): Sticker => ({
  svg: `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 128 128"><defs>${defs}</defs><g id="${id}">${body}</g></svg>`,
})

const lin = (id: string, a: string, b: string, dir = 'x1="0" y1="0" x2="0.4" y2="1"') =>
  `<linearGradient id="${id}" ${dir}><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`
const rad = (id: string, a: string, b: string, c: string) =>
  `<radialGradient id="${id}" cx="0.36" cy="0.28" r="0.85"><stop offset="0" stop-color="${a}"/><stop offset="0.5" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></radialGradient>`

const check = art('check', rad('g', '#7ff0a6', '#16b653', '#08793a'), `
  <circle cx="64" cy="64" r="44" fill="url(#g)"/>
  <ellipse cx="50" cy="38" rx="21" ry="10" fill="#fff" opacity=".38" transform="rotate(-28 50 38)"/>
  <path d="M43 66 L58 81 L87 48" fill="none" stroke="#065a2a" stroke-opacity=".35" stroke-width="12" stroke-linecap="round" stroke-linejoin="round" transform="translate(0 3)"/>
  <path d="M43 66 L58 81 L87 48" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>`)

const star = art('star', lin('g', '#ffe68a', '#f59a00') + lin('h', '#fff6cf', '#ffd451'), `
  <path d="M64 17 L78 47 L111 51 L87 74 L93 107 L64 91 L35 107 L41 74 L17 51 L50 47 Z" fill="url(#g)" stroke="#e08600" stroke-width="7" stroke-linejoin="round"/>
  <path d="M64 17 L78 47 L111 51 L87 74 L93 107 L64 91 L35 107 L41 74 L17 51 L50 47 Z" fill="url(#g)"/>
  <path d="M64 26 L64 64 L49 52 Z M64 64 L26 54 L49 52 Z" fill="url(#h)" opacity=".85"/>
  <path d="M64 64 L64 91 L41 100 Z M64 64 L93 99 L82 73 Z" fill="#d97800" opacity=".22"/>`)

const calendar = art('calendar', lin('g', '#ff8a7a', '#ef3a3a') + lin('p', '#ffffff', '#e7e8f3'), `
  <rect x="24" y="28" width="80" height="78" rx="15" fill="url(#p)"/>
  <path d="M24 52 V43 a15 15 0 0 1 15 -15 H89 a15 15 0 0 1 15 15 V52 Z" fill="url(#g)"/>
  <rect x="41" y="17" width="9" height="22" rx="4.5" fill="#3a3848"/><rect x="78" y="17" width="9" height="22" rx="4.5" fill="#3a3848"/>
  <g fill="#c9cbdc"><circle cx="42" cy="66" r="5"/><circle cx="57" cy="66" r="5"/><circle cx="72" cy="66" r="5"/><circle cx="87" cy="66" r="5"/><circle cx="42" cy="80" r="5"/><circle cx="87" cy="80" r="5"/><circle cx="42" cy="94" r="5"/><circle cx="57" cy="94" r="5"/></g>
  <circle cx="65" cy="82" r="12" fill="#2f7bff"/><path d="M59.5 82 l4 4.5 l7 -8" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>`)

const alarm = art('alarm', rad('g', '#9db9ff', '#4a63ee', '#2b2f9e') + rad('f', '#ffffff', '#f7f7ff', '#d8dbf2'), `
  <path d="M40 97 L30 110 M88 97 L98 110" stroke="#2b2f7e" stroke-width="9" stroke-linecap="round"/>
  <circle cx="34" cy="31" r="15" fill="#ffb52e"/><circle cx="94" cy="31" r="15" fill="#ffb52e"/>
  <path d="M26 24 a11 11 0 0 1 12 -4" stroke="#fff" stroke-opacity=".7" stroke-width="4" fill="none" stroke-linecap="round"/>
  <circle cx="64" cy="68" r="41" fill="url(#g)"/><circle cx="64" cy="68" r="30" fill="url(#f)"/>
  <g stroke="#b7bbd8" stroke-width="3.5" stroke-linecap="round"><path d="M64 43 v4 M64 89 v4 M39 68 h4 M85 68 h4"/></g>
  <path d="M64 68 L64 51" stroke="#1b1a21" stroke-width="5.5" stroke-linecap="round"/><path d="M64 68 L77 75" stroke="#ff4d4d" stroke-width="5" stroke-linecap="round"/><circle cx="64" cy="68" r="4.5" fill="#1b1a21"/>`)

const bulb = art('bulb', rad('g', '#fffbe0', '#ffd84a', '#f3a200') + lin('m', '#dfe1ec', '#8d90a8', 'x1="0" y1="0" x2="1" y2="0"'), `
  <path d="M64 14 C40 14 25 32 25 53 C25 68 34 76 41 84 C45 89 46 92 47 96 H81 C82 92 83 89 87 84 C94 76 103 68 103 53 C103 32 88 14 64 14 Z" fill="url(#g)"/>
  <path d="M53 94 V68 L45 57 M75 94 V68 L83 57 M53 68 q5.5 -8 11 0 q5.5 -8 11 0" fill="none" stroke="#c97700" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>
  <ellipse cx="45" cy="38" rx="8" ry="14" fill="#fff" opacity=".7" transform="rotate(28 45 38)"/>
  <rect x="46" y="94" width="36" height="8" rx="4" fill="url(#m)"/><rect x="48" y="103" width="32" height="7" rx="3.5" fill="url(#m)"/><path d="M55 111 h18 a9 6 0 0 1 -18 0 Z" fill="#55586e"/>`)

const coffee = art('coffee', lin('g', '#ffffff', '#cfd3ea', 'x1="0" y1="0" x2="1" y2="0.3"') + rad('c', '#b9774a', '#7a4524', '#4c2712'), `
  <ellipse cx="59" cy="104" rx="46" ry="9" fill="#d5d8ec"/><ellipse cx="59" cy="102" rx="46" ry="8" fill="#f3f4fb"/>
  <path d="M88 58 h7 a14 14 0 0 1 0 29 h-11" fill="none" stroke="#cfd3ea" stroke-width="8.5"/>
  <path d="M24 52 H94 V66 C94 88 80 101 59 101 C38 101 24 88 24 66 Z" fill="url(#g)"/>
  <ellipse cx="59" cy="52" rx="35" ry="10" fill="#fff"/><ellipse cx="59" cy="53" rx="30" ry="7.5" fill="url(#c)"/>
  <path d="M59 58 c-7 -4 -9 -6 -6 -8 c3 -1.5 6 1 6 2 c0 -1 3 -3.5 6 -2 c3 2 1 4 -6 8 Z" fill="#f5dcc0"/>
  <path d="M47 38 q-6 -7 0 -13 t0 -12 M69 38 q-6 -7 0 -13 t0 -12" fill="none" stroke="#a9a6bd" stroke-width="5" stroke-linecap="round"/>`)

const target = art('target', rad('g', '#ff9a8c', '#ff4d4d', '#c4202b'), `
  <circle cx="60" cy="68" r="42" fill="url(#g)"/><circle cx="60" cy="68" r="31" fill="#fff"/><circle cx="60" cy="68" r="20" fill="url(#g)"/><circle cx="60" cy="68" r="9" fill="#fff"/>
  <path d="M61 67 L96 32" stroke="#2a2838" stroke-width="6" stroke-linecap="round"/>
  <path d="M90 38 L92 21 L105 10 L107 23 L119 25 L108 37 Z" fill="#2f7bff"/><path d="M90 38 L105 23 L107 23 L119 25 L108 37 Z" fill="#1557cf"/>`)

const pencil = art('pencil', lin('g', '#b6a0ff', '#7447f2', 'x1="0" y1="0" x2="1" y2="0"'), `
  <g transform="rotate(42 64 64)">
  <rect x="50" y="10" width="28" height="16" rx="7" fill="#ff8fb7"/><rect x="50" y="22" width="28" height="9" fill="#c8cbdd"/><path d="M50 26.5 h28" stroke="#9ea2bb" stroke-width="2"/>
  <rect x="50" y="31" width="28" height="56" fill="url(#g)"/><rect x="59" y="31" width="10" height="56" fill="#fff" opacity=".22"/>
  <path d="M50 87 H78 L64 117 Z" fill="#f7d9ae"/><path d="M58.5 105 h11 L64 117 Z" fill="#2a2838"/></g>`)

const plane = art('plane', lin('a', '#ffffff', '#c6dbff') + lin('b', '#8bb7ff', '#2f7bff'), `
  <path d="M112 20 L14 58 L46 72 Z" fill="url(#a)"/><path d="M112 20 L46 72 L52 106 Z" fill="#1c55c4"/><path d="M112 20 L60 79 L88 98 Z" fill="url(#b)"/><path d="M52 106 L60 79 L71 87 Z" fill="#123f97"/>`)

const plant = art('plant', lin('g', '#ff9f7c', '#d9552f', 'x1="0" y1="0" x2="1" y2="0"') + lin('l', '#7ee29a', '#118a45'), `
  <path d="M64 78 C62 58 64 44 66 32" stroke="#0f7a3c" stroke-width="5" fill="none" stroke-linecap="round"/>
  <path d="M65 44 C62 22 76 12 92 12 C94 32 82 44 65 44 Z" fill="url(#l)"/><path d="M64 60 C40 62 28 50 24 34 C44 30 60 40 64 60 Z" fill="url(#l)"/><path d="M64 70 C68 52 84 46 102 50 C100 66 84 76 64 70 Z" fill="url(#l)"/>
  <g stroke="#0c6b34" stroke-opacity=".45" stroke-width="2.5" fill="none" stroke-linecap="round"><path d="M67 41 L85 20 M61 56 L34 39 M68 67 L93 55"/></g>
  <path d="M38 80 H90 L84 109 a7 7 0 0 1 -7 6 H51 a7 7 0 0 1 -7 -6 Z" fill="url(#g)"/><rect x="33" y="73" width="62" height="14" rx="6" fill="#f07a50"/><rect x="38" y="76" width="30" height="4" rx="2" fill="#fff" opacity=".4"/>`)

const phones = art('phones', lin('g', '#ffa3cf', '#d9468f') + lin('b', '#5a5670', '#24222e'), `
  <path d="M24 76 V66 a40 40 0 0 1 80 0 V76" fill="none" stroke="url(#b)" stroke-width="11" stroke-linecap="round"/>
  <path d="M33 47 a37 37 0 0 1 20 -16" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="4" stroke-linecap="round"/>
  <rect x="15" y="66" width="27" height="42" rx="13" fill="url(#g)"/><rect x="86" y="66" width="27" height="42" rx="13" fill="url(#g)"/>
  <rect x="21" y="73" width="6" height="19" rx="3" fill="#fff" opacity=".5"/><rect x="92" y="73" width="6" height="19" rx="3" fill="#fff" opacity=".5"/>`)

const say = (bubble: string): Sticker => ({ bubble })

// Порядок = очередь вылета, поэтому реплики стоят вперемешку с рисунками
export const focusStickers: Sticker[] = [
  check, alarm, say('потом'), bulb, star, calendar, say('срочно!'), coffee,
  target, plane, say('а оно мне надо?'), pencil, plant, phones, say('готово!'),
]
