import { useCallback, useLayoutEffect, useMemo, useRef } from 'react'

import type { DesktopOverlayState } from '../../tauri/commands.ts'

import { commands, errorMessage, isAuthError } from '../../tauri/commands.ts'
import { createFailureStreak } from './failure-streak.ts'

export type SyncOverlay = (state: DesktopOverlayState) => void

export function useOverlaySync(
    authenticated: boolean,
    addLog: (msg: string) => void,
    onAuthExpired: () => Promise<void>
): SyncOverlay {
    const overlayFailures = useMemo(
        () => createFailureStreak(addLog, 'Overlay update failed'),
        [addLog]
    )

    const sessionLiveRef = useRef(authenticated)

    useLayoutEffect(() => {
        sessionLiveRef.current = authenticated
    }, [authenticated])

    return useCallback(
        (state: DesktopOverlayState) => {
            if (!sessionLiveRef.current) return
            commands
                .setOverlayState(state)
                .then(overlayFailures.succeeded, (err: unknown) => {
                    if (!isAuthError(err)) {
                        overlayFailures.failed(err)
                        return
                    }
                    if (!sessionLiveRef.current) return
                    sessionLiveRef.current = false
                    onAuthExpired().catch((logoutErr: unknown) => {
                        addLog(`Logout failed: ${errorMessage(logoutErr)}`)
                    })
                })
        },
        [overlayFailures, onAuthExpired, addLog]
    )
}
