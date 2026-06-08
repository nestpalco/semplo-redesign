/* ============================================================
   Downsample the fetched 1k Poly Haven HDRI to 512px and re-encode as
   a flat (RLE-free) Radiance .hdr — much smaller, and plenty for IBL
   since PMREM blurs it anyway. Decode reuses three's RGBELoader; we
   only write the float→RGBE encoder. Run: npm run gen:hdri
   ============================================================ */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js'
import { FloatType } from 'three'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const SRC = resolve(ROOT, 'assets', 'raw', 'hdri', 'studio_small_09_1k.hdr') // source, not shipped
const OUT = resolve(ROOT, 'public', 'assets', 'hdri', 'studio_small_09_512.hdr')

const buf = readFileSync(SRC)
const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
const loader = new HDRLoader(); loader.type = FloatType
const tex = loader.parse(ab)
const { width: W, height: Hh, data } = tex
console.log(`source ${W}x${Hh}`)

// box-downsample by integer factor to ~512 wide
const factor = Math.max(1, Math.round(W / 512))
const w = Math.floor(W / factor), h = Math.floor(Hh / factor)
const out = new Float32Array(w * h * 3)
for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
  let r = 0, g = 0, b = 0
  for (let j = 0; j < factor; j++) for (let i = 0; i < factor; i++) {
    const sx = x * factor + i, sy = y * factor + j, si = (sy * W + sx) * 4
    r += data[si]; g += data[si + 1]; b += data[si + 2]
  }
  const n = factor * factor, o = (y * w + x) * 3
  out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n
}

// float RGB → RGBE byte (matches three's RGBEByteToRGBFloat decoder)
function toRGBE(r, g, b, dst, di) {
  const v = Math.max(r, g, b)
  if (v < 1e-32) { dst[di] = dst[di + 1] = dst[di + 2] = dst[di + 3] = 0; return }
  const e = Math.ceil(Math.log2(v))
  const s = 256 / Math.pow(2, e)
  dst[di] = Math.min(255, Math.max(0, Math.floor(r * s)))
  dst[di + 1] = Math.min(255, Math.max(0, Math.floor(g * s)))
  dst[di + 2] = Math.min(255, Math.max(0, Math.floor(b * s)))
  dst[di + 3] = e + 128
}

const header = `#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${h} +X ${w}\n`
const body = Buffer.alloc(w * h * 4)
for (let p = 0; p < w * h; p++) toRGBE(out[p * 3], out[p * 3 + 1], out[p * 3 + 2], body, p * 4)
writeFileSync(OUT, Buffer.concat([Buffer.from(header, 'ascii'), body]))
console.log(`wrote ${w}x${h} → ${OUT} (${(body.length / 1024).toFixed(0)} KB raw)`)
