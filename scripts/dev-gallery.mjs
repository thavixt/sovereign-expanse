// The dev gallery: one page, with a tab for each look at the game's own code without the game.
// Ships: every ship type as the 2D battles draw it (src/tactical/shipShapes.ts). Sounds: every
// sound effect and piece of music, played by the game's audio code (src/audio/), for tuning by
// ear. `npm run dev:utils` serves it live (see dev-page.mjs).
import { devPage } from './dev-page.mjs'

await devPage({
  entry: 'scripts/dev-gallery/main.ts',
  name: 'DevGallery',
  out: 'dev-gallery.html',
  title: 'Sovereign Expanse – dev gallery',
  style: `  body { margin: 0; padding: 0 24px 24px; background: #0f172a; color: #e2e8f0; font: 14px system-ui, sans-serif; }
  #tabs { display: flex; gap: 4px; position: sticky; top: 0; z-index: 2; padding: 12px 0 0; background: #0f172a; border-bottom: 1px solid #334155; }
  #tabs a { padding: 8px 14px; border-radius: 8px 8px 0 0; color: #94a3b8; text-decoration: none; font-size: 15px; }
  #tabs a:hover { color: #e2e8f0; }
  #tabs a.on { background: #1e293b; color: #e2e8f0; font-weight: 600; }
  h1 { margin: 16px 0 4px; font-size: 22px; }
  h2 { font-size: 16px; color: #94a3b8; margin: 24px 0 10px; }
  h3 { margin: 8px 0 4px; font-size: 15px; }
  p { margin: 2px 0; color: #94a3b8; font-size: 12px; }
  .controls { display: flex; flex-wrap: wrap; gap: 8px 16px; align-items: center; position: sticky; top: 46px; padding: 10px 0; background: #0f172a; z-index: 1; }
  .controls label { display: flex; gap: 8px; align-items: center; }
  .grid { display: grid; gap: 10px; }
  #ships .controls button { width: 26px; height: 26px; border-radius: 50%; border: 2px solid #1e293b; cursor: pointer; }
  #ships .grid { grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 12px; }
  #ships .card { background: #1e293b; border-radius: 8px; padding: 10px; }
  #ships canvas { display: block; border-radius: 6px; max-width: 100%; }
  #sounds .grid { grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); }
  button.sound { text-align: left; background: #1e293b; color: inherit; border: 1px solid #334155; border-radius: 8px; padding: 8px 10px; cursor: pointer; font: inherit; }
  button.sound:hover { border-color: #38bdf8; }
  button.sound.on { border-color: #fbbf24; background: #422006; }
  button.sound b { display: block; font-size: 14px; }
  button.sound span { display: block; color: #94a3b8; font-size: 11px; margin-top: 2px; }`,
  body: `<nav id="tabs"></nav>
<section id="ships">
<h1>Ships in 2D battles</h1>
<p>Drawn by the battles' own code (src/tactical/shipShapes.ts). Change a shape and save: the page reloads by itself.</p>
<div class="controls"></div>
<div class="gallery"></div>
</section>
<section id="sounds" hidden>
<h1>Sounds and music</h1>
<p>Every sound is made in code (src/audio/sounds.ts, compose.ts, music.ts). Change a recipe and save: the page reloads by itself (click once more to hear it, as browsers ask).</p>
<div class="controls"></div>
<div class="gallery"></div>
</section>`,
})
