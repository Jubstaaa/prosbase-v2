import { useEffect, useRef } from 'react'
import { relaunch } from '@tauri-apps/plugin-process'
import { check } from '@tauri-apps/plugin-updater'
import { AutoUpdater, UPDATE_CHECK_INTERVAL_MS } from '../lib/updater.ts'

export function useAutoUpdater(addLog: (msg: string) => void) {
    const updaterRef = useRef<AutoUpdater | null>(null)

    useEffect(() => {
        const updater = new AutoUpdater({ check, relaunch, log: addLog })
        updaterRef.current = updater
        // AutoUpdater logs its own failures, so its calls never reject.
        void updater.checkForUpdate()
        const interval = setInterval(() => void updater.checkForUpdate(), UPDATE_CHECK_INTERVAL_MS)
        return () => clearInterval(interval)
    }, [addLog])

    return updaterRef
}
