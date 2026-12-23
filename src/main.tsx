import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './i18n'
import App from './App.tsx'
import { initDebugLogging, MULTIPLAYER_DEBUG } from './debug'
import { useGameStore } from './store/gameStore'
import { reconnectOnWake, useNetStore } from './multiplayer/netStore'

initDebugLogging()
// Online: coming back to the page after a long while connects again (docs/MULTIPLAYER.md).
reconnectOnWake()

// Dev builds: the store on `window.__sovereignStore`, for poking at the game from the console
// (e.g. `__sovereignStore.getState().game`) and for scripted UI checks.
// (And the online session's store on `window.__netStore`.)
if (import.meta.env.DEV) Object.assign(window, { __sovereignStore: useGameStore, __netStore: useNetStore })

// Online play's dev tools (docs/MULTIPLAYER.md). `import.meta.env.VITE_MULTIPLAYER_DEBUG` is checked as
// it is, so builds without it drop both imports (and their files) entirely.
const multiplayerDebug = !!import.meta.env.VITE_MULTIPLAYER_DEBUG && MULTIPLAYER_DEBUG

// The console harness (`window.__online`): dev builds, or with VITE_MULTIPLAYER_DEBUG. Loaded lazily.
if (import.meta.env.DEV || multiplayerDebug) void import('./multiplayer/devOnline').then((m) => m.installDevOnline())

// The online message inspector, with VITE_MULTIPLAYER_DEBUG only.
const DevMultiplayerDebug = multiplayerDebug ? lazy(() => import('./components/online/DevMultiplayerDebug')) : null

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    {DevMultiplayerDebug && (
      <Suspense fallback={null}>
        <DevMultiplayerDebug />
      </Suspense>
    )}
  </StrictMode>,
)
