/* ============================================================
   Generate raster brand assets from the SVG favicon + a project photo:
     • favicon-32.png, favicon-48.png, apple-touch-icon.png (180)
     • og-image.jpg (1200×630 social card)
   Run: npm run gen:brand   (requires sharp, already a devDep)
   ============================================================ */
import sharp from 'sharp'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const PUB = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'public')
const svg = readFileSync(resolve(PUB, 'favicon.svg'))

// --- favicons (raster fallbacks for the SVG) + PWA manifest icons ---
for (const size of [32, 48, 192, 512]) {
  await sharp(svg, { density: 512 }).resize(size, size).png().toFile(resolve(PUB, `favicon-${size}.png`))
}
await sharp(svg, { density: 512 }).resize(180, 180).png().toFile(resolve(PUB, 'apple-touch-icon.png'))

// --- Open Graph card: a project photo, darkened, with the wordmark ---
const photo = resolve(PUB, 'img', 'living-room-sectional-dining-1920.jpg')
const base = await sharp(photo).resize(1200, 630, { fit: 'cover', position: 'centre' }).toBuffer()
const overlay = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
  <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stop-color="#0a0a0a" stop-opacity="0.15"/>
    <stop offset="62%" stop-color="#0a0a0a" stop-opacity="0.35"/>
    <stop offset="100%" stop-color="#0a0a0a" stop-opacity="0.86"/>
  </linearGradient></defs>
  <rect width="1200" height="630" fill="url(#g)"/>
  <circle cx="84" cy="500" r="13" fill="#c8a04e"/>
  <text x="116" y="512" font-family="Arial, Helvetica, sans-serif" font-size="58" font-weight="700" fill="#faf9f6" letter-spacing="-1">Semplo<tspan fill="#c8a04e">.design</tspan></text>
  <text x="84" y="576" font-family="Arial, Helvetica, sans-serif" font-size="30" font-weight="500" fill="#e8e3d8" letter-spacing="2">INTERIOR · CONSTRUCTION · FURNITURE · SOFIA</text>
</svg>`)
await sharp(base).composite([{ input: overlay }]).jpeg({ quality: 82, mozjpeg: true }).toFile(resolve(PUB, 'og-image.jpg'))

console.log('brand assets written to /public: favicon-32/48.png, apple-touch-icon.png, og-image.jpg')
