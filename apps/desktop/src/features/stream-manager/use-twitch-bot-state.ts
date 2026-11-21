import { type RefObject, useCallback, useState } from 'react'
import type { ActiveGame } from '../../tauri/commands.ts'
import type { BotEvent, PollState } from './twitch-bot.ts'
import type { SyncOverlay } from './use-overlay-sync.ts'

export function useTwitchBotState(addLog: (msg: string) => void, syncOverlay: SyncOverlay, activeGamesRef: RefObject<ActiveGame[]>) {
    const [connected, setConnected] = useState(false)
    const [poll, setPoll] = useState<PollState | null>(null)

    const handleBotEvent = useCallback(
        (event: BotEvent) => {
            switch (event.type) {
                case 'connected':
                    setConnected(true)
                    addLog(`Twitch connected: ${event.channel}`)
                    break
                case 'disconnected':
                    setConnected(false)
                    addLog(`Twitch disconnected: ${event.reason}`)
                    break
                case 'vote':
                    addLog(`${event.username} voted #${event.optionIndex}`)
                    break
                case 'poll-update':
                    setPoll(event.poll)
                    if (event.poll.status === 'active') {
                        syncOverlay({ mode: 'poll', poll: event.poll, activeGames: activeGamesRef.current })
                    }
                    break
                case 'poll-ended':
                    setPoll(event.poll)
                    syncOverlay({ mode: 'poll', poll: event.poll, activeGames: activeGamesRef.current })
                    break
                case 'log':
                    addLog(event.message)
                    break
            }
        },
        [addLog, syncOverlay, activeGamesRef],
    )

    return { connected, setConnected, poll, setPoll, handleBotEvent }
}
