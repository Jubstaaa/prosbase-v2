import { type RefObject, useCallback, useState } from 'react'

import type { ActiveGame } from '../../tauri/commands.ts'
import type { BotEvent, PollState } from './twitch-bot.ts'
import type { SyncOverlay } from './use-overlay-sync.ts'

export function useTwitchBotState(
    addLog: (msg: string) => void,
    syncOverlay: SyncOverlay,
    activeGamesRef: RefObject<ActiveGame[]>
) {
    const [connected, setConnected] = useState(false)
    const [poll, setPoll] = useState<null | PollState>(null)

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
                case 'log':
                    addLog(event.message)
                    break
                case 'poll-ended':
                    setPoll(event.poll)
                    syncOverlay({
                        activeGames: activeGamesRef.current,
                        mode: 'poll',
                        poll: event.poll,
                    })
                    break
                case 'poll-update':
                    setPoll(event.poll)
                    if (event.poll.status === 'active') {
                        syncOverlay({
                            activeGames: activeGamesRef.current,
                            mode: 'poll',
                            poll: event.poll,
                        })
                    }
                    break
                case 'vote':
                    addLog(`${event.username} voted #${event.optionIndex}`)
                    break
            }
        },
        [addLog, syncOverlay, activeGamesRef]
    )

    return { connected, handleBotEvent, poll, setConnected, setPoll }
}
