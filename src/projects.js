/* ============================================================
   Projects index — category filtering on top of the static grid.
   The grid itself is generated into HTML (scripts/build-pages.mjs)
   so it works with JS disabled; this only adds interactivity.
   ============================================================ */
import { initSite, gsap, ScrollTrigger, reduceMotion } from './site.js'

function initFilters() {
  const grid = document.querySelector('.proj-grid')
  if (!grid) return
  const buttons = [...document.querySelectorAll('.filter__btn')]
  const cards = [...grid.querySelectorAll('.proj-card')]

  buttons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const cat = btn.dataset.filter
      buttons.forEach((b) => {
        const on = b === btn
        b.classList.toggle('is-active', on)
        b.setAttribute('aria-pressed', on ? 'true' : 'false')
      })
      cards.forEach((card) => {
        card.classList.toggle('is-hidden', !(cat === 'all' || card.dataset.category === cat))
      })
      ScrollTrigger.refresh()
    })
  })
}

initFilters()
initSite()

// one-time staggered entrance for the grid (cards are near the top)
if (!reduceMotion) {
  gsap.from('.proj-card', { opacity: 0, y: 24, duration: 0.7, stagger: 0.06, ease: 'power3.out', delay: 0.1 })
}
