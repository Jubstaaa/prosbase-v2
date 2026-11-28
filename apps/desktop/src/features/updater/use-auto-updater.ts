import { relaunch } from '@tauri-apps/plugin-process'
import { check } from '@tauri-apps/plugin-updater'
import { useEffect, useRef } from 'react'

import { AutoUpdater, UPDATE_CHECK_INTERVAL_MS } from './updater.ts'

export function useAutoUpdater(addLog: (msg: string) => void) {
    const updaterRef = useRef<AutoUpdater | null>(null)

    useEffect(() => {
        const updater = new AutoUpdater({ check, log: addLog, relaunch })
        updaterRef.current = updater

        void updater.checkForUpdate()
        const interval = setInterval(
            () => void updater.checkForUpdate(),
            UPDATE_CHECK_INTERVAL_MS
        )
        return () => {
            clearInterval(interval)
        }
    }, [addLog])

    return updaterRef
}
