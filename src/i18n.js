/* ============================================================
   i18n — Bulgarian (primary) ⇄ English, shared across all pages.
   The chosen language persists in localStorage so it survives
   real page navigations (this is an MPA, not a SPA).

   Translation hooks (BG is the default authored in the HTML):
     [data-en]         → swaps textContent (visible text, <title>)
     [data-en-alt]     → swaps the alt attribute (images)
     [data-en-content] → swaps the content attribute (meta description)
   ============================================================ */
const KEY = 'semplo-lang'

export function initI18n(onChange) {
  const root = document.documentElement

  const texts = [...document.querySelectorAll('[data-en]')]
  texts.forEach((n) => { if (n.dataset.bg === undefined) n.dataset.bg = n.textContent })

  const alts = [...document.querySelectorAll('[data-en-alt]')]
  alts.forEach((n) => { n.dataset.bgAlt = n.getAttribute('alt') || '' })

  const metas = [...document.querySelectorAll('[data-en-content]')]
  metas.forEach((n) => { n.dataset.bgContent = n.getAttribute('content') || '' })

  const apply = (lang) => {
    root.lang = lang
    texts.forEach((n) => { n.textContent = lang === 'en' ? n.dataset.en : n.dataset.bg })
    alts.forEach((n) => { n.setAttribute('alt', lang === 'en' ? n.dataset.enAlt : n.dataset.bgAlt) })
    metas.forEach((n) => { n.setAttribute('content', lang === 'en' ? n.dataset.enContent : n.dataset.bgContent) })
    document.querySelectorAll('.lang__opt').forEach((o) =>
      o.classList.toggle('is-active', o.dataset.lang === lang))
    if (onChange) onChange(lang)
  }

  let lang = 'bg'
  try { const s = localStorage.getItem(KEY); if (s === 'en' || s === 'bg') lang = s } catch {}
  apply(lang)

  document.querySelectorAll('#lang, [data-lang-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = root.lang === 'bg' ? 'en' : 'bg'
      try { localStorage.setItem(KEY, next) } catch {}
      apply(next)
    })
  })
}
