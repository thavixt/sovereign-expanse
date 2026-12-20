// The dev gallery (npm run dev:pages, scripts/dev-pages.mjs): a page that uses the game's own code
// without the game. By default a page is served live by a small Vite dev server, whose address is
// printed; it reloads by itself whenever a file it uses changes (Ctrl+C stops it). With `--file`
// (e.g. `npm run dev:pages -- --file`) it is bundled into a standalone HTML file, opened in the browser.
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build, createServer } from 'vite'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

/**
 * @param {{ entry: string, name: string, out: string, title: string, style: string, body: string }} page
 *   `entry` and `out` relative to the repo root; `body` is the HTML before the script; `name` is
 *   the global of the standalone bundle.
 */
export async function devPage(page) {
  if (process.argv.includes('--file')) await writeFile(page)
  else await serveLive(page)
}

/** The page's HTML around a script tag. */
const html = ({ title, style, body }, script) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<link rel="icon" href="/icon.svg" sizes="any" type="image/svg+xml">
<title>${title}</title>
<style>
${style}
</style>
</head>
<body>
${body}
${script}
</body>
</html>
`

/** Serves the page with Vite's dev server: a change to any file it imports reloads it (or hot-swaps the module). */
async function serveLive(page) {
  const server = await createServer({
    root,
    configFile: false,
    // Its own cache, so it never trips over the game's dev server.
    cacheDir: resolve(root, 'node_modules/.vite-dev-pages'),
    appType: 'custom',
    server: { port: 5180, strictPort: false },
    plugins: [
      {
        name: 'dev-page',
        configureServer(vite) {
          vite.middlewares.use(async (req, res, next) => {
            if (req.url !== '/' && req.url !== '/index.html') return next()
            const text = await vite.transformIndexHtml(req.url, html(page, `<script type="module" src="/${page.entry}"></script>`))
            res.setHeader('Content-Type', 'text/html')
            res.end(text)
          })
        },
      },
    ],
  })
  await server.listen()
  const url = server.resolvedUrls?.local[0]
  const underscore = "\x1b[4m";
  const blue = "\x1b[34m"
  const reset = "\x1b[0m"
  console.log(`${page.title}: ${underscore}${blue}${url}${reset}`)
}

/** Bundles the page into one HTML file that works without a server. */
async function writeFile(page) {
  const result = await build({
    root,
    configFile: false,
    logLevel: 'warn',
    build: { write: false, minify: false, lib: { entry: resolve(root, page.entry), formats: ['iife'], name: page.name } },
  })
  const outputs = (Array.isArray(result) ? result : [result]).flatMap((r) => r.output)
  const chunk = outputs.find((o) => o.type === 'chunk')
  if (!chunk) throw new Error(`${page.entry} produced no code.`)
  const file = resolve(root, page.out)
  writeFileSync(file, html(page, `<script>\n${chunk.code}\n</script>`))
  console.log(`Wrote ${file}`)
  if (!process.env.CI) openInBrowser(file)
}

/** Opens a file or address in the default browser, without waiting for it. */
function openInBrowser(target) {
  const [command, args] =
    process.platform === 'win32' ? ['cmd', ['/c', 'start', '""', `"${target}"`]] : process.platform === 'darwin' ? ['open', [target]] : ['xdg-open', [target]]
  // On Windows the arguments go to cmd as written (start's first quoted argument is a window title).
  const child = spawn(command, args, { detached: true, stdio: 'ignore', windowsHide: true, windowsVerbatimArguments: true })
  child.on('error', () => console.log('Open it in a browser.'))
  child.unref()
}
