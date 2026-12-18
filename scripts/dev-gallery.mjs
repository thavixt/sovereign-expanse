// The dev gallery: one page, with a tab for each look at the game's own code without the game.
// Ships: every ship type as the 2D battles draw it (src/tactical/shipShapes.ts). Species: every
// species' numbers, trait, techs, names, ships and ground units (src/game/data/species.ts). Effects:
// the superweapons going off, with their sounds (src/render/superweaponFx.ts), and the lasers of
// lance bombardments and simulated battles (src/render/combatFx.ts). Sounds: every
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
  #species .summary { border-collapse: collapse; font-size: 13px; margin-bottom: 8px; }
  #species .summary th, #species .summary td { padding: 4px 10px; border-bottom: 1px solid #334155; text-align: right; white-space: nowrap; }
  #species .summary th:first-child, #species .summary td:first-child { text-align: left; }
  #species .species-card { background: #1e293b; border-radius: 10px; padding: 12px 16px; margin: 16px 0; }
  #species .species-card h2 { color: #e2e8f0; margin: 0 0 4px; }
  #species .species-card small { color: #94a3b8; font-weight: normal; font-size: 13px; }
  #species .trait { font-size: 13px; color: #cbd5e1; margin: 4px 0 10px; }
  #species .good { color: #6ee7b7; }
  #species .bad { color: #fca5a5; }
  #species .cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; margin-bottom: 10px; }
  #species .cols h3 { font-size: 12px; text-transform: uppercase; letter-spacing: 0.05em; color: #94a3b8; margin: 0 0 6px; }
  #species pre { margin: 0 0 8px; font-size: 12px; color: #cbd5e1; white-space: pre-wrap; }
  #species ul { margin: 0; padding-left: 18px; font-size: 13px; color: #cbd5e1; }
  #species .bar { display: grid; grid-template-columns: 70px 1fr 40px; align-items: center; gap: 6px; font-size: 12px; margin: 2px 0; }
  #species .bar i { display: block; height: 8px; border-radius: 4px; background: #38bdf8; }
  #species .bar b { text-align: right; font-weight: normal; color: #cbd5e1; }
  #species canvas { display: block; border-radius: 6px; max-width: 100%; }
  #effects .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(480px, 1fr)); gap: 12px; }
  #effects .card { background: #1e293b; border-radius: 8px; padding: 10px; display: flex; flex-direction: column; gap: 8px; }
  #effects canvas { display: block; border-radius: 6px; max-width: 100%; }
  #effects .scrub { display: flex; gap: 8px; align-items: center; font-size: 12px; color: #94a3b8; }
  #effects .scrub input { flex: 1; }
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
<section id="species" hidden>
<h1>Species</h1>
<p>Every species as the game's data and drawing code have it (src/game/data/species.ts, data/techs.ts, tactical/shapes/). Change one and save: the page reloads by itself.</p>
<div class="controls"></div>
<div class="gallery"></div>
</section>
<section id="effects" hidden>
<h1>Effects on the map</h1>
<p>Drawn by the map's own code (src/render/superweaponFx.ts), with their sounds (src/audio/sounds.ts: nuke, shatter, bomberBlast). Change one and save: the page reloads by itself. Speed slows the picture, not the sound; drag Time to look at one moment. Below them, the lasers of fights, which run as long as the fight does (src/render/combatFx.ts).</p>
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
