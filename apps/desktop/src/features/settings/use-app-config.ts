import { useCallback, useEffect, useState } from 'react'
import { commands, EMPTY_SETTINGS, errorMessage } from '../../tauri/commands.ts'
import type { Settings } from '../../tauri/commands.ts'

// The admin token never reaches the webview: the backend keeps it and uses it for the API
// commands, so all this side knows is whether a login is kept.
export function useAppConfig(addLog: (msg: string) => void) {
    const [settings, setSettings] = useState<Settings | null>(null)
    const [authenticated, setAuthenticated] = useState(false)

    useEffect(() => {
        commands
            .getConfig()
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
                warnings = await commands.adminLogin(password, code || null)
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
            const warnings = await commands.logout()
            warnings.forEach(addLog)
        } catch (err) {
            addLog(`Logout failed: ${errorMessage(err)}`)
        }
    }, [addLog])

    return { settings, setSettings, authenticated, handleLogin, logout }
}
