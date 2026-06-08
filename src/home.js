/* ============================================================
   Home page — injects data-driven media/stats/contact, then runs
   the home-specific animations (hero, horizontal gallery, count-up,
   process strip). Shared chrome comes from site.js.
   ============================================================ */
import { initSite, initReveals, refreshWhenReady, gsap, ScrollTrigger, reduceMotion } from './site.js'
import { projects, reveal, stats, contact, image, SIZES_CARD } from './data.js'

/* Hero first BG word — flip to compare: 'МЯСТО' ⇄ 'ПЛОЩ' (English stays "Spaces").
   Set here (before i18n captures the BG text) so it's the single source of truth. */
const HERO_BG_FIRST = 'МЯСТО'

function buildPicture({ img, sizes, alt }, imgClass) {
  const picture = document.createElement('picture')
  const source = document.createElement('source')
  source.type = 'image/webp'
  source.srcset = img.webp
  source.sizes = sizes
  const el = document.createElement('img')
  el.className = imgClass
  el.srcset = img.jpg
  el.sizes = sizes
  el.src = img.fallback
  el.alt = alt.bg
  el.loading = 'lazy'
  el.decoding = 'async'
  el.dataset.enAlt = alt.en
  picture.append(source, el)
  return picture
}

function applyHome() {
  // Hero headline: set the BG first word (runs before initI18n, which then
  // captures it as the line's data-bg; data-en="Spaces" is untouched).
  const heroFirst = document.querySelector('.hero__title .line:first-child .line__inner')
  if (heroFirst) heroFirst.textContent = HERO_BG_FIRST

  // Project card photos (cards are real <a> links authored in HTML)
  const cards = document.querySelectorAll('.work .card:not(.card--cta) .card__media')
  cards.forEach((media, i) => {
    const p = projects[i]
    if (!p) return
    media.prepend(buildPicture({ img: image(p.cover), sizes: SIZES_CARD, alt: p.alt }, 'card__media-img'))
  })

  // Signature reveal photo
  const finished = document.querySelector('.reveal__finished')
  if (finished) finished.prepend(buildPicture(reveal, 'reveal__photo'))

  // Stats
  document.querySelectorAll('.stat').forEach((el, i) => {
    const s = stats[i]; if (!s) return
    const num = el.querySelector('.stat__num')
    const label = el.querySelector('.stat__label')
    if (num) { num.dataset.count = String(s.value); num.dataset.suffix = s.suffix; num.textContent = s.value + s.suffix }
    if (label) { label.textContent = s.label.bg; label.dataset.en = s.label.en }
  })

  // Contact
  const mail = document.querySelector('.contact__mail')
  if (mail) { mail.textContent = contact.email; mail.href = 'mailto:' + contact.email }
  const tel = document.querySelector('.contact__link')
  if (tel) { tel.textContent = contact.phone.display; tel.href = 'tel:' + contact.phone.href }
  const addr = document.querySelector('.contact__addr')
  if (addr) { addr.textContent = contact.address.bg; addr.dataset.en = contact.address.en }
}

applyHome()
initSite({ deferReveals: true }) // (1) Lenis + chrome; we run reveals/refresh after pins

/* ---------- Hero headline: visible from first paint ----------
   The kicker, H1, lead and CTA get a fast LOAD entrance (≈1.3s, not tied to
   scroll), so a first-time visitor sees a complete, intentional page at
   scroll 0. The 3D room then assembles BEHIND the headline as they scroll. */
const heroStage = document.querySelector('.hero__stage')
const liteHero = window.matchMedia('(max-width: 768px), (pointer: coarse)').matches

// Pre-hide (synchronously, before first paint) only the pieces we animate in.
// The kicker stays visible from the start as a textual anchor.
if (!reduceMotion) {
  gsap.set('.hero__title .line__inner', { yPercent: 110 })
  gsap.set('.hero__lead, .hero .btn', { opacity: 0, y: 24 })
}

function revealHero() {
  if (reduceMotion) return
  gsap.timeline({ defaults: { ease: 'power4.out' }, delay: 0.1 })
    .to('.hero__title .line__inner', { yPercent: 0, duration: 1.0, stagger: 0.1 })
    .to('.hero__lead, .hero .btn', { opacity: 1, y: 0, duration: 0.8, stagger: 0.08 }, 0.4)
}

// Fire the load entrance immediately — independent of the (lazy) Three.js
// import, so the headline never waits on the 3D bundle.
revealHero()

/* ---------- other home animations (count-up, gallery pin, steps) ---------- */
function setupHomeScroll() {
  if (reduceMotion) return

  // Stat count-up
  gsap.utils.toArray('.stat__num').forEach((num) => {
    const target = parseFloat(num.dataset.count)
    const suffix = num.dataset.suffix || ''
    const obj = { v: 0 }
    ScrollTrigger.create({
      trigger: num, start: 'top 90%', once: true,
      onEnter: () => gsap.to(obj, {
        v: target, duration: 1.6, ease: 'power2.out',
        onUpdate: () => { num.textContent = Math.round(obj.v) + suffix },
      }),
    })
  })

  // Horizontal pinned projects gallery (a pin → created before reveals)
  const track = document.getElementById('workTrack')
  if (track) {
    const getScroll = () => track.scrollWidth - window.innerWidth + parseFloat(getComputedStyle(track).paddingLeft)
    const horizontal = gsap.to(track, {
      x: () => -getScroll(), ease: 'none',
      scrollTrigger: {
        trigger: '.work', start: 'top top', end: () => '+=' + getScroll(),
        pin: true, scrub: 1, invalidateOnRefresh: true, anticipatePin: 1,
      },
    })
    gsap.utils.toArray('.card__media-img').forEach((media) => {
      gsap.fromTo(media, { scale: 1.14 }, {
        scale: 1, ease: 'none',
        scrollTrigger: { trigger: media, containerAnimation: horizontal, start: 'left right', end: 'center center', scrub: true },
      })
    })
  }

  // Process steps stagger
  gsap.from('.step', {
    opacity: 0, y: 24, duration: 0.7, ease: 'power3.out', stagger: 0.08,
    scrollTrigger: { trigger: '.steps', start: 'top 88%' },
  })
}

/* ---------- ordered ScrollTrigger setup ----------
   (2) pins  → (3) reveals  → (4) refresh. The hero pin lives inside the lazy
   hero3d module, so we AWAIT it before creating the reveal triggers — that
   guarantees every reveal below the hero is measured against the pin spacer
   and fixes the blank-viewport-after-hero bug. */
;(async () => {
  if (heroStage) {
    try {
      const { initHero3d } = await import('./hero3d.js')
      initHero3d({ gsap, ScrollTrigger, reduceMotion, lite: liteHero, container: heroStage }) // (2a) hero pin
    } catch (e) {
      console.warn('hero3d unavailable, using static hero:', e)
    }
  }
  setupHomeScroll() // (2b) gallery pin + count-up + steps
  initReveals()     // (3) generic reveal triggers
  refreshWhenReady()// (4) single refresh after fonts + all pins exist
})()
