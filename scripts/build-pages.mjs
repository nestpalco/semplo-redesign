/* ============================================================
   Static page generator — run with: npm run gen
   Reads src/data.js and writes real HTML files so the projects
   index + every project detail page work with JS disabled:
     • projects/index.html              (filterable grid)
     • projects/<slug>/index.html       (hero, facts, gallery, prev/next)
   Nav/footer/head come from the Vite include plugin at serve/build.
   ============================================================ */
import { mkdir, writeFile, rm } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { projects, categories, image, SIZES_CARD, SIZES_FULL } from '../src/data.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const esc = (s) => String(s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const catLabel = (id) => categories.find((c) => c.id === id)?.label || { bg: id, en: id }

function picture(img, sizes, alt, cls, { eager = false } = {}) {
  return `<picture>
        <source type="image/webp" srcset="${img.webp}" sizes="${sizes}">
        <img class="${cls}" src="${img.fallback}" srcset="${img.jpg}" sizes="${sizes}"
             alt="${esc(alt.bg)}" data-en-alt="${esc(alt.en)}" ${eager ? '' : 'loading="lazy" '}decoding="async">
      </picture>`
}

const SITE = 'https://semplodesign.com'

/* full HTML document with shared include placeholders */
function doc({ page, path, titleBg, titleEn, descBg, descEn, body, script }) {
  const url = SITE + path
  return `<!doctype html>
<html lang="bg">
  <head>
    <!-- @include head -->
    <title data-en="${esc(titleEn)}">${esc(titleBg)}</title>
    <meta name="description" data-en-content="${esc(descEn)}" content="${esc(descBg)}" />
    <link rel="canonical" href="${url}" />
    <link rel="alternate" hreflang="bg" href="${url}" />
    <link rel="alternate" hreflang="x-default" href="${url}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:title" content="${esc(titleBg)}" />
    <meta property="og:description" content="${esc(descBg)}" />
  </head>
  <body data-page="${page}">
    <!-- @include nav -->

    <main class="page">
${body}
    </main>

    <!-- @include footer -->
    <script type="module" src="${script}"></script>
  </body>
</html>
`
}

/* ---------------- projects index ---------------- */
function projectsIndex() {
  const filters = categories.map((c, i) =>
    `<button class="filter__btn${i === 0 ? ' is-active' : ''}" type="button" data-cursor
              data-filter="${c.id}" aria-pressed="${i === 0 ? 'true' : 'false'}"
              data-en="${esc(c.label.en)}">${esc(c.label.bg)}</button>`).join('\n        ')

  const cards = projects.map((p, i) => {
    const n = String(i + 1).padStart(2, '0')
    return `<a class="proj-card" href="/projects/${p.slug}/" data-category="${p.category}" data-cursor data-cursor-text="Виж">
          <div class="proj-card__media">
            ${picture(image(p.cover), SIZES_CARD, p.alt, 'proj-card__img')}
          </div>
          <div class="proj-card__meta">
            <span class="proj-card__idx">${n}</span>
            <h2 class="proj-card__title" data-en="${esc(p.title.en)}">${esc(p.title.bg)}</h2>
            <p class="proj-card__tag" data-en="${esc(p.tag.en)} · ${p.year}">${esc(p.tag.bg)} · ${p.year}</p>
          </div>
        </a>`
  }).join('\n        ')

  const body = `      <header class="subhead">
        <p class="subhead__eyebrow" data-en="Projects">Проекти</p>
        <h1 class="subhead__title reveal-line-group">
          <span class="reveal-line" data-en="Selected">Избрани</span>
          <span class="reveal-line" data-en="work.">проекти.</span>
        </h1>
        <p class="subhead__lead reveal-up" data-en="Interiors, construction and custom furniture across homes, workplaces and hospitality.">
          Интериори, строителство и мебели по поръчка — за домове, работни места и заведения.
        </p>
      </header>

      <div class="filter" role="group" aria-label="Филтър по категория">
        ${filters}
      </div>

      <section class="proj-grid">
        ${cards}
      </section>`

  return doc({
    page: 'projects',
    path: '/projects/',
    titleBg: 'Проекти — Semplo Design',
    titleEn: 'Projects — Semplo Design',
    descBg: 'Избрани проекти на Semplo Design — жилищни, бизнес и хорека интериори, строителство и мебели по поръчка.',
    descEn: 'Selected Semplo Design projects — residential, commercial and hospitality interiors, construction and custom furniture.',
    body,
    script: '/src/projects.js',
  })
}

/* ---------------- one project detail ---------------- */
function projectDetail(p, i) {
  const prev = projects[(i - 1 + projects.length) % projects.length]
  const next = projects[(i + 1) % projects.length]
  const cat = catLabel(p.category)

  const galleryAlt = (idx) => ({
    bg: `${p.title.bg} — изглед ${idx + 1}`,
    en: `${p.title.en} — view ${idx + 1}`,
  })
  const gallery = p.gallery.map((base, idx) =>
    `<figure class="pgal__item reveal-up">
            ${picture(image(base), SIZES_FULL, galleryAlt(idx), 'pgal__img')}
          </figure>`).join('\n          ')

  const body = `      <a class="page-back" href="/projects/" data-cursor data-en="← All projects">← Всички проекти</a>

      <header class="subhead subhead--project">
        <p class="subhead__eyebrow" data-en="${esc(cat.en)} · ${p.year}">${esc(cat.bg)} · ${p.year}</p>
        <h1 class="subhead__title reveal-line-group">
          <span class="reveal-line" data-en="${esc(p.title.en)}">${esc(p.title.bg)}</span>
        </h1>
        <p class="subhead__lead reveal-up" data-en="${esc(p.summary.en)}">${esc(p.summary.bg)}</p>
      </header>

      <div class="phero">
        ${picture(image(p.cover), SIZES_FULL, p.alt, 'phero__img', { eager: true })}
      </div>

      <dl class="facts reveal-up">
        <div class="facts__row"><dt data-en="Location">Локация</dt><dd data-en="${esc(p.location.en)}">${esc(p.location.bg)}</dd></div>
        <div class="facts__row"><dt data-en="Year">Година</dt><dd>${p.year}</dd></div>
        <div class="facts__row"><dt data-en="Category">Категория</dt><dd data-en="${esc(cat.en)}">${esc(cat.bg)}</dd></div>
        <div class="facts__row"><dt data-en="Scope">Обхват</dt><dd data-en="${esc(p.scope.en)}">${esc(p.scope.bg)}</dd></div>
      </dl>

      <section class="pgal">
          ${gallery}
      </section>

      <nav class="pn" aria-label="Други проекти">
        <a class="pn__link pn__prev" href="/projects/${prev.slug}/" data-cursor>
          <span class="pn__dir" data-en="Previous">Предишен</span>
          <span class="pn__name" data-en="${esc(prev.title.en)}">${esc(prev.title.bg)}</span>
        </a>
        <a class="pn__link pn__next" href="/projects/${next.slug}/" data-cursor>
          <span class="pn__dir" data-en="Next">Следващ</span>
          <span class="pn__name" data-en="${esc(next.title.en)}">${esc(next.title.bg)}</span>
        </a>
      </nav>`

  return doc({
    page: 'projects',
    path: `/projects/${p.slug}/`,
    titleBg: `${p.title.bg} — Semplo Design`,
    titleEn: `${p.title.en} — Semplo Design`,
    descBg: p.summary.bg,
    descEn: p.summary.en,
    body,
    script: '/src/page.js',
  })
}

/* ---------------- write everything ---------------- */
const outDir = resolve(root, 'projects')
await rm(outDir, { recursive: true, force: true })
await mkdir(outDir, { recursive: true })
await writeFile(resolve(outDir, 'index.html'), projectsIndex(), 'utf-8')

for (let i = 0; i < projects.length; i++) {
  const p = projects[i]
  const dir = resolve(outDir, p.slug)
  await mkdir(dir, { recursive: true })
  await writeFile(resolve(dir, 'index.html'), projectDetail(p, i), 'utf-8')
}

/* ---------------- sitemap.xml (kept in sync with the routes) ---------------- */
const today = new Date().toISOString().slice(0, 10)
const urls = ['/', '/projects/', '/process/', '/contact/', ...projects.map((p) => `/projects/${p.slug}/`)]
const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${SITE}${u}</loc><lastmod>${today}</lastmod><changefreq>monthly</changefreq><priority>${u === '/' ? '1.0' : '0.7'}</priority></url>`).join('\n')}
</urlset>
`
await writeFile(resolve(root, 'public', 'sitemap.xml'), xml, 'utf-8')

console.log(`generated projects/index.html + ${projects.length} detail pages + public/sitemap.xml:`)
projects.forEach((p) => console.log(`  /projects/${p.slug}/`))
