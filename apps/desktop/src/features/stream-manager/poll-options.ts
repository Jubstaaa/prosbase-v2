import type { ActiveGame } from '../../tauri/commands.ts'
import type { PollOption } from './twitch-bot.ts'

const MAX_OPTIONS = 4

// A game is spectated through its first pro's Riot ID, so a game without one cannot be offered.
export function toPollOptions(games: ActiveGame[]): PollOption[] {
    return games
        .flatMap((game) => {
            const [firstPro] = game.proPlayers
            return firstPro ? [{ game, firstPro }] : []
        })
        .slice(0, MAX_OPTIONS)
        .map(({ game, firstPro }, i) => {
            const playerNames = game.proPlayers.map((p) => p.rosterName)
            const playerSlugs = game.proPlayers.map((p) => p.slug)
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
