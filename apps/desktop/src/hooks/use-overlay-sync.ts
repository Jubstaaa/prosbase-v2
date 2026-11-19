import { useCallback, useMemo } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { createFailureStreak } from '../lib/failure-streak.ts'
import type { AppConfig } from '../lib/tauri.ts'

export type SyncOverlay = (data: Record<string, unknown>) => void

export function useOverlaySync(config: AppConfig | null, token: string | null, addLog: (msg: string) => void): SyncOverlay {
    // Every vote pushes a poll update, so an overlay that is down would otherwise log once per vote.
    const overlayFailures = useMemo(() => createFailureStreak(addLog, 'Overlay update failed'), [addLog])

    return useCallback(
        (data: Record<string, unknown>) => {
            if (!config || !token) return
            invoke('set_overlay_state', { token, state: data }).then(overlayFailures.succeeded, overlayFailures.failed)
        },
        [config, token, overlayFailures],
    )
}
