import type { ActiveGame } from './tauri.ts'
import type { PollOption } from './twitch-bot.ts'

export function toPollOptions(games: ActiveGame[]): PollOption[] {
    return games.slice(0, 4).map((game, i) => {
        const playerNames = game.proPlayers.map((p) => p.rosterName)
        const playerSlugs = game.proPlayers.map((p) => p.slug)
        const firstPro = game.proPlayers[0]
        return {
            index: i + 1,
            label: `${game.platformId.toUpperCase()} — ${playerNames.slice(0, 3).join(', ')}${playerNames.length > 3 ? ` +${playerNames.length - 3}` : ''}`,
            players: playerNames,
            playerSlugs,
            region: game.region,
            gameName: firstPro.gameName,
            tagLine: firstPro.tagLine,
            votes: 0,
        }
    })
}
