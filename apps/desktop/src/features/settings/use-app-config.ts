import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { EMPTY_CONFIG, errorMessage } from '../../tauri/commands.ts'
import type { AppConfig, LoadedConfig } from '../../tauri/commands.ts'

export function useAppConfig(addLog: (msg: string) => void) {
    const [config, setConfig] = useState<AppConfig | null>(null)
    const [token, setToken] = useState<string | null>(null)
    // Timers and in-flight calls outlive the render that started them, so they read the
    // config from here instead of from the snapshot they closed over.
    const configRef = useRef<AppConfig | null>(null)

    useLayoutEffect(() => {
        configRef.current = config
    }, [config])

    useEffect(() => {
        invoke<LoadedConfig>('get_config')
            .then(({ config: cfg, warnings }) => {
                warnings.forEach(addLog)
                setConfig(cfg)
                if (cfg.auth_token) setToken(cfg.auth_token)
            })
            .catch((err) => {
                addLog(`Config load failed: ${errorMessage(err)}`)
                setConfig(EMPTY_CONFIG)
            })
    }, [addLog])

    const handleLogin = useCallback(
        async (password: string, code: string) => {
            if (!config) return
            try {
                const t = await invoke<string>('admin_login', { password, code: code || null })
                setToken(t)
                const updatedConfig = { ...config, auth_token: t }
                const warnings = await invoke<string[]>('save_config', { config: updatedConfig })
                setConfig(updatedConfig)
                addLog('Authenticated')
                warnings.forEach(addLog)
            } catch (err) {
                throw new Error(errorMessage(err), { cause: err })
            }
        },
        [config, addLog],
    )

    return { config, setConfig, token, setToken, configRef, handleLogin }
}
