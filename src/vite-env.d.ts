/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

/** "build <commit count> · <short hash>" (see vite.config.ts), set at build time. */
declare const __APP_VERSION__: string
/** When the app was built (ISO 8601). */
declare const __BUILD_TIME__: string

interface ImportMetaEnv {
  /** Set (to anything but "0" or "false") to show the "Reveal map" dev toggle in the top bar. */
  readonly VITE_REVEAL_MAP?: string
  /** Set (to anything but "0" or "false") to show the FPS counter in a game. */
  readonly VITE_SHOW_FPS?: string
  /** Set (to anything but "0" or "false") for online play's dev tools: the message inspector, and window.__online in any build. */
  readonly VITE_MULTIPLAYER_DEBUG?: string
}
