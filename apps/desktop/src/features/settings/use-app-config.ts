import { useCallback, useEffect, useState } from 'react'
import { commands, errorMessage, isCommandError } from '../../tauri/commands.ts'
import type { Settings } from '../../tauri/commands.ts'

// The admin token never reaches the webview: the backend keeps it and uses it for the API
// commands, so all this side knows is whether a login is kept.
export function useAppConfig(addLog: (msg: string) => void) {
    const [settings, setSettings] = useState<Settings | null>(null)
    // Without settings there is nothing to save over what the backend could not load, so a
    // failed load blocks the app with its reason until a retry succeeds.
    const [loadError, setLoadError] = useState<string | null>(null)
    const [authenticated, setAuthenticated] = useState(false)
    // The activity log is only on the dashboard; while logged out, what it would have said
    // is shown on the login screen instead.
    const [notices, setNotices] = useState<string[]>([])

    const report = useCallback(
        (messages: string[]) => {
            messages.forEach(addLog)
            setNotices((previous) => [...previous, ...messages])
        },
        [addLog],
    )

    const retryLoad = useCallback(
        () =>
            commands.getConfig().then(
                (loaded) => {
                    setLoadError(null)
                    setSettings(loaded.settings)
                    setAuthenticated(loaded.authenticated)
                    report(loaded.warnings)
                },
                (err: unknown) => {
                    addLog(`Config load failed: ${errorMessage(err)}`)
                    setLoadError(errorMessage(err))
                },
            ),
        [addLog, report],
    )

    useEffect(() => {
        void retryLoad()
    }, [retryLoad])

    // The command resolves only once the token is in the credential store, so a login that
    // could not be kept never opens the dashboard; its reason goes back to the form. An answer
    // that does not parse may still have come after the token was kept, so the backend is asked.
    const handleLogin = useCallback(
        async (password: string, code: string) => {
            let warnings: string[]
            try {
                warnings = await commands.adminLogin(password, code || null)
            } catch (err) {
                if (!isCommandError(err) && (await keptLogin(err))) {
                    setNotices([])
                    setAuthenticated(true)
                    addLog(`Authenticated, but the login answer was unexpected: ${errorMessage(err)}`)
                    return
                }
                throw new Error(errorMessage(err), { cause: err })
            }
            setNotices([])
            setAuthenticated(true)
            addLog('Authenticated')
            warnings.forEach(addLog)
        },
        [addLog],
    )

    // The token is already rejected or being dropped, so the login form shows at once and a
    // backend that fails to forget it is reported there.
    const logout = useCallback(async () => {
        setAuthenticated(false)
        try {
            report(await commands.logout())
        } catch (err) {
            report([`Logout failed: ${errorMessage(err)}`])
        }
    }, [report])

    return { settings, setSettings, loadError, retryLoad, authenticated, notices, handleLogin, logout }
}

async function keptLogin(loginError: unknown): Promise<boolean> {
    try {
        return (await commands.getConfig()).authenticated
    } catch (err) {
        throw new Error(`${errorMessage(loginError)} (the login could not be checked: ${errorMessage(err)})`, { cause: err })
    }
}
