import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

/**
 * Emit one small script per language: `locales/<lang>.js` assigns
 * `window.DracoDeskProDict`. PHP enqueues only the language of the current
 * page, so the app bundle no longer carries all eight dictionaries.
 *
 * Also emit the same validated dictionary as `locales/<lang>.json` so
 * server-side consumers (favorites button labels and the no-dist-JS fallback)
 * read runtime translation data from assets/dist and never need the source
 * tree in a production plugin package.
 */
function localeDictionaryPlugin() {
  return {
    name: 'dracodesk-locale-dictionaries',
    apply: 'build' as const,
    closeBundle() {
      const sourceDir = resolve(__dirname, 'src/shared/locales')
      const targetDir = resolve(__dirname, '../assets/dist/locales')
      mkdirSync(targetDir, { recursive: true })
      for (const file of readdirSync(sourceDir)) {
        if (!file.endsWith('.json')) continue
        const lang = file.replace(/\.json$/, '')
        const raw = readFileSync(join(sourceDir, file), 'utf8').replace(/^\uFEFF/, '').trim()
        const parsed = JSON.parse(raw)
        const json = JSON.stringify(parsed)
        writeFileSync(join(targetDir, `${lang}.js`), `window.DracoDeskProDict=${json};`, 'utf8')
        writeFileSync(join(targetDir, `${lang}.json`), json, 'utf8')
      }
    },
  }
}

export default defineConfig({
  plugins: [react(), localeDictionaryPlugin()],
  root: '.',
  base: './',
  resolve: {
    // P8: never ship a second React. Every React/ReactDOM import resolves to a
    // bridge shim backed by WordPress's `wp-element`. Regex entries are ordered
    // from most specific to least specific (subpaths before their parent).
    alias: [
      { find: /^react\/jsx-runtime$/, replacement: resolve(__dirname, 'src/shims/jsx-runtime.ts') },
      { find: /^react\/jsx-dev-runtime$/, replacement: resolve(__dirname, 'src/shims/jsx-runtime.ts') },
      { find: /^react-dom\/client$/, replacement: resolve(__dirname, 'src/shims/react-dom-client.ts') },
      { find: /^react-dom$/, replacement: resolve(__dirname, 'src/shims/react-dom.ts') },
      { find: /^react$/, replacement: resolve(__dirname, 'src/shims/wp-element.ts') },
      { find: /^@wordpress\/element$/, replacement: resolve(__dirname, 'src/shims/wp-element.ts') },
      { find: '@notifications', replacement: resolve(__dirname, '../includes/notifications') },
    ],
  },
  build: {
    outDir: '../assets/dist',
    emptyOutDir: true,
    manifest: true,
    rollupOptions: {
      input: {
        'src/admin/main': resolve(__dirname, 'src/admin/main.tsx'),
        // Free template editors only. The paid editors live in the add-on.
        'src/admin/template-editors/basic-editor': resolve(__dirname, 'src/admin/template-editors/basic-editor-main.tsx'),
        'src/admin/template-editors/prime-gateway-editor': resolve(__dirname, 'src/admin/template-editors/prime-gateway-editor-main.tsx'),
        'src/admin/template-editors/cobalt-editor': resolve(__dirname, 'src/admin/template-editors/cobalt-editor-main.tsx'),
        'src/admin/template-editors/vitrine-editor': resolve(__dirname, 'src/admin/template-editors/vitrine-editor-main.tsx'),
        'src/customer/main': resolve(__dirname, 'src/customer/main.tsx')
      },
      external: [
        'react-i18next'
      ]
    }
  }
})
