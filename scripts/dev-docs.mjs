// The dev gallery: one page, with a tab for each look at the game's own code without the game.
// Docs: every Markdown document about the game (README.md, AGENTS.md, docs/), rendered. Ships: every ship type as the 2D battles draw it (src/tactical/shipShapes.ts). Fleets: fleets' icons on the galaxy map (src/render/fleetIcon.ts). Space battle: a pre-made 2D ship battle, fought live with Fight (src/tactical/engine.ts). Ground: the ground battle's battlefield on each planet type (src/tactical/groundDraw.ts, docs/GROUND.md). Species: every
// species' numbers, trait, techs, names, ships and ground units (src/game/data/species.ts). Research:
// the tech tree as the research panel lays it out, with every tech's icon, cost and effect. Effects:
// the superweapons going off, with their sounds (src/render/superweaponFx.ts), and the lasers of
// lance bombardments and simulated battles (src/render/combatFx.ts). Campaign: every mission with
// its plan (docs/CAMPAIGN.md), and what of it is built (src/game/campaign/). Sounds: every
// sound effect and piece of music, played by the game's audio code (src/audio/), for tuning by
// ear. `npm run dev:pages` serves it live (see dev-page.mjs), and `npm run dev` with the game.
import { devPage } from './dev-page.mjs'

await devPage({
  entry: 'scripts/dev-docs/main.ts',
  name: 'DevGallery',
  out: 'dev-docs.html',
  title: 'Sovereign Expanse – dev gallery',
  style: `  html {scrollbar-gutter: stable;} body { margin: 0; padding: 0 24px 24px; background: #0f172a; color: #e2e8f0; font: 14px system-ui, sans-serif; }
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
  #fleets .controls button { width: 26px; height: 26px; border-radius: 50%; border: 2px solid #1e293b; cursor: pointer; }
  #fleets .grid { grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 12px; }
  #fleets .card { background: #1e293b; border-radius: 8px; padding: 10px; }
  #fleets .card h3 { margin: 0 0 2px; color: #e2e8f0; font-size: 14px; }
  #fleets canvas { display: block; border-radius: 6px; max-width: 100%; margin-top: 6px; }
  #space .grid { grid-template-columns: repeat(auto-fill, minmax(660px, 1fr)); gap: 12px; }
  #space .card { background: #1e293b; border-radius: 8px; padding: 10px; }
  #space .card.wide { grid-column: 1 / -1; }
  #space .card h3 { margin: 0 0 6px; color: #e2e8f0; font-size: 14px; }
  #space canvas { display: block; border-radius: 6px; max-width: 100%; }
  #ground .controls button { width: 26px; height: 26px; border-radius: 50%; border: 2px solid #1e293b; cursor: pointer; }
  #ground .grid { grid-template-columns: repeat(auto-fill, minmax(540px, 1fr)); gap: 12px; }
  #ground .card { background: #1e293b; border-radius: 8px; padding: 10px; }
  #ground .card h3 { margin: 0 0 6px; color: #e2e8f0; font-size: 14px; }
  #ground .sheet { grid-column: 1 / -1; }
  #ground canvas { display: block; border-radius: 6px; max-width: 100%; }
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
  #research .scroller { overflow-x: auto; padding: 4px 0 12px; }
  #research .tree { position: relative; }
  #research .tree svg { position: absolute; inset: 0; pointer-events: none; }
  #research .tree path { fill: none; stroke: #64748b; stroke-width: 2; }
  #research .tree path.cross { stroke: #a78bfa; }
  #research .row-label { position: absolute; left: 0; margin: 0; display: flex; align-items: center; color: #c4b5fd; font-size: 14px; }
  #research .node { position: absolute; box-sizing: border-box; display: flex; gap: 8px; padding: 8px; background: #1e293b; border: 1px solid #475569; border-radius: 8px; overflow: hidden; }
  #research .node .icon { font-size: 26px; width: 40px; height: 40px; flex: none; display: flex; align-items: center; justify-content: center; background: #334155; border-radius: 6px; }
  #research .node b { display: block; font-size: 13px; color: #f1f5f9; }
  #research .node small { display: block; font-size: 11px; color: #94a3b8; margin: 1px 0 3px; }
  #research .node em { display: block; font-style: normal; font-size: 11px; line-height: 1.3; color: #cbd5e1; }
  #research .techs { border-collapse: collapse; font-size: 13px; }
  #research .techs th, #research .techs td { padding: 4px 10px; border-bottom: 1px solid #334155; text-align: left; vertical-align: top; }
  #research .techs code { font-size: 11px; color: #64748b; }
  #effects .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(480px, 1fr)); gap: 12px; }
  #effects .card { background: #1e293b; border-radius: 8px; padding: 10px; display: flex; flex-direction: column; gap: 8px; }
  #effects canvas { display: block; border-radius: 6px; max-width: 100%; }
  #effects .scrub { display: flex; gap: 8px; align-items: center; font-size: 12px; color: #94a3b8; }
  #effects .scrub input { flex: 1; }
  #cinematics .grid { display: grid; gap: 16px; }
  #cinematics .card { background: #1e293b; border-radius: 8px; padding: 12px; }
  #cinematics .card h3 { margin: 0 0 8px; }
  #cinematics .card h3 small { color: #64748b; font-weight: normal; font-size: 12px; }
  #cinematics .view { display: flex; gap: 16px; align-items: flex-start; flex-wrap: wrap; }
  #cinematics canvas { display: block; border-radius: 8px; max-width: 100%; }
  #cinematics .scrub { display: flex; gap: 6px; align-items: center; margin: 8px 0 4px; }
  #cinematics .scrub input { flex: 1; }
  #cinematics small { color: #94a3b8; font-size: 12px; }
  #cinematics .sheet { display: grid; grid-template-columns: repeat(5, 192px); gap: 8px; margin-top: 12px; }
  #cinematics .sheet[hidden] { display: none; }
  #cinematics .sheet figure { margin: 0; }
  #cinematics .sheet canvas { border-radius: 4px; }
  #cinematics .sheet figcaption { color: #64748b; font-size: 11px; margin-top: 2px; }
  #cinematics .story { flex: 1; min-width: 280px; max-width: 520px; }
  #cinematics .story p { color: #64748b; font-size: 14px; line-height: 1.55; margin: 0 0 10px; cursor: pointer; transition: color 0.4s; }
  #cinematics .story p:hover { color: #cbd5e1; }
  #cinematics .story p.on { color: #f1f5f9; }
  #campaign section { margin-bottom: 28px; }
  #campaign h2 { color: #e2e8f0; font-size: 18px; margin: 20px 0 2px; }
  #campaign h2 small, #campaign h3 small { color: #64748b; font-weight: normal; font-size: 12px; }
  #campaign .blurb { margin-bottom: 10px; }
  #campaign .mission { background: #1e293b; border-radius: 8px; padding: 10px 14px; margin: 8px 0; border-left: 4px solid #475569; }
  #campaign .mission.ready { border-left-color: #34d399; }
  #campaign .mission.wip { border-left-color: #fbbf24; }
  #campaign .mission.missing { border-left-color: #64748b; opacity: 0.85; }
  #campaign h3 { margin: 0; font-size: 15px; }
  /* Our own marker, centred on the title (the browser's sits on its own baseline). */
  #campaign summary { cursor: pointer; padding: 2px 0; list-style: none; display: flex; align-items: center; gap: 8px; }
  #campaign summary::-webkit-details-marker { display: none; }
  #campaign summary::before { content: '▸'; color: #64748b; font-size: 32px; line-height: 1; transition: transform 0.15s; }
  #campaign details[open] > summary::before { transform: rotate(90deg); }
  #campaign details[open] > summary { margin-bottom: 4px; }
  #campaign h4 { font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: #94a3b8; margin: 10px 0 4px; }
  #campaign .plan p, #campaign .plan li, #campaign .story p, #campaign .cols p { color: #cbd5e1; font-size: 13px; margin: 4px 0; }
  #campaign .plan ul, #campaign .goals { margin: 4px 0; padding-left: 18px; font-size: 13px; color: #cbd5e1; }
  #campaign .goals li { margin: 4px 0; }
  #campaign .hint { color: #94a3b8; font-size: 12px; }
  #campaign .story { font-style: italic; border-left: 2px solid #fbbf24; padding-left: 8px; }
  #campaign .cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 16px; border-top: 1px solid #334155; margin-top: 8px; }
  #campaign .bad { color: #fca5a5; }
  #campaign .mission.prologue { border-left-color: #fbbf24; }
  #campaign .story.narrator { font-style: normal; }
  #campaign code { font-size: 12px; color: #fcd34d; }
  .badge { display: inline-block; font-size: 11px; font-weight: 600; border-radius: 999px; padding: 1px 8px; vertical-align: 1px; }
  .badge.ready { background: #064e3b; color: #6ee7b7; }
  .badge.wip { background: #78350f; color: #fcd34d; }
  .badge.missing { background: #334155; color: #cbd5e1; }
  #sounds .grid { grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); }
  button.sound { text-align: left; background: #1e293b; color: inherit; border: 1px solid #334155; border-radius: 8px; padding: 8px 10px; cursor: pointer; font: inherit; }
  button.sound:hover { border-color: #38bdf8; }
  button.sound.on { border-color: #fbbf24; background: #422006; }
  button.sound b { display: block; font-size: 14px; }
  button.sound span { display: block; color: #94a3b8; font-size: 11px; margin-top: 2px; }
  #docs .controls { padding: 8px 0; }
  #docs .doc-tabs { display: flex; flex-wrap: wrap; gap: 4px; }
  #docs .doc-tabs a { padding: 4px 10px; border-radius: 999px; border: 1px solid #334155; color: #94a3b8; text-decoration: none; font-size: 13px; }
  #docs .doc-tabs a:hover { color: #e2e8f0; border-color: #64748b; }
  #docs .doc-tabs a.on { background: #1e293b; border-color: #38bdf8; color: #e2e8f0; font-weight: 600; }
  #docs .doc { max-width: 920px; padding: 8px 0 48px; color: #cbd5e1; font-size: 15px; line-height: 1.6; }
  #docs .doc h1, #docs .doc h2, #docs .doc h3, #docs .doc h4 { color: #f1f5f9; scroll-margin-top: 110px; position: relative; }
  #docs .doc h1 { font-size: 28px; margin: 24px 0 8px; }
  #docs .doc h2 { font-size: 22px; margin: 32px 0 8px; padding-bottom: 4px; border-bottom: 1px solid #334155; }
  #docs .doc h3 { font-size: 18px; margin: 24px 0 6px; }
  #docs .doc h4 { font-size: 15px; margin: 18px 0 4px; }
  #docs .doc .anchor { position: absolute; left: -20px; color: #475569; text-decoration: none; opacity: 0; }
  #docs .doc :is(h1, h2, h3, h4):hover .anchor { opacity: 1; }
  #docs .doc p { color: #cbd5e1; font-size: 15px; margin: 8px 0; }
  #docs .doc a { color: #7dd3fc; }
  #docs .doc ul, #docs .doc ol { padding-left: 24px; margin: 6px 0; }
  #docs .doc li { margin: 3px 0; }
  #docs .doc code { font: 13px ui-monospace, monospace; background: #1e293b; color: #fcd34d; padding: 1px 5px; border-radius: 4px; }
  #docs .doc pre { background: #020617; border: 1px solid #1e293b; border-radius: 8px; padding: 12px 14px; overflow-x: auto; }
  #docs .doc pre code { background: none; padding: 0; color: #e2e8f0; }
  #docs .doc table { border-collapse: collapse; margin: 10px 0; font-size: 13px; display: block; overflow-x: auto; }
  #docs .doc th, #docs .doc td { border: 1px solid #334155; padding: 5px 10px; text-align: left; }
  #docs .doc th { background: #1e293b; color: #e2e8f0; }
  #docs .doc blockquote { margin: 10px 0; padding: 4px 14px; border-left: 3px solid #fbbf24; background: #1e293b80; }
  #docs .doc img { max-width: 100%; height: auto; border-radius: 8px; }
  #docs .doc hr { border: none; border-top: 1px solid #334155; margin: 24px 0; }`,
  body: `<nav id="tabs"></nav>
<section id="docs">
<div class="controls"></div>
<div class="gallery"></div>
</section>
<section id="ships" hidden>
<h1>Ships in 2D battles</h1>
<p>Drawn by the battles' own code (src/tactical/shipShapes.ts). Change a shape and save: the page reloads by itself.</p>
<div class="controls"></div>
<div class="gallery"></div>
</section>
<section id="fleets" hidden>
<h1>Fleets on the map</h1>
<p>Each fleet's icon is a formation of its ships, drawn by the map's own code (src/render/fleetIcon.ts): every kind of ship it holds drawn once, in a triangle of rows of 1, 2, 3 and 4 filled from the tip, lightest first. Change it and save: the page reloads by itself.</p>
<div class="controls"></div>
<div class="gallery"></div>
</section>
<section id="space" hidden>
<h1>Space battles</h1>
<p>A pre-made 2D ship battle, drawn and fought by the battle's own code (src/tactical/engine.ts, draw.ts): two mixed fleets in open space, a nebula and an asteroid field. Fight fights them out live; Sound plays the first one's sounds (src/audio/battleSounds.ts, sounds.ts) for tuning by ear. Change the code and save: the page reloads by itself.</p>
<div class="controls"></div>
<div class="gallery"></div>
</section>
<section id="ground" hidden>
<h1>Ground battles: the battlefield</h1>
<p>A sample colony on each planet type, as the 2D ground battle draws it (src/tactical/groundDraw.ts): the invaders' tanks landed, the garrison at its posts. The plan for its art is docs/GROUND.md. Change the drawing and save: the page reloads by itself.</p>
<div class="controls"></div>
<div class="gallery"></div>
</section>
<section id="species" hidden>
<h1>Species</h1>
<p>Every species as the game's data and drawing code have it (src/game/data/species.ts, data/techs.ts, tactical/shapes/). Change one and save: the page reloads by itself.</p>
<div class="controls"></div>
<div class="gallery"></div>
</section>
<section id="research" hidden>
<h1>Research</h1>
<p>The tech tree as the research panel lays it out (src/components/research/techTreeLayout.ts), every species' own pair included, with the icons (src/components/icons.ts: TECH_ICON), costs (src/game/data/techs.ts) and effect texts (en-us.json). Change one and save: the page reloads by itself.</p>
<div class="controls"></div>
<div class="gallery"></div>
</section>
<section id="effects" hidden>
<h1>Effects on the map</h1>
<p>Drawn by the map's own code (src/render/superweaponFx.ts), with their sounds (src/audio/sounds.ts: nuke, shatter, bomberBlast). Change one and save: the page reloads by itself. Speed slows the picture, not the sound; drag Time to look at one moment. Below them, the lasers of fights, which run as long as the fight does (src/render/combatFx.ts).</p>
<div class="controls"></div>
<div class="gallery"></div>
</section>
<section id="campaign" hidden>
<h1>Campaign</h1>
<p>Every mission in playing order: the plan for it (read from docs/CAMPAIGN.md), and for those built, their objectives, hints, story and setup (src/game/campaign/missions.ts, the campaign texts in en-us.json). Ready: built, every text there. WIP: built, some text missing. Missing: not built yet.</p>
<div class="controls"></div>
<div class="gallery"></div>
</section>
<section id="cinematics" hidden>
<h1>Cinematics</h1>
<p>The animations beside the narrated story beats, drawn by the game's own code (src/render/cinematics/), next to the narration they go with (en-us.json). One shot per paragraph, each as long as it takes to read it; the last one holds. Click a paragraph to play its shot, drag the slider to look at one moment. Change a scene and save: the page reloads by itself.</p>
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
