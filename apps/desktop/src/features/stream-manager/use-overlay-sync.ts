import { useCallback, useMemo, useRef } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { createFailureStreak } from './failure-streak.ts'
import { errorMessage, isAuthError } from '../../tauri/commands.ts'
import type { AppConfig } from '../../tauri/commands.ts'

export type SyncOverlay = (data: Record<string, unknown>) => void

export function useOverlaySync(
    config: AppConfig | null,
    token: string | null,
    addLog: (msg: string) => void,
    onAuthExpired: () => Promise<void>,
): SyncOverlay {
    // Every vote pushes a poll update, so an overlay that is down would otherwise log once per vote.
    const overlayFailures = useMemo(() => createFailureStreak(addLog, 'Overlay update failed'), [addLog])
    // The logout pushes an idle overlay with the token it is dropping, and several pushes can be
    // in flight when the token is rejected; without this each of them would log out again.
    const rejectedTokenRef = useRef<string | null>(null)

    return useCallback(
        (data: Record<string, unknown>) => {
            if (!config || !token || token === rejectedTokenRef.current) return
            invoke('set_overlay_state', { token, state: data }).then(overlayFailures.succeeded, (err: unknown) => {
                if (!isAuthError(err)) {
                    overlayFailures.failed(err)
                    return
                }
                if (rejectedTokenRef.current === token) return
                rejectedTokenRef.current = token
                onAuthExpired().catch((logoutErr: unknown) => addLog(`Logout failed: ${errorMessage(logoutErr)}`))
            })
        },
        [config, token, overlayFailures, onAuthExpired, addLog],
    )
}
