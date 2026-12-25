// The Docs tab of the dev gallery (scripts/dev-pages.mjs): every Markdown document about the game,
// a tab each: the README first, then AGENTS.md, then everything in docs/ (a new file there gets its
// tab by itself). Rendered with `marked`; headings get GitHub's ids, so links to a section work, and a
// link to another of these documents opens its tab (so does its name in code, as `docs/SOUND.md`). The document shown is kept in the address
// (#docs/readme, #docs/agents, #docs/campaign, …), so a reload after an edit stays on it.
// oxlint-disable-next-line typescript/triple-slash-reference -- an ambient declaration (raw.d.ts) can't be imported
/// <reference path="./raw.d.ts" />
import { Marked, type Tokens } from 'marked'
import readme from '../../README.md?raw'
import agents from '../../AGENTS.md?raw'

interface Doc {
  /** In the address: #docs/<id>. */
  id: string
  /** The file, from the repo root, for the tab's tooltip and links between documents. */
  file: string
  text: string
}

// Every Markdown file in docs/, read when the page is built (and again whenever one changes).
const folder = import.meta.glob('../../docs/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>

const DOCS: Doc[] = [
  { id: 'readme', file: 'README.md', text: readme },
  { id: 'agents', file: 'AGENTS.md', text: agents },
  ...Object.entries(folder)
    .map(([path, text]) => {
      const name = path.split('/').pop()!
      return { id: name.replace(/\.md$/, '').toLowerCase(), file: `docs/${name}`, text }
    })
    .sort((a, b) => a.file.localeCompare(b.file)),
]

/** GitHub's id for a heading: lower case, punctuation dropped, spaces as hyphens. */
const slug = (text: string) =>
  text
    .toLowerCase()
    .trim()
    .replace(/<[^>]+>/g, '')
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-')

/** Renders one document, its headings with ids (repeats numbered as GitHub does). */
function render(text: string): string {
  const seen = new Map<string, number>()
  const marked = new Marked({
    gfm: true,
    renderer: {
      heading(this: { parser: { parseInline: (tokens: Tokens.Heading['tokens']) => string } }, { tokens, depth, text: raw }: Tokens.Heading) {
        const base = slug(raw)
        const count = seen.get(base) ?? 0
        seen.set(base, count + 1)
        const id = count === 0 ? base : `${base}-${count}`
        return `<h${depth} id="${id}"><a class="anchor" href="#${id}">#</a>${this.parser.parseInline(tokens)}</h${depth}>\n`
      },
    },
  })
  return marked.parse(text, { async: false })
}

/** The document a link points to, if it is one of these (`CAMPAIGN.md`, `docs/SOUND.md#x`, `../AGENTS.md`). */
function linkedDoc(href: string): { doc: Doc; anchor: string } | null {
  const [path, anchor = ''] = href.split('#')
  if (!path.toLowerCase().endsWith('.md') || /^[a-z]+:/i.test(path)) return null
  const name = path.split('/').pop()!.toLowerCase()
  const doc = DOCS.find((d) => d.file.split('/').pop()!.toLowerCase() === name)
  return doc ? { doc, anchor } : null
}

export function mountDocs(bar: HTMLElement, root: HTMLElement) {
  const nav = document.createElement('nav')
  nav.className = 'doc-tabs'
  for (const doc of DOCS) {
    const link = document.createElement('a')
    link.href = `#docs/${doc.id}`
    link.textContent = doc.file.replace(/^docs\//, '').replace(/\.md$/, '')
    link.title = doc.file
    nav.append(link)
  }
  bar.append(nav)
  const article = document.createElement('article')
  article.className = 'doc'
  root.append(article)

  let shown: string | null = null
  const show = (anchor = '') => {
    // The first tab: shown with no address too.
    if (location.hash && !location.hash.startsWith('#docs')) return
    const id = location.hash.split('/')[1]
    const doc = DOCS.find((d) => d.id === id) ?? DOCS[0]
    if (doc.id !== shown) {
      shown = doc.id
      article.innerHTML = render(doc.text)
      for (const a of article.querySelectorAll<HTMLAnchorElement>('a[href^="http"]')) a.target = '_blank'
      // A document named in code (`docs/CAMPAIGN.md`, `AGENTS.md`) links to its tab.
      for (const code of article.querySelectorAll('code')) {
        if (code.closest('a, pre') || !linkedDoc(code.textContent ?? '')) continue
        const a = document.createElement('a')
        a.href = code.textContent!
        code.replaceWith(a)
        a.append(code)
      }
      window.scrollTo(0, 0)
    }
    for (const link of nav.querySelectorAll('a')) link.classList.toggle('on', link.hash === `#docs/${doc.id}`)
    if (anchor) document.getElementById(anchor)?.scrollIntoView()
  }

  // Links inside a document: a section scrolls to it (the address keeps naming the tab), another
  // document opens its tab.
  article.addEventListener('click', (e) => {
    const a = (e.target as Element).closest('a')
    const href = a?.getAttribute('href')
    if (!href) return
    if (href.startsWith('#')) {
      e.preventDefault()
      document.getElementById(decodeURIComponent(href.slice(1)))?.scrollIntoView()
      return
    }
    const target = linkedDoc(href)
    if (!target) return
    e.preventDefault()
    location.hash = `docs/${target.doc.id}`
    show(target.anchor)
  })
  window.addEventListener('hashchange', () => show())
  show()
}
