// Browser console output for the game's debug log (src/game/logger.ts).
// On automatically in `npm run dev`. In a production build (e.g. the installed app),
// enable it from the browser console and reload:
//   localStorage.setItem('sovereign-expanse.debug', '1')   // off: localStorage.removeItem('sovereign-expanse.debug')
// or open the page once with ?debug=1 in the address (?debug=0 turns it off): handy on a
// tablet. The FPS counter is apart from it: see SHOW_FPS.
import { setGameLogger, type GameLogger } from './game/logger'

const FLAG = 'sovereign-expanse.debug'
const TAG_STYLE = 'color:#fff;background:#0369a1;border-radius:3px;padding:0 4px;font-weight:bold'

const consoleLogger: GameLogger = (level, message, data) => {
  const args: unknown[] = [`%csovereign-expanse%c ${message}`, TAG_STYLE, '']
  if (data !== undefined) args.push(data)
  console[level](...args)
}

/** A build-time switch from an env variable (e.g. in .env.local): on when set, unless to "0" or "false". */
export const envFlag = (value: string | undefined): boolean => !!value && value !== '0' && value.toLowerCase() !== 'false'

/** The FPS counter in a game: only with VITE_SHOW_FPS set. */
export const SHOW_FPS = envFlag(import.meta.env.VITE_SHOW_FPS)

/** Online play's dev tools (the message inspector, and window.__online in any build): only with VITE_MULTIPLAYER_DEBUG set. */
export const MULTIPLAYER_DEBUG = envFlag(import.meta.env.VITE_MULTIPLAYER_DEBUG)

/** Dev builds, or the debug flag (set from the console or with ?debug=1 in the address). */
export function debugEnabled(): boolean {
  if (import.meta.env.DEV) return true
  try {
    const param = new URLSearchParams(window.location.search).get('debug')
    if (param === '1') localStorage.setItem(FLAG, '1')
    if (param === '0') localStorage.removeItem(FLAG)
    return localStorage.getItem(FLAG) === '1'
  } catch {
    return false
  }
}

/** Call once at startup, before the app renders. */
export function initDebugLogging(): void {
  if (!debugEnabled()) return
  setGameLogger(consoleLogger)
  consoleLogger('info', `debug logging on (${import.meta.env.DEV ? 'dev build' : `"${FLAG}" flag`})`)
}
