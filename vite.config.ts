import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import mkcert from 'vite-plugin-mkcert'
import { VitePWA } from 'vite-plugin-pwa'

const NODE_MODULES = fileURLToPath(new URL('./node_modules/', import.meta.url))

/** `name` and every package it depends on (read from node_modules' package.json files). */
function dependencyTree(name: string, found = new Set<string>()): Set<string> {
  if (found.has(name)) return found
  found.add(name)
  try {
    const pkg = JSON.parse(readFileSync(`${NODE_MODULES}${name}/package.json`, 'utf8'))
    for (const dep of Object.keys(pkg.dependencies ?? {})) dependencyTree(dep, found)
  } catch {
    // not installed at the top level: nothing more to follow
  }
  return found
}

/** The package a module id belongs to, e.g. "react-dom" or "@pixi/colord". */
function packageOf(id: string): string | null {
  // `[\\/]`: module ids may use either path separator (Windows).
  const parts = id.split(/[\\/]node_modules[\\/]/)
  if (parts.length < 2) return null
  const [first, second] = parts[parts.length - 1].split(/[\\/]/)
  return first.startsWith('@') ? `${first}/${second}` : first
}

// Online play (trystero) is lazy-loaded: keep it and its dependencies out of the vendor file, so
// solo players never download it (docs/MULTIPLAYER.md).
const LAZY_ONLY = dependencyTree('trystero')

/** Output of a git command, or null where git or the repository isn't available. */
function git(args: string): string | null {
  try {
    return execSync(`git ${args}`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return null
  }
}

/**
 * The version shown on the start screen: "<commit date> · <short hash>", e.g.
 * "2026.12.03 · 8568976". Both come from the commit itself, so they are the same wherever it
 * is built, even in a shallow clone (Vercel fetches only the last 10 commits, so a commit
 * count would be wrong there). The date is in the commit's own time zone, not the machine's.
 * "-dev" marks the dev server, and local builds with uncommitted changes; CI builds (Vercel
 * sets CI and VERCEL) are clean checkouts of a commit, whatever their install step leaves in
 * the working tree. Without git: "dev".
 */
function appVersion(command: 'build' | 'serve'): string {
  const date = git('log -1 --format=%cd --date=format:%y%m%d')
  const hash = git('rev-parse --short=4 HEAD')
  if (!date || !hash) return 'dev'
  const ci = Boolean(process.env.CI || process.env.VERCEL)
  const dirty = command === 'serve' || (!ci && Boolean(git('status --porcelain')))
  return `${date}-${hash}${dirty ? '-dev' : ''}`
}

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  define: {
    __APP_VERSION__: JSON.stringify(appVersion(command)),
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
  },
  plugins: [
    react(),
    babel({ presets: [reactCompilerPreset()] }),
    tailwindcss(),
    // Local HTTPS for `npm run dev` / `npm run preview` (not used by `npm run build`).
    // First run downloads mkcert and installs its local CA into your trust store.
    // Skipped under vitest, which also loads this config in serve mode (e.g. in CI).
    process.env.VITEST ? null : mkcert(),
    VitePWA({
      // New versions install in the background and apply on the next load.
      registerType: 'autoUpdate',
      // Icons (favicon, apple-touch, 192/512, maskable) are generated from this image
      // at build time, added to the manifest, and linked in index.html.
      pwaAssets: {
        image: 'public/icon.svg',
        preset: 'minimal-2023',
      },
      manifest: {
        name: 'Sovereign Expanse',
        short_name: 'Sovereign',
        description: 'A real-time-with-pause space strategy game.',
        lang: 'en',
        display: 'fullscreen',
        orientation: "landscape",
        start_url: '/',
        theme_color: '#020617', // slate-950, matches the page background
        background_color: '#020617',
      },
      workbox: {
        // Precache everything so the installed app works fully offline.
        // (No `webmanifest` here: the plugin adds the manifest itself, and a duplicate
        // entry makes Workbox's precache fail silently.)
        globPatterns: ['**/*.{js,css,html,png,ico,svg}'],
        // Online play's connection (Trystero) isn't precached: solo players never download it, and
        // playing online needs the network anyway (docs/MULTIPLAYER.md).
        globIgnores: ['**/transport-*.js'],
        // PixiJS makes the vendor file larger than Workbox's 2 MiB default.
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        // The recorded narration (~5 MB) isn't precached: each paragraph is kept once it has played.
        // Its files are named by a fingerprint of their text and narrator, so a kept one never goes stale.
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/narration/'),
            handler: 'CacheFirst',
            options: { cacheName: 'narration', expiration: { maxEntries: 200 } },
          },
        ],
      },
    }),
  ],
  build: {
    // PixiJS alone is ~600 kB minified; the vendor file is expected to be large.
    chunkSizeWarningLimit: 1200,
    rolldownOptions: {
      output: {
        // Two files for the app itself: "vendor" (React, PixiJS, i18next, …) and "app"
        // (our code). Libraries change rarely, so after an update browsers and the
        // service worker usually only fetch the smaller app file again.
        entryFileNames: 'assets/app-[hash].js',
        codeSplitting: {
          groups: [
            {
              name: 'vendor',
              test: (id: string) => {
                const pkg = packageOf(id)
                return pkg !== null && !LAZY_ONLY.has(pkg)
              },
            },
          ],
        },
      },
    },
  },
  server: {
    port: 8345,
    host: true,
    // open: true,
  },
}))
