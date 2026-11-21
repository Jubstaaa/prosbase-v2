import { useCallback, useLayoutEffect, useMemo, useRef } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { createFailureStreak } from './failure-streak.ts'
import { errorMessage, isAuthError } from '../../tauri/commands.ts'

export type SyncOverlay = (data: Record<string, unknown>) => void

export function useOverlaySync(authenticated: boolean, addLog: (msg: string) => void, onAuthExpired: () => Promise<void>): SyncOverlay {
    // Every vote pushes a poll update, so an overlay that is down would otherwise log once per vote.
    const overlayFailures = useMemo(() => createFailureStreak(addLog, 'Overlay update failed'), [addLog])
    // Whether this login may still push. Several pushes can be in flight when the session is
    // rejected, and the logout itself pushes an idle overlay; the first rejection clears it so
    // none of the others logs out again. A new login sets it back.
    const sessionLiveRef = useRef(authenticated)

    useLayoutEffect(() => {
        sessionLiveRef.current = authenticated
    }, [authenticated])

    return useCallback(
        (data: Record<string, unknown>) => {
            if (!sessionLiveRef.current) return
            invoke('set_overlay_state', { state: data }).then(overlayFailures.succeeded, (err: unknown) => {
                if (!isAuthError(err)) {
                    overlayFailures.failed(err)
                    return
                }
                if (!sessionLiveRef.current) return
                sessionLiveRef.current = false
                onAuthExpired().catch((logoutErr: unknown) => addLog(`Logout failed: ${errorMessage(logoutErr)}`))
            })
        },
        [overlayFailures, onAuthExpired, addLog],
    )
}
