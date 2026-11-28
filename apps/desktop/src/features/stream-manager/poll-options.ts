import type { ActiveGame } from '../../tauri/commands.ts'
import type { PollOption } from './twitch-bot.ts'

const MAX_OPTIONS = 4

export function toPollOptions(games: ActiveGame[]): PollOption[] {
    return games
        .flatMap(game => {
            const [firstPro] = game.proPlayers
            return firstPro ? [{ firstPro, game }] : []
        })
        .slice(0, MAX_OPTIONS)
        .map(({ firstPro, game }, i) => {
            const playerNames = game.proPlayers.map(p => p.rosterName)
            const playerSlugs = game.proPlayers.map(p => p.slug)
            return {
                gameName: firstPro.gameName,
                index: i + 1,
                label: `${game.platformId.toUpperCase()} — ${playerNames.slice(0, 3).join(', ')}${playerNames.length > 3 ? ` +${playerNames.length - 3}` : ''}`,
                players: playerNames,
                playerSlugs,
                region: game.region,
                tagLine: firstPro.tagLine,
                votes: 0,
            }
        })
}
