import { useCallback, useState } from 'react'

export function useActivityLog() {
    const [logs, setLogs] = useState<string[]>([])

    const addLog = useCallback((msg: string) => {
        const time = new Date().toLocaleTimeString('tr-TR', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
        })
        setLogs(prev => [`[${time}] ${msg}`, ...prev].slice(0, 200))
    }, [])

    return { addLog, logs }
}
