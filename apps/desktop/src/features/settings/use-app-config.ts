import { useCallback, useEffect, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { EMPTY_SETTINGS, errorMessage } from '../../tauri/commands.ts'
import type { LoadedConfig, Settings } from '../../tauri/commands.ts'

// The admin token never reaches the webview: the backend keeps it and uses it for the API
// commands, so all this side knows is whether a login is kept.
export function useAppConfig(addLog: (msg: string) => void) {
    const [settings, setSettings] = useState<Settings | null>(null)
    const [authenticated, setAuthenticated] = useState(false)

    useEffect(() => {
        invoke<LoadedConfig>('get_config')
            .then((loaded) => {
                loaded.warnings.forEach(addLog)
                setSettings(loaded.settings)
                setAuthenticated(loaded.authenticated)
            })
            .catch((err) => {
                addLog(`Config load failed: ${errorMessage(err)}`)
                setSettings(EMPTY_SETTINGS)
            })
    }, [addLog])

    // The command resolves only once the token is in the credential store, so a login that
    // could not be kept never opens the dashboard; its reason goes back to the form.
    const handleLogin = useCallback(
        async (password: string, code: string) => {
            let warnings: string[]
            try {
                warnings = await invoke<string[]>('admin_login', { password, code: code || null })
            } catch (err) {
                throw new Error(errorMessage(err), { cause: err })
            }
            setAuthenticated(true)
            addLog('Authenticated')
            warnings.forEach(addLog)
        },
        [addLog],
    )

    // The token is already rejected or being dropped, so the login form shows at once and a
    // backend that fails to forget it is only logged.
    const logout = useCallback(async () => {
        setAuthenticated(false)
        try {
            const warnings = await invoke<string[]>('logout')
            warnings.forEach(addLog)
        } catch (err) {
            addLog(`Logout failed: ${errorMessage(err)}`)
        }
    }, [addLog])

    return { settings, setSettings, authenticated, handleLogin, logout }
}
