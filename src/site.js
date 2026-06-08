/* ============================================================
   Shared site chrome — imported by every page entry.
   Call order on a page:  (1) inject any dynamic content,
   then (2) initSite() so i18n picks up injected nodes.
   ============================================================ */
import './style.css'
import 'lenis/dist/lenis.css'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
import { initI18n } from './i18n.js'

gsap.registerPlugin(ScrollTrigger)

export { gsap, ScrollTrigger }
export const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
export const canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches

/* ---------- Lenis smooth scroll, driven by GSAP's ticker so it stays
   in lockstep with ScrollTrigger. Skipped on reduced motion; native
   (non-smoothed) scrolling is kept on touch so it never feels hijacked. */
let _lenis = null
export const getLenis = () => _lenis
function initLenis() {
  if (reduceMotion) return
  _lenis = new Lenis({ lerp: 0.1, smoothWheel: true })
  _lenis.on('scroll', ScrollTrigger.update)
  gsap.ticker.add((time) => _lenis.raf(time * 1000))
  gsap.ticker.lagSmoothing(0)
}

function setYear() {
  const y = new Date().getFullYear()
  document.querySelectorAll('[data-year]').forEach((e) => { e.textContent = y })
}

/* ---------- custom cursor (desktop + motion only) ---------- */
function initCursor() {
  if (!canHover || reduceMotion) return
  const cursor = document.querySelector('.cursor')
  if (!cursor) return
  const ring = cursor.querySelector('.cursor__ring')
  const dot = cursor.querySelector('.cursor__dot')
  const label = document.createElement('span')
  label.className = 'cursor__label'
  cursor.appendChild(label)

  let mx = innerWidth / 2, my = innerHeight / 2
  let rx = mx, ry = my, dx = mx, dy = my
  addEventListener('pointermove', (e) => { mx = e.clientX; my = e.clientY }, { passive: true })

  gsap.ticker.add(() => {
    dx += (mx - dx) * 0.9; dy += (my - dy) * 0.9
    rx += (mx - rx) * 0.18; ry += (my - ry) * 0.18
    dot.style.transform = `translate(${dx}px, ${dy}px) translate(-50%,-50%)`
    label.style.transform = `translate(${dx}px, ${dy}px) translate(-50%,-50%)`
    ring.style.transform = `translate(${rx}px, ${ry}px) translate(-50%,-50%)`
  })

  document.querySelectorAll('[data-cursor]').forEach((t) => {
    t.addEventListener('pointerenter', () => {
      document.body.classList.add('cursor-hover')
      const txt = t.getAttribute('data-cursor-text')
      if (txt) { label.textContent = txt; document.body.classList.add('cursor-text') }
    })
    t.addEventListener('pointerleave', () => document.body.classList.remove('cursor-hover', 'cursor-text'))
  })
  addEventListener('pointerdown', () => document.body.classList.add('cursor-down'))
  addEventListener('pointerup', () => document.body.classList.remove('cursor-down'))

  const hideZone = document.querySelector('[data-cursor-hide]')
  if (hideZone) {
    hideZone.addEventListener('pointerenter', () => cursor.classList.add('is-hidden'))
    hideZone.addEventListener('pointerleave', () => cursor.classList.remove('is-hidden'))
  }
}

/* ---------- scroll progress bar ---------- */
function initProgress() {
  const bar = document.querySelector('.progress__bar')
  if (!bar) return
  gsap.to(bar, { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: 0.3 } })
}

/* ---------- signature blueprint→room reveal (where present) ---------- */
function initRevealLens() {
  const el = document.getElementById('reveal')
  if (!el) return
  const setRadius = () => {
    const r = Math.max(90, Math.min(el.clientWidth, el.clientHeight) * 0.24)
    el.style.setProperty('--r', r + 'px')
  }
  setRadius()
  addEventListener('resize', setRadius)
  if (reduceMotion) return // CSS shows a static split

  let raf = null
  const move = (cx, cy) => {
    const r = el.getBoundingClientRect()
    const x = ((cx - r.left) / r.width) * 100
    const y = ((cy - r.top) / r.height) * 100
    if (raf) return
    raf = requestAnimationFrame(() => {
      el.style.setProperty('--mx', x + '%')
      el.style.setProperty('--my', y + '%')
      raf = null
    })
  }
  el.addEventListener('pointerenter', () => el.classList.add('is-active'))
  el.addEventListener('pointerleave', () => el.classList.remove('is-active'))
  el.addEventListener('pointermove', (e) => move(e.clientX, e.clientY), { passive: true })
  el.addEventListener('touchmove', (e) => {
    el.classList.add('is-active')
    const t = e.touches[0]; if (t) move(t.clientX, t.clientY)
  }, { passive: true })
}

/* ---------- generic scroll reveals (all pages) ----------
   Hidden states are set via gsap.from() only, never in CSS, so
   content stays visible if JS fails or motion is reduced.        */
function initReveals() {
  if (reduceMotion) return
  gsap.utils.toArray('.reveal-up').forEach((node) => {
    if (node.closest('.hero')) return // hero has its own entrance timeline
    gsap.from(node, {
      opacity: 0, y: 28, duration: 0.9, ease: 'power3.out',
      scrollTrigger: { trigger: node, start: 'top 88%' },
    })
  })
  gsap.utils.toArray('.reveal-line-group').forEach((group) => {
    gsap.from(group.querySelectorAll('.reveal-line'), {
      yPercent: 105, opacity: 0, duration: 1, ease: 'power4.out', stagger: 0.1,
      scrollTrigger: { trigger: group, start: 'top 85%' },
    })
  })
}

/* Re-measure all ScrollTriggers once everything is wired, and again once
   web fonts settle (their metrics shift element heights). Call this LAST,
   after Lenis + every pin + every reveal trigger exist, so positions are
   computed against the final document height (incl. pin spacers). */
export function refreshWhenReady() {
  const refresh = () => ScrollTrigger.refresh()
  refresh()
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(refresh)
}

export { initReveals }

/* Init order matters for ScrollTrigger position math:
   (1) Lenis first  → (2) page-specific pins  → (3) reveal triggers
   → (4) refreshWhenReady(). Simple pages (no pins) let initSite() run the
   whole chain; the homepage passes { deferReveals:true } and runs steps
   3–4 itself after its hero/gallery pins are created. */
export function initSite({ deferReveals = false } = {}) {
  document.documentElement.classList.add('js-ready')
  setYear()
  initLenis()                                 // (1) Lenis FIRST
  initI18n(() => ScrollTrigger.refresh())
  initCursor()
  initProgress()
  initRevealLens()
  if (!deferReveals) {
    initReveals()                             // (3) reveal triggers
    refreshWhenReady()                        // (4) refresh after fonts
  }
}
