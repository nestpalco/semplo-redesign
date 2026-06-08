import { defineConfig } from 'vite'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve, dirname, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(fileURLToPath(import.meta.url))

/* ------------------------------------------------------------
   Shared HTML includes — replaces `<!-- @include name -->` with
   partials/name.html at dev-serve AND build time. Output is real
   static HTML, so nav/footer work with JavaScript disabled.
   ------------------------------------------------------------ */
function htmlIncludes() {
  const read = (name) => readFileSync(resolve(root, 'partials', `${name}.html`), 'utf-8')
  return {
    name: 'semplo-html-includes',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        return html.replace(/<!--\s*@include\s+([\w-]+)\s*-->/g, (_, name) => read(name).trim())
      },
    },
  }
}

/* Recursively collect every .html file as a build entry (skip build
   artifacts, deps, partials and asset folders). */
function findHtmlEntries(dir, acc = {}) {
  const SKIP = new Set(['node_modules', 'dist', '.git', 'partials', 'assets', 'public', 'scripts', 'src'])
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(entry.name) || entry.name.startsWith('.')) continue
    const full = resolve(dir, entry.name)
    if (entry.isDirectory()) findHtmlEntries(full, acc)
    else if (entry.name.endsWith('.html')) {
      const key = relative(root, full).replace(/\\/g, '/').replace(/\.html$/, '')
      acc[key] = full
    }
  }
  return acc
}

export default defineConfig({
  appType: 'mpa', // multi-page app: serve real /projects/, /process/, etc.
  plugins: [htmlIncludes()],
  server: { open: true, host: true },
  build: {
    rollupOptions: { input: findHtmlEntries(root) },
  },
})
