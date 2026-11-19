const LAST_RELOAD_KEY = 'prosbase:stale-chunk-reload'

// Long enough that a chunk still missing after the reload (a stale index.html at the edge)
// ends on the route error page instead of reloading forever.
export const STALE_CHUNK_RELOAD_COOLDOWN_MS = 10_000

type SessionStore = Pick<Storage, 'getItem' | 'setItem'>

interface ReloadTarget extends EventTarget {
    location: Pick<Location, 'reload'>
    sessionStorage: SessionStore
}

function claimReload(storage: SessionStore, now: number): boolean {
    try {
        const last = Number(storage.getItem(LAST_RELOAD_KEY))
        if (now - last < STALE_CHUNK_RELOAD_COOLDOWN_MS) return false
        storage.setItem(LAST_RELOAD_KEY, String(now))
        return true
    } catch {
        // Without storage a reload cannot be told apart from a loop, so the route error
        // page and its Try Again button handle it.
        return false
    }
}

// Every page is a lazy chunk, and a deploy replaces the hashed chunk files, so a tab
// opened before the deploy 404s on its next navigation. Loading the page again picks up
// the new entry and its chunks. This is the recovery Vite documents for vite:preloadError.
export function reloadOnStaleChunks(target: ReloadTarget = window, now: () => number = Date.now): void {
    target.addEventListener('vite:preloadError', () => {
        if (claimReload(target.sessionStorage, now())) target.location.reload()
    })
}
