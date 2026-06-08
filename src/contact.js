/* ============================================================
   Contact page — shared chrome + form handling.

   BACKEND: Netlify Forms (no server). The <form> in contact/index.html
   carries name="contact" + data-netlify="true", so Netlify registers it
   at deploy time and stores every submission (view them in the Netlify
   dashboard → Forms; add email/Slack notifications there). We submit over
   AJAX below so the user stays on the page with inline success/error.

   Works on the deployed Netlify site only — locally (vite dev/preview)
   the POST just hits the dev server, so test submissions on a Netlify
   preview/deploy. To switch to Formspree instead: set the form's
   action="https://formspree.io/f/XXXX" and POST there (same code path).
   ============================================================ */
import { initSite } from './site.js'

initSite()

const MSG = {
  sending: { bg: 'Изпращане…', en: 'Sending…' },
  success: { bg: 'Благодаря! Съобщението е изпратено — ще се свържем до два работни дни.',
             en: 'Thank you! Your message was sent — we’ll be in touch within two working days.' },
  error: { bg: 'Нещо се обърка. Опитай отново или ни пиши директно на имейла по-долу.',
           en: 'Something went wrong. Please try again, or email us directly below.' },
}

const form = document.querySelector('.cform')
if (form) {
  const statusEl = form.querySelector('.cform__status')
  const btn = form.querySelector('button[type="submit"]')

  const setStatus = (key, tone) => {
    statusEl.dataset.bg = MSG[key].bg
    statusEl.dataset.en = MSG[key].en
    statusEl.textContent = document.documentElement.lang === 'en' ? MSG[key].en : MSG[key].bg
    statusEl.hidden = false
    statusEl.classList.toggle('is-error', tone === 'error')
    statusEl.classList.toggle('is-success', tone === 'success')
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault()
    if (!form.reportValidity()) return
    const honey = form.querySelector('[name="bot-field"]')
    if (honey && honey.value) return // silently drop bots

    setStatus('sending')
    btn.disabled = true
    try {
      const res = await fetch('/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(new FormData(form)).toString(),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      setStatus('success', 'success')
      form.reset()
    } catch (err) {
      console.warn('[contact] submit failed:', err)
      setStatus('error', 'error')
    } finally {
      btn.disabled = false
    }
  })
}
