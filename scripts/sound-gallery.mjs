// The sound gallery: a page that plays every sound effect and piece of music with the game's own
// audio code (src/audio/), for tuning by ear. `npm run dev:sounds` serves it live (see dev-page.mjs).
import { devPage } from './dev-page.mjs'

await devPage({
  entry: 'scripts/sound-gallery/main.ts',
  name: 'SoundGallery',
  out: 'sound-gallery.html',
  title: 'Sovereign Expanse – sounds',
  style: `  body { margin: 0; padding: 24px; background: #0f172a; color: #e2e8f0; font: 14px system-ui, sans-serif; }
  h1 { margin: 0 0 4px; font-size: 22px; }
  h2 { font-size: 16px; color: #94a3b8; margin: 24px 0 10px; }
  p { margin: 2px 0; color: #94a3b8; font-size: 12px; }
  #controls { display: flex; flex-wrap: wrap; gap: 16px; align-items: center; position: sticky; top: 0; padding: 10px 0; background: #0f172a; z-index: 1; }
  #controls label { display: flex; gap: 8px; align-items: center; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 10px; }
  button.sound { text-align: left; background: #1e293b; color: inherit; border: 1px solid #334155; border-radius: 8px; padding: 8px 10px; cursor: pointer; font: inherit; }
  button.sound:hover { border-color: #38bdf8; }
  button.sound.on { border-color: #fbbf24; background: #422006; }
  button.sound b { display: block; font-size: 14px; }
  button.sound span { display: block; color: #94a3b8; font-size: 11px; margin-top: 2px; }`,
  body: `<h1>Sounds and music</h1>
<p>Every sound is made in code (src/audio/sounds.ts, compose.ts, music.ts). Change a recipe and save: the page reloads by itself (click once more to hear it, as browsers ask).</p>
<div id="controls"></div>
<div id="gallery"></div>`,
})
