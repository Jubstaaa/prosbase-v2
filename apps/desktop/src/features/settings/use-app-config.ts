import { useCallback, useEffect, useState } from 'react'

import type { Settings } from '../../tauri/commands.ts'

import { commands, errorMessage, isCommandError } from '../../tauri/commands.ts'

export function useAppConfig(addLog: (msg: string) => void) {
    const [settings, setSettings] = useState<null | Settings>(null)

    const [loadError, setLoadError] = useState<null | string>(null)
    const [authenticated, setAuthenticated] = useState(false)

    const [notices, setNotices] = useState<string[]>([])

    const report = useCallback(
        (messages: string[]) => {
            messages.forEach(addLog)
            setNotices(previous => [...previous, ...messages])
        },
        [addLog]
    )

    const retryLoad = useCallback(
        () =>
            commands.getConfig().then(
                loaded => {
                    setLoadError(null)
                    setSettings(loaded.settings)
                    setAuthenticated(loaded.authenticated)
                    report(loaded.warnings)
                },
                (err: unknown) => {
                    addLog(`Config load failed: ${errorMessage(err)}`)
                    setLoadError(errorMessage(err))
                }
            ),
        [addLog, report]
    )

    useEffect(() => {
        void retryLoad()
    }, [retryLoad])

    const handleLogin = useCallback(
        async (password: string, code: string) => {
            let warnings: string[]
            try {
                warnings = await commands.adminLogin(password, code || null)
            } catch (err) {
                if (!isCommandError(err) && (await keptLogin(err))) {
                    setNotices([])
                    setAuthenticated(true)
                    addLog(
                        `Authenticated, but the login answer was unexpected: ${errorMessage(err)}`
                    )
                    return
                }
                throw new Error(errorMessage(err), { cause: err })
            }
            setNotices([])
            setAuthenticated(true)
            addLog('Authenticated')
            warnings.forEach(addLog)
        },
        [addLog]
    )

    const logout = useCallback(async () => {
        setAuthenticated(false)
        try {
            report(await commands.logout())
        } catch (err) {
            report([`Logout failed: ${errorMessage(err)}`])
        }
    }, [report])

    return {
        authenticated,
        handleLogin,
        loadError,
        logout,
        notices,
        retryLoad,
        setSettings,
        settings,
    }
}

async function keptLogin(loginError: unknown): Promise<boolean> {
    try {
        return (await commands.getConfig()).authenticated
    } catch (err) {
        throw new Error(
            `${errorMessage(loginError)} (the login could not be checked: ${errorMessage(err)})`,
            { cause: err }
        )
    }
}
