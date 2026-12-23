// Иконка приложения. Источник — scripts/assets/icon-source.svg (квадрат
// 1024): матрица из стеклянных клеток на градиенте заставки (--sun-1…--sun-4
// в src/style.css), выделена клетка «Планировать» — главный квадрант. Сам
// знак одноцветный: прежняя четырёхцветная заглушка раздражала.
// Генерирует всё, что ссылается манифест и index.html: favicon.svg (raster
// внутри svg-обёртки — простой способ не городить растровый .ico),
// apple-touch-icon.png, icons/*.png.
// Запуск: node scripts/generate-icons.mjs
import { mkdir, writeFile } from 'fs/promises'
import path from 'path'
import sharp from 'sharp'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const publicDir = path.join(__dirname, '..', 'public')
const source = path.join(__dirname, 'assets', 'icon-source.svg')

async function squarePng(file, size) {
  await sharp(source).resize(size, size).png().toFile(path.join(publicDir, file))
  console.log('generated', file)
}

/**
 * Android может обрезать иконку в круг. Фон у нас — градиент во всю
 * площадь, а марка занимает середину (~55% стороны) и в безопасную зону
 * круга (80%) помещается сама. Поэтому maskable — та же картинка, без
 * поля вокруг: поле другого цвета выглядело бы рамкой.
 */
async function maskablePng(file, size) {
  await squarePng(file, size)
}

await mkdir(path.join(publicDir, 'icons'), { recursive: true })

// favicon.svg: <image> с встроенным base64 — вкладки браузера принимают
// svg-иконки и с растровым содержимым внутри, отдельный .ico не нужен.
const faviconSize = 64
const faviconPng = await sharp(source).resize(faviconSize, faviconSize).png().toBuffer()
const faviconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${faviconSize}" height="${faviconSize}"><image width="${faviconSize}" height="${faviconSize}" href="data:image/png;base64,${faviconPng.toString('base64')}"/></svg>`
await writeFile(path.join(publicDir, 'favicon.svg'), faviconSvg)
console.log('generated favicon.svg')

await squarePng('apple-touch-icon.png', 180)
await squarePng('icons/icon-192.png', 192)
await squarePng('icons/icon-512.png', 512)
await maskablePng('icons/icon-512-maskable.png', 512)
