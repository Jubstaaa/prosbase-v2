import { useCallback, useLayoutEffect, useRef, useState } from 'react'

import type { Settings as SettingsValues } from './tauri/commands.ts'

import { AppHeader, type View } from './app-header.tsx'
import { Login } from './features/login/login.tsx'
import { LoadFailed } from './features/settings/load-failed.tsx'
import { Settings } from './features/settings/settings.tsx'
import { useAppConfig } from './features/settings/use-app-config.ts'
import { Dashboard } from './features/stream-manager/dashboard.tsx'
import { useOverlaySync } from './features/stream-manager/use-overlay-sync.ts'
import { useStreamManager } from './features/stream-manager/use-stream-manager.ts'
import { useAutoUpdater } from './features/updater/use-auto-updater.ts'
import { commands, errorMessage } from './tauri/commands.ts'
import { useActivityLog } from './use-activity-log.ts'

export function App() {
    const [view, setView] = useState<View>('dashboard')
    const { addLog, logs } = useActivityLog()
    const updaterRef = useAutoUpdater(addLog)
    const {
        authenticated,
        handleLogin,
        loadError,
        logout,
        notices,
        retryLoad,
        setSettings,
        settings,
    } = useAppConfig(addLog)

    const authExpiredRef = useRef<() => Promise<void>>(async () => {})
    const onOverlayAuthExpired = useCallback(() => authExpiredRef.current(), [])
    const syncOverlay = useOverlaySync(
        authenticated,
        addLog,
        onOverlayAuthExpired
    )
    const {
        connected,
        currentGame,
        handleAuthExpired,
        handleStart,
        handleStop,
        poll,
        running,
        status,
    } = useStreamManager({
        addLog,
        authenticated,
        logout,
        settings,
        syncOverlay,
        updaterRef,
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

                throw err
            }
            setSettings(newSettings)
            setView('dashboard')
            addLog('Config saved')
            warnings.forEach(addLog)
        },
        [addLog, setSettings]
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
        return <Login notices={notices} onLogin={handleLogin} />
    }

    return (
        <div className="min-h-screen flex flex-col bg-main">
            <AppHeader
                connected={connected}
                onViewChange={setView}
                view={view}
            />
            <main className="flex-1 overflow-auto">
                {view === 'settings' ? (
                    <Settings onSave={handleSaveSettings} settings={settings} />
                ) : (
                    <Dashboard
                        currentGame={currentGame}
                        logs={logs}
                        onStart={() => {
                            void handleStart()
                        }}
                        onStop={handleStop}
                        poll={poll}
                        running={running}
                        status={status}
                    />
                )}
            </main>
        </div>
    )
}
