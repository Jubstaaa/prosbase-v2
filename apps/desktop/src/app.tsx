import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { Login } from './features/login/login.tsx'
import { LoadFailed } from './features/settings/load-failed.tsx'
import { Settings } from './features/settings/settings.tsx'
import { Dashboard } from './features/stream-manager/dashboard.tsx'
import { AppHeader, type View } from './app-header.tsx'
import { useActivityLog } from './use-activity-log.ts'
import { useAutoUpdater } from './features/updater/use-auto-updater.ts'
import { useAppConfig } from './features/settings/use-app-config.ts'
import { useOverlaySync } from './features/stream-manager/use-overlay-sync.ts'
import { useStreamManager } from './features/stream-manager/use-stream-manager.ts'

import { commands, errorMessage } from './tauri/commands.ts'
import type { Settings as SettingsValues } from './tauri/commands.ts'

export function App() {
    const [view, setView] = useState<View>('dashboard')
    const { logs, addLog } = useActivityLog()
    const updaterRef = useAutoUpdater(addLog)
    const { settings, setSettings, loadError, retryLoad, authenticated, notices, handleLogin, logout } = useAppConfig(addLog)
    // The stream manager pushes the overlay, and an overlay push that is refused has to run the
    // stream manager's logout; the ref lets the overlay sync be created first.
    const authExpiredRef = useRef<() => Promise<void>>(async () => {})
    const onOverlayAuthExpired = useCallback(() => authExpiredRef.current(), [])
    const syncOverlay = useOverlaySync(authenticated, addLog, onOverlayAuthExpired)
    const { running, connected, poll, status, currentGame, handleStart, handleStop, handleAuthExpired } = useStreamManager({
        settings,
        authenticated,
        logout,
        updaterRef,
        addLog,
        syncOverlay,
    })

    useLayoutEffect(() => {
        authExpiredRef.current = handleAuthExpired
    }, [handleAuthExpired])

    const handleSaveSettings = useCallback(
        async (newSettings: SettingsValues) => {
            let warnings: string[]
            try {
                warnings = await commands.saveConfig(newSettings)
            } catch (err) {
                addLog(`Config save failed: ${errorMessage(err)}`)
                // Settings stays open with what was typed and shows the failure there too.
                throw err
            }
            setSettings(newSettings)
            setView('dashboard')
            addLog('Config saved')
            warnings.forEach(addLog)
        },
        [addLog, setSettings],
    )

    if (loadError !== null && !settings) {
        return <LoadFailed message={loadError} onRetry={retryLoad} />
    }

    if (!settings) {
        return (
            <div className="flex items-center justify-center h-screen bg-main">
                <div className="w-5 h-5 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
            </div>
        )
    }

    if (!authenticated) {
        return <Login onLogin={handleLogin} notices={notices} />
    }

    return (
        <div className="min-h-screen flex flex-col bg-main">
            <AppHeader connected={connected} view={view} onViewChange={setView} />
            <main className="flex-1 overflow-auto">
                {view === 'settings' ? (
                    <Settings settings={settings} onSave={handleSaveSettings} />
                ) : (
                    <Dashboard
                        running={running}
                        status={status}
                        poll={poll}
                        currentGame={currentGame}
                        logs={logs}
                        onStart={handleStart}
                        onStop={handleStop}
                    />
                )}
            </main>
        </div>
    )
}
