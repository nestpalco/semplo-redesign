/* ============================================================
   Image optimizer — run with:  node scripts/optimize-images.mjs
   Reads originals from /assets/raw, writes responsive WebP + JPEG
   variants (640/1280/1920w) to /public/img (served at /img/*).
   ============================================================ */
import sharp from 'sharp'
import { mkdir, readdir, stat } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const RAW = path.join(root, 'assets', 'raw')
const OUT = path.join(root, 'public', 'img')

const WIDTHS = [640, 1280, 1920]
// quality tuned so the largest (1920) variant stays well under 200 KB
const WEBP_Q = 56
const JPEG_Q = 60

// all photos used across the site (cards, reveal, project galleries)
const WIRED = [
  'living-room-marble-feature-wall',
  'office-study-wood-slat-ceiling',
  'lounge-classic-panelling',
  'dining-kitchen-open-plan',
  'kitchen-copper-pendants',
  'living-room-sectional-dining', // reveal
  'dining-marble-table',
  'kitchen-island-bar',
  'dining-black-shelving',
  'living-dining-panorama',
]

const kb = (n) => (n / 1024).toFixed(0) + ' KB'

await mkdir(OUT, { recursive: true })

let rawTotal = 0
let optTotal = 0
const rows = []

for (const base of WIRED) {
  const input = path.join(RAW, base + '.jpg')
  rawTotal += (await stat(input)).size

  for (const w of WIDTHS) {
    const webpPath = path.join(OUT, `${base}-${w}.webp`)
    const jpgPath = path.join(OUT, `${base}-${w}.jpg`)
    await sharp(input).resize(w).webp({ quality: WEBP_Q, effort: 6 }).toFile(webpPath)
    await sharp(input).resize(w).jpeg({ quality: JPEG_Q, mozjpeg: true }).toFile(jpgPath)
    const wSize = (await stat(webpPath)).size
    const jSize = (await stat(jpgPath)).size
    optTotal += wSize + jSize
    rows.push({ file: `${base}-${w}`, webp: wSize, jpg: jSize })
  }
}

console.log('per-variant sizes:')
for (const r of rows) console.log(`  ${r.file.padEnd(44)}  webp ${kb(r.webp).padStart(7)}   jpg ${kb(r.jpg).padStart(7)}`)

const max1920 = rows.filter((r) => r.file.endsWith('-1920'))
console.log('\nlargest (1920) variants:')
for (const r of max1920) console.log(`  ${r.file.padEnd(44)}  webp ${kb(r.webp).padStart(7)}   jpg ${kb(r.jpg).padStart(7)}`)

console.log('\nORIGINAL 6 wired JPEGs total:', kb(rawTotal))
console.log('OPTIMIZED all variants total :', kb(optTotal))
