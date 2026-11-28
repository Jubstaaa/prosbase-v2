const LAST_RELOAD_KEY = 'prosbase:stale-chunk-reload'

export const STALE_CHUNK_RELOAD_COOLDOWN_MS = 10_000

interface ReloadTarget extends EventTarget {
    location: Pick<Location, 'reload'>
    sessionStorage: SessionStore
}

type SessionStore = Pick<Storage, 'getItem' | 'setItem'>

export function reloadOnStaleChunks(
    target: ReloadTarget = window,
    now: () => number = Date.now
): void {
    target.addEventListener('vite:preloadError', () => {
        if (claimReload(target.sessionStorage, now())) target.location.reload()
    })
}

function claimReload(storage: SessionStore, now: number): boolean {
    try {
        const last = Number(storage.getItem(LAST_RELOAD_KEY))
        if (now - last < STALE_CHUNK_RELOAD_COOLDOWN_MS) return false
        storage.setItem(LAST_RELOAD_KEY, String(now))
        return true
    } catch {
        return false
    }
}
