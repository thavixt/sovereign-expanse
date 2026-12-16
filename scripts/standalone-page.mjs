// Bundles a script with Vite and writes it into a standalone HTML page, for the dev galleries
// (npm run dev:ships, npm run dev:sounds): pages that use the game's own code without the game.
// The page then opens in the default browser (not in CI).
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

/**
 * @param {{ entry: string, name: string, out: string, title: string, style: string, body: string }} page
 *   `entry` and `out` relative to the repo root; `body` is the HTML before the script.
 */
export async function devPage({ entry, name, out, title, style, body }) {
  const result = await build({
    root,
    configFile: false,
    logLevel: 'warn',
    build: { write: false, minify: false, lib: { entry: resolve(root, entry), formats: ['iife'], name } },
  })
  const outputs = (Array.isArray(result) ? result : [result]).flatMap((r) => r.output)
  const chunk = outputs.find((o) => o.type === 'chunk')
  if (!chunk) throw new Error(`${entry} produced no code.`)
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${title}</title>
<style>
${style}
</style>
</head>
<body>
${body}
<script>
${chunk.code}
</script>
</body>
</html>
`
  const file = resolve(root, out)
  writeFileSync(file, html)
  console.log(`Wrote ${file}`)
  if (!process.env.CI) openInBrowser(file)
}

/** Opens a file in the default browser, without waiting for it. */
function openInBrowser(file) {
  const [command, args] =
    process.platform === 'win32' ? ['cmd', ['/c', 'start', '""', `"${file}"`]] : process.platform === 'darwin' ? ['open', [file]] : ['xdg-open', [file]]
  // On Windows the arguments go to cmd as written (start's first quoted argument is a window title).
  const child = spawn(command, args, { detached: true, stdio: 'ignore', windowsHide: true, windowsVerbatimArguments: true })
  child.on('error', () => console.log('Open it in a browser.'))
  child.unref()
}
