/* ============================================================
   Hero 3D — stylized primitive room, lit like a clean architectural
   visualization. Built only from primitive volumes, assembled in six
   phases while the hero is pinned and the scroll is scrubbed.

   PHASES (fractions of the scrub — exposed as PB; pin = PIN_PCT):
     0 EMPTY    0    → .08  HDRI-lit greige void + faint floor only
     1 ASSEMBLE .08  → .55  pieces drift in as gold technical-drawing
                            wireframes and MATERIALISE into greige volumes
     2 FINISH   .55  → .72  greige → the restrained 3-tone palette
                            (colour + roughness tween) — "the room is finished"
     3 STYLE    .72  → .85  4 styling props drop in (cap = 4)
     4 LIGHT    .85  → .92  pendant lights up, scene warms, dust motes
     5 HOLD     .92  → 1.0  finished room breathes (idle float + push-in)

   Reverse scrub cleanly reverses every phase.

   REALISM kept from the model rounds:
   • a REAL Poly Haven CC0 HDRI (lazy → PMREM) lights + reflects on the
     primitives — the biggest visual win. Mobile skips it for baked ambient.
   • procedural tiling PBR detail (normal + roughness: fabric / wood / rug),
     shared across pieces, on top of the 3-tone palette (surface, not colour).
   • ACES filmic tone mapping, soft contact-shadow planes, no shadow maps,
     no postprocessing (glow faked with emissive).

   The GLTF model pipeline (loaders/decoders/placeholder GLBs) was removed —
   stylized primitives under a real HDRI read more coherent than inconsistent
   realism, and the loaders' weight is gone.

   Modes: desktop = scrubbed assembly · reduced-motion = finished still frame
   · mobile/touch = finished frame + idle float. All show the finished, lit room.
   ============================================================ */
import {
  Scene, PerspectiveCamera, WebGLRenderer, Color, Fog, Group, Mesh,
  MeshStandardMaterial, MeshPhysicalMaterial, MeshBasicMaterial, CylinderGeometry, SphereGeometry, PlaneGeometry,
  HemisphereLight, DirectionalLight, AmbientLight, CanvasTexture, Vector3,
  PMREMGenerator, ACESFilmicToneMapping, EquirectangularReflectionMapping, RepeatWrapping, NoColorSpace,
  EdgesGeometry, LineSegments, LineBasicMaterial,
  Points, BufferGeometry, Float32BufferAttribute, PointsMaterial, AdditiveBlending,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js'

const lerp = (a, b, t) => a + (b - a) * t

const PIN_PCT = 240
const PB = { emptyEnd: 0.08, assembleEnd: 0.55, colorEnd: 0.72, styleEnd: 0.85, lightEnd: 0.92 }
const HDRI_URL = '/assets/hdri/studio_small_09_512.hdr'

/* ---------- procedural tiling PBR detail (baked normal + roughness) ---------- */
function hash2(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s) }
function tnoise(x, y, P) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi
  const w = (a) => ((a % P) + P) % P, h = (a, b) => hash2(w(a), w(b))
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf)
  return lerp(lerp(h(xi, yi), h(xi + 1, yi), u), lerp(h(xi, yi + 1), h(xi + 1, yi + 1), u), v)
}
const PAT = {
  fabric: (u, v) => { const N = 8, fu = u * N, fv = v * N, cu = Math.floor(fu), cv = Math.floor(fv), over = (cu + cv) & 1, su = fu - cu, sv = fv - cv; let h = over ? Math.sin(su * Math.PI) : Math.sin(sv * Math.PI); h = 0.35 + 0.4 * h; return h + (tnoise(u * 48, v * 48, 48) - 0.5) * 0.08 },
  wood: (u, v) => { const rings = Math.sin((u * 7 + tnoise(v * 4, u * 22, 22) * 1.6) * Math.PI * 2) * 0.5 + 0.5; let h = 0.5 + 0.16 * rings; h += (tnoise(u * 8, v * 64, 64) - 0.5) * 0.16; return h + (tnoise(u * 160, v * 160, 160) - 0.5) * 0.05 },
  rug: (u, v) => { const N = 18, fu = u * N, fv = v * N, cu = Math.floor(fu), cv = Math.floor(fv), over = (cu + cv) & 1, su = fu - cu, sv = fv - cv; let h = over ? Math.sin(su * Math.PI) : Math.sin(sv * Math.PI); h = 0.4 + 0.3 * h; return h + (tnoise(u * 90, v * 90, 90) - 0.5) * 0.14 },
}
function fillHeight(size, fn) {
  const c = document.createElement('canvas'); c.width = c.height = size
  const ctx = c.getContext('2d'), img = ctx.createImageData(size, size), d = img.data
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { let h = fn(x / size, y / size); h = h < 0 ? 0 : h > 1 ? 1 : h; const i = (y * size + x) * 4; d[i] = d[i + 1] = d[i + 2] = h * 255; d[i + 3] = 255 }
  ctx.putImageData(img, 0, 0); return c
}
function normalTex(hc, strength) {
  const s = hc.width, sd = hc.getContext('2d').getImageData(0, 0, s, s).data
  const out = document.createElement('canvas'); out.width = out.height = s
  const o = out.getContext('2d'), img = o.createImageData(s, s), d = img.data
  const Hh = (x, y) => sd[(((y + s) % s) * s + ((x + s) % s)) * 4] / 255
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const dx = (Hh(x - 1, y) - Hh(x + 1, y)) * strength, dy = (Hh(x, y - 1) - Hh(x, y + 1)) * strength
    let nx = -dx, ny = -dy, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l
    const i = (y * s + x) * 4; d[i] = (nx * 0.5 + 0.5) * 255; d[i + 1] = (ny * 0.5 + 0.5) * 255; d[i + 2] = (nz * 0.5 + 0.5) * 255; d[i + 3] = 255
  }
  o.putImageData(img, 0, 0); const t = new CanvasTexture(out); t.wrapS = t.wrapT = RepeatWrapping; t.colorSpace = NoColorSpace; return t
}
function roughTex(hc, base, contrast) {
  const s = hc.width, sd = hc.getContext('2d').getImageData(0, 0, s, s).data
  const out = document.createElement('canvas'); out.width = out.height = s
  const o = out.getContext('2d'), img = o.createImageData(s, s), d = img.data
  for (let i = 0; i < sd.length; i += 4) { let r = base + (sd[i] / 255 - 0.5) * contrast; r = r < 0 ? 0 : r > 1 ? 1 : r; d[i] = d[i + 1] = d[i + 2] = r * 255; d[i + 3] = 255 }
  o.putImageData(img, 0, 0); const t = new CanvasTexture(out); t.wrapS = t.wrapT = RepeatWrapping; t.colorSpace = NoColorSpace; return t
}

function cssColor(expr, fallback) {
  try { const p = document.createElement('span'); p.style.cssText = 'position:absolute;left:-9999px;width:0;height:0;color:' + expr; document.body.appendChild(p); const r = getComputedStyle(p).color; p.remove(); return new Color(r || fallback) }
  catch (e) { return new Color(fallback) }
}
function readColors() {
  const cs = getComputedStyle(document.documentElement)
  const c = (n, f) => new Color((cs.getPropertyValue(n).trim() || f))
  return { void: c('--scene-void', '#f3f1ec'), floor: c('--scene-floor', '#ece7dd'), volume: c('--scene-volume', '#e9e3d7'), volume2: c('--scene-volume-2', '#dcd5c6'), accent: cssColor('var(--accent-edge)', '#c8a04e') }
}
function makeShadowTexture() {
  // soft contact blob: a darker, tighter core (the AO contact directly under
  // the piece) fading through a long, gentle penumbra — grounds without a hard rim.
  const s = 256, cv = document.createElement('canvas'); cv.width = cv.height = s
  const ctx = cv.getContext('2d'), g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
  g.addColorStop(0.00, 'rgba(0,0,0,0.62)')
  g.addColorStop(0.22, 'rgba(0,0,0,0.42)')
  g.addColorStop(0.50, 'rgba(0,0,0,0.18)')
  g.addColorStop(0.78, 'rgba(0,0,0,0.05)')
  g.addColorStop(1.00, 'rgba(0,0,0,0)')
  ctx.fillStyle = g; ctx.fillRect(0, 0, s, s); return new CanvasTexture(cv)
}

export function initHero3d({ gsap, ScrollTrigger, reduceMotion, lite, container }) {
  if (!container) return { ok: false }
  let renderer
  try { renderer = new WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' }) }
  catch (e) { return { ok: false } }

  const col = readColors()
  const WARM = new Color(0xffd9a8)
  const EDGE_COLOR = col.accent
  const TONE = { upholstery: new Color('#b6a585'), clay: new Color('#b5835a'), wood: new Color('#8a6a44') }
  const SAGE = new Color('#7e8a68'), TERRA = new Color('#a8674a'), CERAMIC = new Color('#e8e3d8')
  const W = () => container.clientWidth, H = () => container.clientHeight

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lite ? 1.5 : 1.75)) // mobile capped lower for fill-rate
  renderer.setSize(W(), H(), false)
  renderer.setClearColor(col.void, 1)
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  const canvas = renderer.domElement
  canvas.style.cssText = 'width:100%;height:100%;display:block'
  container.appendChild(canvas)

  const scene = new Scene()
  scene.background = col.void
  scene.fog = new Fog(col.void, 9, 22)

  // ---------- lighting ----------
  const hemi = new HemisphereLight(0xffffff, col.floor.getHex(), 0.95); scene.add(hemi)
  const dir = new DirectionalLight(0xffffff, 0.55); dir.position.set(-4, 6, 5); scene.add(dir)
  scene.add(new AmbientLight(0xffffff, lite ? 0.5 : 0.12)) // mobile: baked ambient stands in for the HDRI
  const DIR_BASE = dir.color.clone(), HEMI_BASE = hemi.color.clone()

  // ---------- REAL HDRI environment (lazy → PMREM; skipped on mobile-lite) ----------
  function loadEnv() {
    if (lite) return
    new HDRLoader().load(HDRI_URL, (tex) => {
      tex.mapping = EquirectangularReflectionMapping
      const pm = new PMREMGenerator(renderer)
      scene.environment = pm.fromEquirectangular(tex).texture
      scene.environmentIntensity = 0.95
      tex.dispose(); pm.dispose()
      needsRender = true
      if (!subscribed) renderOnce() // refresh the reduced-motion still frame once the HDRI lands
    }, undefined, (e) => console.warn('HDRI failed, baked ambient fallback:', e))
  }

  const camera = new PerspectiveCamera(40, W() / H(), 0.1, 100)
  const target = new Vector3(0, 0.35, -0.1)
  const CAM_END = { x: 4.2, y: 2.4, z: 5.4 }, CAM_START = { x: 5.6, y: 5.4, z: 8.8 }
  camera.position.set(CAM_END.x, CAM_END.y, CAM_END.z)
  const moteApex = new Vector3(0, 1.4, 0.5)

  // ---------- template materials ----------
  // MeshPhysical adds sheen (fabric) / clearcoat (wood) so surfaces catch the
  // HDRI with believable specular depth. Mobile keeps both at 0 → standard cost.
  const CC = lite ? 0 : 0.35, SH = lite ? 0 : 0.55
  const fabricMat = new MeshPhysicalMaterial({ color: col.volume, roughness: 0.95, metalness: 0, sheen: SH, sheenRoughness: 0.85, sheenColor: new Color(0xffffff) })
  const woodMat = new MeshPhysicalMaterial({ color: col.volume, roughness: 0.5, metalness: 0, clearcoat: CC, clearcoatRoughness: 0.5 })
  const rugMat = new MeshStandardMaterial({ color: col.volume2, roughness: 1.0, metalness: 0 })
  const baseVol = new MeshStandardMaterial({ color: col.volume, roughness: 0.94, metalness: 0 }) // pendant cord/shade (neutral)
  const accentMat = new MeshStandardMaterial({ color: col.accent, roughness: 0.4, metalness: 0 })
  const floor = new Mesh(new PlaneGeometry(60, 60), new MeshStandardMaterial({ color: col.floor, roughness: 1 }))
  floor.rotation.x = -Math.PI / 2; scene.add(floor)

  // ---------- contact shadows ----------
  const shadowTex = makeShadowTexture(), shadows = []
  function addShadow(x, z, sx, sz, opacity) {
    const m = new Mesh(new PlaneGeometry(sx, sz), new MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0, depthWrite: false }))
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.012, z); scene.add(m); shadows.push({ mesh: m, target: opacity }); return m
  }

  // ---------- procedural PBR surface families (shared, baked once) ----------
  const MAP = lite ? 128 : 256
  const families = (() => {
    const mk = (pat, str, rB, rC, nS, density) => { const hc = fillHeight(MAP, PAT[pat]); return { normal: normalTex(hc, str), rough: roughTex(hc, rB, rC), nS, density } }
    return { fabric: mk('fabric', 2.2, 0.92, 0.25, 0.6, 3.0), wood: mk('wood', 1.4, 0.55, 0.35, 0.35, 1.6), rug: mk('rug', 2.6, 0.98, 0.18, 0.8, 3.5) }
  })()
  function applySurface(mesh, fam) {
    if (!fam) return
    mesh.geometry.computeBoundingBox(); const bb = mesh.geometry.boundingBox
    const dims = [bb.max.x - bb.min.x, bb.max.y - bb.min.y, bb.max.z - bb.min.z].sort((a, b) => b - a)
    const ru = Math.max(1, Math.round(dims[0] * fam.density)), rv = Math.max(1, Math.round(dims[1] * fam.density))
    const nm = fam.normal.clone(); nm.repeat.set(ru, rv)
    const rm = fam.rough.clone(); rm.repeat.set(ru, rv)
    const m = mesh.material; m.normalMap = nm; m.roughnessMap = rm; m.normalScale.set(fam.nS, fam.nS); m.needsUpdate = true
  }

  // ---------- piece factory (wireframe materialisation + per-piece materials) ----------
  const addMesh = (parent, geo, mat) => { const m = new Mesh(geo, mat); parent.add(m); return m }
  const pieces = []
  function piece(buildFn, { final, scatter, tone = null, rough = 0.94, surface = null }) {
    const outer = new Group(), inner = new Group(); outer.add(inner); buildFn(inner)
    const meshes = []; inner.traverse((o) => { if (o.isMesh) meshes.push(o) })
    const solidMats = [], glowMats = [], edgeMats = [], edgeSegs = []
    let bulbMat = null
    for (const o of meshes) {
      const m = o.material.clone(); m.transparent = true; m.opacity = 0; m.depthWrite = false
      m.emissive = (m.emissive ? m.emissive.clone() : new Color(0)); o.material = m; solidMats.push(m)
      if (o.name === 'bulb') { m.color.copy(WARM); m.emissive.copy(WARM); m.emissiveIntensity = 0.05; bulbMat = m }
      else { m.emissive.copy(WARM); m.emissiveIntensity = 0; glowMats.push(m) }
      if (surface && o.name !== 'bulb') applySurface(o, families[surface])
      const seg = new LineSegments(new EdgesGeometry(o.geometry, 25), new LineBasicMaterial({ color: EDGE_COLOR, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }))
      o.add(seg); edgeMats.push(seg.material); edgeSegs.push(seg)
    }
    outer.position.set(final.p[0], final.p[1], final.p[2]); outer.rotation.set(final.r[0], final.r[1], final.r[2]); scene.add(outer)
    const p = { outer, inner, final, scatter, solidMats, glowMats, edgeMats, edgeSegs, bulbMat, tone, rough, baseColor: solidMats[0].color.clone(), baseRough: solidMats[0].roughness, amp: 0.018 + Math.random() * 0.03, rot: 0.006 + Math.random() * 0.01, phase: Math.random() * Math.PI * 2, speed: 0.5 + Math.random() * 0.4 }
    pieces.push(p); return p
  }

  /* Balanced, centred arrangement (framed by the final camera, look-at x=0):
     rug · sofa · coffee table · pendant all share the central axis (x=0);
     shelving sits to the right, the plant prop to the left. Contact shadows
     are nudged with the key light (from -4,6,5 → falls toward +x,-z). */
  // ===== RUG → clay (centred anchor) =====
  piece((g) => { addMesh(g, new RoundedBoxGeometry(3.3, 0.05, 2.3, 2, 0.025), rugMat).position.y = 0.025 },
    { final: { p: [0, 0, 0.25], r: [0, 0, 0] }, scatter: { p: [0.6, 0.3, 1.6], r: [0.05, 0, 0.06] }, tone: TONE.clay, rough: 1.0, surface: 'rug' })
  addShadow(0.02, 0.22, 3.9, 2.9, 0.16)

  // ===== SOFA → upholstery (CENTRED over the rug, square to the room) =====
  piece((g) => {
    addMesh(g, new RoundedBoxGeometry(1.95, 0.42, 0.92, 3, 0.08), fabricMat).position.y = 0.34
    const back = addMesh(g, new RoundedBoxGeometry(1.95, 0.62, 0.22, 3, 0.07), fabricMat); back.position.set(0, 0.64, -0.36)
    for (const sx of [-0.86, 0.86]) { const a = addMesh(g, new RoundedBoxGeometry(0.24, 0.52, 0.92, 3, 0.07), fabricMat); a.position.set(sx, 0.44, 0) }
    for (const cx of [-0.45, 0.45]) { const c = addMesh(g, new RoundedBoxGeometry(0.82, 0.2, 0.74, 3, 0.08), fabricMat); c.position.set(cx, 0.62, 0.04) }
  }, { final: { p: [0, 0, -0.6], r: [0, 0.04, 0] }, scatter: { p: [-2.3, 1.0, -1.9], r: [-0.1, 0.5, -0.15] }, tone: TONE.upholstery, rough: 0.95, surface: 'fabric' })
  addShadow(0.12, -0.66, 2.4, 1.35, 0.24)

  // ===== COFFEE TABLE → wood (centred in front of the sofa) =====
  piece((g) => {
    addMesh(g, new RoundedBoxGeometry(1.15, 0.09, 0.62, 3, 0.04), woodMat).position.y = 0.34
    for (const [lx, lz] of [[-0.5, -0.24], [0.5, -0.24], [-0.5, 0.24], [0.5, 0.24]]) { const leg = addMesh(g, new CylinderGeometry(0.03, 0.03, 0.34, 12), woodMat); leg.position.set(lx, 0.17, lz) }
  }, { final: { p: [0, 0, 0.5], r: [0, 0, 0] }, scatter: { p: [1.5, 0.55, 1.6], r: [0.25, -0.25, 0.15] }, tone: TONE.wood, rough: 0.55, surface: 'wood' })
  addShadow(0.08, 0.46, 1.6, 1.0, 0.2)

  // ===== SHELVING → wood (to the right) =====
  piece((g) => {
    for (const ux of [-0.42, 0.42]) { const up = addMesh(g, new RoundedBoxGeometry(0.07, 1.7, 0.34, 2, 0.02), woodMat); up.position.set(ux, 0.85, 0) }
    for (const sy of [0.18, 0.62, 1.06, 1.5]) { const sh = addMesh(g, new RoundedBoxGeometry(0.92, 0.05, 0.34, 2, 0.02), woodMat); sh.position.set(0, sy, 0) }
  }, { final: { p: [1.95, 0, -0.55], r: [0, -0.32, 0] }, scatter: { p: [3.5, 0.25, -1.1], r: [0.05, -0.8, 0.1] }, tone: TONE.wood, rough: 0.55, surface: 'wood' })
  addShadow(2.12, -0.72, 1.35, 0.7, 0.22)

  // ===== PENDANT (neutral greige; centred above the table; lights in P4) =====
  piece((g) => {
    const cord = addMesh(g, new CylinderGeometry(0.008, 0.008, 0.9, 8), baseVol); cord.position.y = 2.05
    const shade = addMesh(g, new CylinderGeometry(0.001, 0.18, 0.26, 24, 1, true), baseVol); shade.position.y = 1.55
    const bulb = addMesh(g, new SphereGeometry(0.07, 16, 16), accentMat); bulb.position.y = 1.5; bulb.name = 'bulb'
  }, { final: { p: [0, 0, 0.5], r: [0, 0, 0] }, scatter: { p: [0, 1.1, 1.0], r: [0.15, 0, 0.2] } })

  const bulbMat = pieces[pieces.length - 1].bulbMat
  const [, sofaP, coffeeP, shelfP] = pieces

  // ---------- props (4-cap) ----------
  const props = []
  function addProp(parent, buildFn, drop) {
    const group = new Group(); buildFn(group); parent.add(group)
    const mats = []; group.traverse((o) => { if (o.isMesh) { const m = o.material; m.transparent = true; mats.push({ m, o: m.opacity }); m.opacity = 0 } })
    props.push({ group, mats, baseY: group.position.y, drop })
  }
  // Shelving styling — restrained: a flat book stack on the upper-mid shelf and
  // one small bowl on the lower shelf. The other two shelves stay empty on purpose.
  addProp(shelfP.inner, (g) => {
    g.position.set(0, 0, 0)
    // (a) small stack of books lying FLAT on shelf y≈1.06 (top 1.085)
    const bookCols = [TONE.wood, col.accent, new Color('#cdbfa6')], bx = [-0.04, -0.01, 0.02], bry = [0, 0.05, -0.04]
    bookCols.forEach((c, i) => {
      const b = new Mesh(new RoundedBoxGeometry(0.34, 0.035, 0.22, 2, 0.012), new MeshStandardMaterial({ color: c, roughness: 0.8 }))
      b.position.set(bx[i], 1.105 + i * 0.037, 0); b.rotation.y = bry[i]; g.add(b)
    })
    // (b) one modest decorative bowl on shelf y≈0.62 (top 0.645)
    const bowl = new Mesh(new CylinderGeometry(0.1, 0.07, 0.075, 22), new MeshPhysicalMaterial({ color: CERAMIC, roughness: 0.3, metalness: 0.05, clearcoat: CC * 0.6, clearcoatRoughness: 0.4 }))
    bowl.position.set(0.12, 0.683, 0); g.add(bowl)
  }, 0.4)
  addProp(coffeeP.inner, (g) => {
    g.position.set(0, 0.475, 0) // centred on the table top, flush on the surface
    g.add(new Mesh(new CylinderGeometry(0.05, 0.07, 0.18, 16), new MeshStandardMaterial({ color: CERAMIC, roughness: 0.35, metalness: 0.1 })))
    for (const [x, zr] of [[-0.02, 0.12], [0.03, -0.16]]) { const s = new Mesh(new CylinderGeometry(0.004, 0.004, 0.22, 6), new MeshStandardMaterial({ color: SAGE, roughness: 0.9 })); s.position.set(x, 0.18, 0); s.rotation.z = zr; g.add(s) }
  }, 0.35)
  addProp(sofaP.inner, (g) => {
    g.position.set(0.5, 0.62, 0.08)
    const c = new Mesh(new RoundedBoxGeometry(0.42, 0.14, 0.42, 4, 0.06), new MeshPhysicalMaterial({ color: TONE.clay, roughness: 0.95, sheen: SH, sheenRoughness: 0.85 }))
    applySurface(c, families.fabric); c.rotation.set(0.1, 0.3, 0.05); g.add(c)
  }, 0.45)
  // Floor PLANT (left) — balances the shelving on the right. A terracotta pot
  // + upright stylized leaf blades in two muted greens. Grounded with a soft
  // contact shadow so it sits on the floor like everything else.
  addProp(scene, (g) => {
    g.position.set(-2.0, 0, 0.9)
    const pot = new Mesh(new CylinderGeometry(0.17, 0.12, 0.32, 20), new MeshStandardMaterial({ color: TERRA, roughness: 0.85 })); pot.position.y = 0.16; g.add(pot)
    const soil = new Mesh(new CylinderGeometry(0.155, 0.155, 0.02, 18), new MeshStandardMaterial({ color: new Color('#3a2f25'), roughness: 1 })); soil.position.y = 0.31; g.add(soil)
    const g1 = new MeshStandardMaterial({ color: SAGE, roughness: 0.9 }), g2 = new MeshStandardMaterial({ color: new Color('#5f6f4e'), roughness: 0.9 })
    // [xBase, height, tiltZ, tiltX, mat] — fanned upright blades (snake-plant feel)
    const blades = [[0.0, 0.92, 0.0, 0.0, g1], [0.05, 0.8, -0.16, 0.06, g2], [-0.06, 0.74, 0.18, -0.05, g1], [0.03, 0.84, -0.05, -0.16, g2], [-0.04, 0.66, 0.1, 0.17, g1]]
    for (const [x, hh, rz, rx, mat] of blades) {
      const blade = new Mesh(new CylinderGeometry(0.004, 0.03, hh, 6), mat)
      blade.position.set(x, 0.31 + hh / 2, 0); blade.rotation.set(rx, 0, rz); g.add(blade)
    }
    const sh = new Mesh(new PlaneGeometry(0.72, 0.72), new MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: 0.5, depthWrite: false })); sh.rotation.x = -Math.PI / 2; sh.position.set(0.06, 0.012, -0.04); g.add(sh)
  }, 0.5)

  // ---------- blueprint floor-plan ("the drawing before the build") ----------
  // Thin accent-gold top-down plan on the floor — furniture footprints + a few
  // dimension ticks. Faintly visible in the open space at scroll 0; fades back
  // as the real furniture settles onto its footprint (the object replaces the
  // drawing — mirrors the site's blueprint-lens reveal). Omitted on mobile-lite.
  let planMat = null
  const PLAN_MAX = 0.4, PLAN_MIN = 0.06
  if (!lite) {
    const P = []
    const rect = (cx, cz, w, d, rot = 0) => {
      const hw = w / 2, hd = d / 2, c = Math.cos(rot), s = Math.sin(rot)
      const pt = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([x, z]) => [cx + x * c - z * s, cz + x * s + z * c])
      for (let i = 0; i < 4; i++) { const a = pt[i], b = pt[(i + 1) % 4]; P.push(a[0], 0.02, a[1], b[0], 0.02, b[1]) }
    }
    const circ = (cx, cz, r, n = 22) => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2; P.push(cx + Math.cos(a) * r, 0.02, cz + Math.sin(a) * r, cx + Math.cos(b) * r, 0.02, cz + Math.sin(b) * r) } }
    const seg = (x1, z1, x2, z2) => P.push(x1, 0.02, z1, x2, 0.02, z2)
    rect(0, 0.25, 3.3, 2.3)             // rug
    rect(0, -0.6, 1.95, 0.92)           // sofa footprint
    rect(0, 0.5, 1.15, 0.62)            // coffee table
    rect(1.95, -0.55, 0.9, 0.34, -0.32) // shelving (rotated to match)
    circ(-2.0, 0.9, 0.22)               // plant
    circ(0, 0.5, 0.09, 14)              // pendant drop point
    const z0 = 1.55                     // a dimension run with ticks along the front
    seg(-1.65, z0, 1.65, z0)
    for (const x of [-1.65, -0.825, 0, 0.825, 1.65]) seg(x, z0 - 0.06, x, z0 + 0.06)
    seg(-1.9, -0.9, -1.9, 1.4); seg(-1.96, -0.9, -1.84, -0.9); seg(-1.96, 1.4, -1.84, 1.4) // depth dim (left)
    const geo = new BufferGeometry(); geo.setAttribute('position', new Float32BufferAttribute(new Float32Array(P), 3))
    planMat = new LineBasicMaterial({ color: col.accent, transparent: true, opacity: PLAN_MAX, depthWrite: false, toneMapped: false })
    const plan = new LineSegments(geo, planMat); plan.renderOrder = -1; scene.add(plan) // drawn under; depth-tested so furniture occludes it
  }

  // ---------- dust motes (desktop assembly only) ----------
  let motes = null, motePos = null, moteSeed = null
  function makeMotes() {
    const N = 20; motePos = new Float32Array(N * 3); moteSeed = []
    for (let i = 0; i < N; i++) moteSeed.push({ angle: Math.random() * Math.PI * 2, maxR: 0.32 + Math.random() * 0.28, fall: 0.018 + Math.random() * 0.04, phase: Math.random() * Math.PI * 2, y0: Math.random() })
    const geo = new BufferGeometry(); geo.setAttribute('position', new Float32BufferAttribute(motePos, 3))
    motes = new Points(geo, new PointsMaterial({ color: 0xffe7c4, size: 0.05, sizeAttenuation: true, transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending, toneMapped: false }))
    motes.renderOrder = 2; scene.add(motes); placeMotes(0)
  }
  function placeMotes(t) {
    if (!motes) return
    for (let i = 0; i < moteSeed.length; i++) { const s = moteSeed[i], h = (((s.y0 - t * s.fall) % 1) + 1) % 1, r = s.maxR * (1 - h), a = s.angle + Math.sin(t * 0.25 + s.phase) * 0.4; motePos[i * 3] = moteApex.x + Math.cos(a) * r; motePos[i * 3 + 1] = 0.08 + h * (moteApex.y - 0.08); motePos[i * 3 + 2] = moteApex.z + Math.sin(a) * r }
    motes.geometry.attributes.position.needsUpdate = true
  }

  // ---------- single-driver render ----------
  let needsRender = true, subscribed = false
  const markDirty = () => { needsRender = true }
  function renderOnce() { camera.lookAt(target); renderer.render(scene, camera); needsRender = false }
  function tick() {
    if (!reduceMotion && !lite) { // idle float + motes: desktop only (mobile motion comes from the autoplay timeline)
      const t = performance.now() * 0.001
      for (const p of pieces) { p.inner.position.y = Math.sin(t * p.speed + p.phase) * p.amp; p.inner.rotation.z = Math.sin(t * p.speed * 0.7 + p.phase) * p.rot }
      needsRender = true
      if (motes && motes.material.opacity > 0.01) placeMotes(t)
    }
    if (needsRender) renderOnce()
  }
  function start() { if (subscribed) return; subscribed = true; needsRender = true; gsap.ticker.add(tick) }
  function stop() { if (!subscribed) return; subscribed = false; gsap.ticker.remove(tick) }
  function resize() { renderer.setSize(W(), H(), false); camera.aspect = W() / H(); camera.updateProjectionMatrix(); needsRender = true; if (!subscribed) renderOnce() }
  window.addEventListener('resize', resize)
  if (!reduceMotion) { const io = new IntersectionObserver((es) => { for (const e of es) { if (e.isIntersecting) start(); else stop() } }, { threshold: 0 }); io.observe(container) }

  if (location.search.includes('debug3d')) {
    window.__hero3d = {
      renderer, scene, camera, PB, PIN_PCT, pieces, props,
      info: () => ({ ...renderer.info.render, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures }),
      state: () => ({ maxSolidOpacity: Math.max(...pieces.flatMap((p) => p.solidMats.map((m) => m.opacity))), sofaHex: '#' + pieces[1].solidMats[0].color.getHexString(), hasNormalMap: !!pieces[1].solidMats[0].normalMap, propOpacity: props.map((pr) => +pr.mats[0].m.opacity.toFixed(2)), bulbEmissive: +bulbMat.emissiveIntensity.toFixed(2), edgesVisible: pieces[0].edgeSegs[0].visible, env: scene.environment ? +(scene.environmentIntensity).toFixed(2) : 0, planOpacity: planMat ? +planMat.opacity.toFixed(3) : null }),
    }
  }

  // ---------- camera + finished-state helpers ----------
  function updateCamera(t) {
    const x = lerp(CAM_START.x, CAM_END.x, t), y = lerp(CAM_START.y, CAM_END.y, t), z = lerp(CAM_START.z, CAM_END.z, t)
    const orbit = (1 - t) * 0.12, dx = x - target.x, dz = z - target.z, ca = Math.cos(orbit), sa = Math.sin(orbit)
    camera.position.set(target.x + dx * ca - dz * sa, y, target.z + dx * sa + dz * ca); needsRender = true
  }
  function updateCameraHold(p) { const k = p * 0.08; camera.position.set(lerp(CAM_END.x, target.x, k), lerp(CAM_END.y, target.y, k), lerp(CAM_END.z, target.z, k)); needsRender = true }
  function setMaterialized(p) { p.solidMats.forEach((m) => { m.opacity = 1; m.depthWrite = true }); p.edgeMats.forEach((m) => { m.opacity = 0 }) }
  function setColored() { for (const p of pieces) { if (!p.tone) continue; p.solidMats.forEach((m) => { m.color.copy(p.tone); m.roughness = p.rough }) } }
  function setStyled() { for (const pr of props) { pr.group.position.y = pr.baseY; pr.mats.forEach(({ m, o }) => { m.opacity = o }) } }
  function applyRoomLight(k) {
    dir.intensity = 0.55 + 0.45 * k; hemi.intensity = 0.95 + 0.18 * k
    dir.color.copy(DIR_BASE).lerp(WARM, 0.55 * k); hemi.color.copy(HEMI_BASE).lerp(WARM, 0.4 * k)
    if (bulbMat) bulbMat.emissiveIntensity = 0.05 + 1.5 * k
    shadows.forEach((s) => { s.mesh.material.opacity = s.target * (1 + 0.28 * k) }); needsRender = true
  }

  // snap the whole room to its finished, lit state (static frame)
  function setFinishedRoom({ hideEdges = true } = {}) {
    pieces.forEach(setMaterialized)
    if (hideEdges) pieces.forEach((p) => p.edgeSegs.forEach((seg) => { seg.visible = false }))
    setColored(); setStyled()
    shadows.forEach((s) => { s.mesh.material.opacity = s.target })
    if (planMat) planMat.opacity = PLAN_MIN
    applyRoomLight(1)
  }

  /* Add the full six-phase assembly to a timeline. Identical tweens for the
     desktop scrub and the mobile autoplay; only the headline-fade is desktop-
     only (mobile keeps the headline visible — it never owns the scroll). */
  function buildAssembly(tl, { mobile = false } = {}) {
    const camProxy = { t: 0 }
    tl.to(camProxy, { t: 1, duration: PB.assembleEnd, ease: 'power2.inOut', onUpdate: () => updateCamera(camProxy.t) }, 0)
    if (!mobile) tl.to('.hero__eyebrow, .hero__title, .hero__foot, .hero__scroll', { opacity: 0.15, y: -26, duration: 0.4, ease: 'power1.out' }, 0)
    if (planMat) tl.fromTo(planMat, { opacity: PLAN_MAX }, { opacity: PLAN_MIN, duration: PB.assembleEnd, ease: 'power1.in', onUpdate: markDirty }, 0)

    // PHASE 1 — ASSEMBLE (wireframe → greige volumes)
    const n = pieces.length, MOVE = 0.13, STEP = (PB.assembleEnd - PB.emptyEnd - MOVE) / Math.max(1, n - 1)
    pieces.forEach((p, i) => {
      const at = PB.emptyEnd + i * STEP, land = at + MOVE
      tl.fromTo(p.outer.position, { x: p.scatter.p[0], y: p.scatter.p[1], z: p.scatter.p[2] }, { x: p.final.p[0], y: p.final.p[1], z: p.final.p[2], duration: MOVE }, at)
      tl.fromTo(p.outer.rotation, { x: p.scatter.r[0], y: p.scatter.r[1], z: p.scatter.r[2] }, { x: p.final.r[0], y: p.final.r[1], z: p.final.r[2], duration: MOVE }, at)
      tl.fromTo(p.edgeMats, { opacity: 0 }, { opacity: 0.85, duration: 0.05, ease: 'power1.out' }, at)
      tl.fromTo(p.solidMats, { opacity: 0 }, { opacity: 1, duration: MOVE * 0.6, ease: 'power1.inOut', onUpdate: () => { const o = p.solidMats[0].opacity; for (const m of p.solidMats) m.depthWrite = o > 0.5; needsRender = true } }, at + MOVE * 0.35)
      tl.to(p.edgeMats, { opacity: 1.0, duration: 0.04, ease: 'power2.out' }, land - 0.05)
      tl.to(p.edgeMats, { opacity: 0, duration: 0.06, ease: 'power2.in' }, land - 0.01)
      if (p.glowMats.length) { tl.to(p.glowMats, { emissiveIntensity: 0.32, duration: 0.04, ease: 'power2.out' }, land - 0.05); tl.to(p.glowMats, { emissiveIntensity: 0, duration: 0.07, ease: 'power2.in' }, land) }
    })
    shadows.forEach((s, i) => { tl.fromTo(s.mesh.material, { opacity: 0 }, { opacity: s.target, duration: 0.18 }, PB.emptyEnd + i * STEP + MOVE * 0.55) })

    // PHASE 2 — FINISH (greige → 3-tone palette: colour + roughness)
    const colored = pieces.filter((p) => p.tone), colorSpan = PB.colorEnd - PB.assembleEnd, colorDur = colorSpan * 0.78
    colored.forEach((p, i) => {
      const at = PB.assembleEnd + i * ((colorSpan - colorDur) / Math.max(1, colored.length - 1)), k = { v: 0 }
      tl.to(k, { v: 1, duration: colorDur, ease: 'power2.inOut', onUpdate: () => { const t = k.v; for (const m of p.solidMats) { m.color.copy(p.baseColor).lerp(p.tone, t); m.roughness = lerp(p.baseRough, p.rough, t) } needsRender = true } }, at)
    })

    // PHASE 3 — STYLE (props drop in)
    const styleSpan = PB.styleEnd - PB.colorEnd, propDur = 0.07, propStep = props.length > 1 ? (styleSpan - propDur) / (props.length - 1) : 0
    props.forEach((pr, i) => {
      const k = { v: 0 }
      tl.to(k, { v: 1, duration: propDur, ease: 'power3.out', onUpdate: () => { const t = k.v; pr.group.position.y = pr.baseY + pr.drop * (1 - t); for (const { m, o } of pr.mats) m.opacity = o * t; needsRender = true } }, PB.colorEnd + i * propStep)
    })

    // PHASE 4 — LIGHT (pendant on, scene warms, motes if present)
    const light = { k: 0 }
    tl.to(light, { k: 1, duration: PB.lightEnd - PB.styleEnd, ease: 'power2.out', onUpdate: () => applyRoomLight(light.k) }, PB.styleEnd)
    if (motes) tl.fromTo(motes.material, { opacity: 0 }, { opacity: 0.6, duration: PB.lightEnd - PB.styleEnd, ease: 'power2.out' }, PB.styleEnd)

    // PHASE 5 — HOLD (gentle push-in)
    const camPush = { p: 0 }
    tl.to(camPush, { p: 1, duration: 1 - PB.lightEnd, ease: 'sine.inOut', onUpdate: () => updateCameraHold(camPush.p) }, PB.lightEnd)
    return tl
  }

  // crude low-end gate (static signals only — the runtime FPS probe catches the rest)
  function isLowEnd() {
    const cores = navigator.hardwareConcurrency || 8
    const mem = navigator.deviceMemory // undefined on iOS Safari
    return cores <= 3 || (mem !== undefined && mem <= 2)
  }
  const AUTOPLAY_SEC = 3.6

  // ===================== MODE WIRING =====================
  const desktopAssembly = !reduceMotion && !lite
  loadEnv() // lazy HDRI (desktop + reduced); mobile uses baked ambient

  // ---------- DESKTOP: scroll-pinned, scrubbed assembly (unchanged) ----------
  if (desktopAssembly) {
    makeMotes(); updateCamera(0)
    const hero = container.closest('.hero') || container
    const tl = gsap.timeline({
      defaults: { ease: 'power3.out' },
      scrollTrigger: { trigger: hero, start: 'top top', end: '+=' + PIN_PCT + '%', pin: true, scrub: 1, anticipatePin: 1, invalidateOnRefresh: true, onUpdate: markDirty },
    })
    buildAssembly(tl, { mobile: false })
    if (window.__hero3d) window.__hero3d.tl = tl
    start()
    return { ok: true }
  }

  // ---------- MOBILE: auto-played assembly, never scroll-driven ----------
  // Touch + motion-OK + not obviously weak → run the assembly ONCE on its own
  // timeline. No pin, no scrub: the user scrolls natively the whole time. The
  // headline shows instantly; this fades in after a quick FPS probe.
  if (lite && !reduceMotion && !isLowEnd()) {
    const tl = gsap.timeline({ paused: true, onUpdate: markDirty })
    buildAssembly(tl, { mobile: true })
    tl.timeScale(tl.duration() / AUTOPLAY_SEC) // normalise playback to ~AUTOPLAY_SEC seconds

    const snapFinished = () => { tl.progress(1); pieces.forEach((p) => p.edgeSegs.forEach((seg) => { seg.visible = false })); needsRender = true }

    // --- runtime FPS gate: probe the FINISHED (heaviest) scene with the canvas
    //     faded out; if it can't hold ~30fps, reveal the static room instead of
    //     risking a janky autoplay. "A stutter is worse than static." ----------
    tl.progress(1)                                // render the finished frame to measure
    canvas.style.opacity = '0'
    const probe = { skip: 6, n: 0, sum: 0 }
    function probeTick(_t, dt) {
      renderOnce()
      if (probe.skip > 0) { probe.skip--; return }
      probe.sum += dt; probe.n++
      if (probe.n < 18) return
      gsap.ticker.remove(probeTick)
      const avgMs = probe.sum / probe.n
      canvas.style.transition = 'opacity .45s ease'

      if (avgMs > 33) { // < ~30fps → keep the static finished room
        pieces.forEach((p) => p.edgeSegs.forEach((seg) => { seg.visible = false }))
        canvas.style.opacity = '1'; needsRender = true; renderOnce()
        console.info('[hero3d] mobile FPS probe %sms avg → static room', avgMs.toFixed(1))
        return
      }

      // healthy → reset to the empty start (proxies reset on the backward scrub;
      // updateCamera(0) afterwards wins the camera back to the airy start frame)
      tl.progress(0); updateCamera(0)
      canvas.style.opacity = '1'; needsRender = true
      tl.eventCallback('onComplete', () => { stop(); needsRender = true; renderOnce() })

      let played = false
      const io = new IntersectionObserver((es) => {
        const visible = es.some((e) => e.isIntersecting)
        if (visible) { start(); if (!played) { played = true; tl.play() } }
        else { if (tl.progress() < 1) snapFinished(); stop() } // scrolled away → finish in place, stop rendering
      }, { threshold: 0.01 })
      io.observe(container)
    }
    gsap.ticker.add(probeTick)
    if (window.__hero3d) window.__hero3d.tl = tl
    return { ok: true }
  }

  // ---------- STATIC: reduced-motion / low-end / no-WebGL fallback ----------
  setFinishedRoom({ hideEdges: true })
  renderOnce()
  return { ok: true }
}
