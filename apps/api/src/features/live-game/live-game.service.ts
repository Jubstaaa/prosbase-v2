import { db, summoners, players, playerNationalities } from '@prosbase/db'
import { eq, and, isNull, inArray } from 'drizzle-orm'
import { getActiveGame, getAccountByRiotId, isRiotNotFound, isRiotUnavailable } from '@prosbase/riot-api'
import { RANKED_SOLO_QUEUE_ID } from '@prosbase/shared'
import { NotFoundError, UpstreamError } from '../../lib/errors.ts'
import { playerSlugIs } from '../../lib/player-slug.ts'

type LookupContext = Record<string, string>

// Riot not answering is an outage on its side, not a fault here: a 502 the client can retry,
// logged at warn with the lookup it interrupted. Any other failure is left as it is.
function whenRiotIsDown(context: LookupContext) {
    return (error: unknown): never => {
        if (!isRiotUnavailable(error)) throw error
        throw new UpstreamError('Riot did not answer, try again', { cause: error, context, log: 'warn', logMessage: 'Riot did not answer' })
    }
}

async function loadLiveGame(puuid: string, region: string, context: LookupContext = { region, puuid }) {
    const activeGame = await getActiveGame(puuid, region).catch(whenRiotIsDown(context))
    if (!activeGame) return null
    if (activeGame.gameQueueConfigId !== RANKED_SOLO_QUEUE_ID) return null

    const puuids = activeGame.participants.map((p) => p.puuid)
    const knownSummoners = await db
        .select({
            summoner: {
                id: summoners.id,
                gameName: summoners.gameName,
                tagLine: summoners.tagLine,
                region: summoners.region,
                rank: summoners.rank,
                leaguePoints: summoners.leaguePoints,
                wins: summoners.wins,
                losses: summoners.losses,
                playerId: summoners.playerId,
            },
            player: {
                id: players.id,
                rosterName: players.rosterName,
                slug: players.slug,
                photo: players.photo,
                role: players.role,
            },
        })
        .from(summoners)
        .leftJoin(players, and(eq(summoners.playerId, players.id), isNull(players.deathdate)))
        .where(inArray(summoners.id, puuids))
    const summonerMap = new Map(knownSummoners.map((row) => [row.summoner.id, row]))

    const playerIds = knownSummoners.flatMap((row) => (row.player ? [row.player.id] : []))
    const nationalityRows =
        playerIds.length > 0
            ? await db
                  .select({ playerId: playerNationalities.playerId, code: playerNationalities.countryCode })
                  .from(playerNationalities)
                  .where(inArray(playerNationalities.playerId, playerIds))
            : []
    const nationalitiesByPlayer = Map.groupBy(nationalityRows, (row) => row.playerId)

    const participants = activeGame.participants.map((p) => {
        const known = summonerMap.get(p.puuid)
        return {
            ...p,
            summoner: known?.summoner ?? null,
            player: known?.player
                ? { ...known.player, nationalities: (nationalitiesByPlayer.get(known.player.id) ?? []).map(({ code }) => ({ code })) }
                : null,
        }
    })

    return {
        ...activeGame,
        participants,
    }
}

export async function checkLiveGame(region: string, gameName: string, tagLine: string) {
    const context = { region, gameName, tagLine }
    const account = await getAccountByRiotId(gameName, tagLine, region).catch((error: unknown) => {
        if (isRiotNotFound(error)) throw new NotFoundError('Summoner not found', { cause: error })
        return whenRiotIsDown(context)(error)
    })

    return loadLiveGame(account.puuid, region, context)
}

async function checkPlayerLiveGame(playerId: number) {
    const accounts = await db
        .select({ puuid: summoners.id, region: summoners.region })
        .from(summoners)
        .where(eq(summoners.playerId, playerId))

    const results = await Promise.allSettled(accounts.map((account) => loadLiveGame(account.puuid, account.region)))

    for (const result of results) {
        if (result.status === 'fulfilled' && result.value) return result.value
    }

    // One account failing must not hide a game found on another, but with no game found a
    // failure is not "not in game": it surfaces so it is never cached as such.
    const failure = results.find((result) => result.status === 'rejected')
    if (failure) throw failure.reason

    return null
}

export async function checkPlayerLiveGameBySlug(slug: string) {
    const [player] = await db
        .select({ id: players.id })
        .from(players)
        .where(and(playerSlugIs(slug), isNull(players.deathdate)))
        .limit(1)

    if (!player) return null

    return checkPlayerLiveGame(player.id)
}
