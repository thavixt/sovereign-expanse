// The Sounds tab of the dev gallery (scripts/dev-pages.mjs): a button per sound effect and per
// piece of music, played by the game's own engine, with the volumes and a few battle demos.
import { playSound, setVolumes, unlockAudio, type Volumes } from '../../src/audio/engine'
import { playMusic } from '../../src/audio/music'
import type { PieceId } from '../../src/audio/compose'
import { SOUNDS, type SoundId } from '../../src/audio/sounds'
import { DEFAULT_SETTINGS } from '../../src/settings'

/** The sounds by where the game uses them; any sound not listed here shows under "Other". */
const GROUPS: [string, SoundId[]][] = [
  ['Interface', ['click', 'toggleOn', 'toggleOff', 'open', 'close', 'place', 'refused', 'cancel']],
  ['Events', ['alert', 'danger', 'loss', 'success', 'research', 'news', 'spy', 'megaproject']],
  ['Orders', ['engage', 'arrive', 'build', 'rush', 'invade']],
  ['Superweapons', ['nuke', 'shatter', 'bomberBlast']],
  ['2D battles', ['laserLight', 'laserHeavy', 'hitLight', 'hitHeavy', 'groundLaser', 'groundBlaster', 'groundImpact', 'explosion', 'explosionBig', 'victory', 'defeat']],
]

const PIECES: [PieceId, string][] = [
  ['title', 'Title: the start screen'],
  ['expanse', 'Expanse: the galaxy map'],
  ['story', 'Story: under a narrated cinematic'],
  ['battle', 'Battle: 2D battles'],
  ['victory', 'Victory: the end screen'],
  ['defeat', 'Defeat: the end screen'],
]

const volumes: Volumes = {
  master: DEFAULT_SETTINGS.masterVolume / 100,
  music: DEFAULT_SETTINGS.musicVolume / 100,
  effects: DEFAULT_SETTINGS.effectsVolume / 100,
  muted: false,
}

/** An element with some properties set (className, onclick, value…) and children. */
function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag)
  Object.assign(node, props)
  node.append(...children)
  return node
}

/** What a sound is made of, in a line. */
function describe(id: SoundId): string {
  const sound = SOUNDS[id]
  const length = Math.max(...sound.voices.map((v) => ('delay' in v ? (v.delay ?? 0) : 0) + ('attack' in v ? (v.attack ?? 0) : 0) + v.decay))
  const limits = ['maxVoices' in sound ? `≤${sound.maxVoices} at once` : '', 'cooldown' in sound ? `every ${sound.cooldown}s` : ''].filter(Boolean)
  return [`${sound.voices.length} voice${sound.voices.length > 1 ? 's' : ''}`, `${length.toFixed(2)}s`, ...limits].join(' · ')
}

function soundButton(id: SoundId): HTMLElement {
  return el('button', { className: 'sound', onclick: () => playSound(id), title: JSON.stringify(SOUNDS[id], null, 1) }, el('b', {}, id), el('span', {}, describe(id)))
}

function slider(name: string, key: 'master' | 'music' | 'effects'): HTMLElement {
  const input = el('input', { type: 'range', min: '0', max: '100', step: '5', value: String(volumes[key] * 100) })
  const value = el('span', {}, `${input.value}%`)
  input.oninput = () => {
    volumes[key] = Number(input.value) / 100
    value.textContent = `${input.value}%`
    setVolumes(volumes)
  }
  return el('label', {}, name, input, value)
}

/** Many sounds at once, as a big battle makes them, to hear the limits at work. */
function barrage(name: string, sounds: SoundId[], perSecond: number, seconds: number): HTMLElement {
  return el(
    'button',
    {
      className: 'sound',
      onclick: () => {
        const count = perSecond * seconds
        for (let i = 0; i < count; i++) {
          setTimeout(() => playSound(sounds[Math.floor(Math.random() * sounds.length)], { pan: Math.random() * 1.6 - 0.8 }), (i / perSecond) * 1000 + Math.random() * 40)
        }
      },
    },
    el('b', {}, name),
    el('span', {}, `${perSecond} a second for ${seconds}s, panned at random`),
  )
}

/** Fills the tab: its controls bar (the volumes) and its gallery. */
export function mountSounds(controls: HTMLElement, gallery: HTMLElement) {
  setVolumes(volumes)
  // Browsers allow sound only after a click or key press.
  document.addEventListener('pointerdown', unlockAudio, true)
  document.addEventListener('keydown', unlockAudio, true)
  controls.append(slider('Volume', 'master'), slider('Music', 'music'), slider('Sound effects', 'effects'))

  const listed = new Set(GROUPS.flatMap(([, ids]) => ids))
  const other = (Object.keys(SOUNDS) as SoundId[]).filter((id) => !listed.has(id))
  for (const [title, ids] of [...GROUPS, ...(other.length > 0 ? ([['Other', other]] as [string, SoundId[]][]) : [])]) {
    gallery.append(el('h2', {}, title), el('div', { className: 'grid' }, ...ids.map(soundButton)))
  }

  gallery.append(
    el('h2', {}, 'Battle demos'),
    el(
      'div',
      { className: 'grid' },
      barrage('Ship battle', ['laserLight', 'laserLight', 'hitLight', 'laserHeavy', 'hitHeavy', 'explosion'], 25, 4),
      barrage('Big ship battle', ['laserLight', 'hitLight', 'laserHeavy', 'laserHeavy', 'hitHeavy', 'explosionBig', 'explosion'], 60, 4),
      barrage('Ground battle', ['groundBlaster', 'groundBlaster', 'groundBlaster', 'groundLaser', 'groundImpact', 'laserHeavy', 'explosion'], 40, 4),
    ),
  )

  // Music: one piece at a time, as in the game (changing crossfades).
  const pieceButtons = new Map<PieceId | null, HTMLElement>()
  const choose = (id: PieceId | null) => {
    playMusic(id)
    for (const [piece, button] of pieceButtons) button.classList.toggle('on', piece === id && id !== null)
  }
  for (const [id, name] of PIECES) {
    pieceButtons.set(id, el('button', { className: 'sound', onclick: () => choose(id) }, el('b', {}, name.split(':')[0]), el('span', {}, name.split(': ')[1])))
  }
  pieceButtons.set(null, el('button', { className: 'sound', onclick: () => choose(null) }, el('b', {}, 'Stop'), el('span', {}, 'Fades out')))
  gallery.append(el('h2', {}, 'Music'), el('div', { className: 'grid' }, ...pieceButtons.values()))
}
