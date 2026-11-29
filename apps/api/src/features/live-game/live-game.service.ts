import { db, loadNationalities, players, summoners } from '@prosbase/db'
import {
    getAccountByRiotId,
    getActiveRankedGame,
    isRiotNotFound,
    isRiotUnavailable,
    RiotResponseError,
} from '@prosbase/riot-api'
import { and, eq, inArray, isNull } from 'drizzle-orm'

import { playerSlugIs } from '../../domain/player-slug.ts'
import { NotFoundError, UpstreamError } from '../../lib/errors.ts'

type LookupContext = Record<string, string>

export async function checkLiveGame(
    region: string,
    gameName: string,
    tagLine: string
) {
    const context = { gameName, region, tagLine }
    const account = await getAccountByRiotId(gameName, tagLine, region).catch(
        (error: unknown) => {
            if (isRiotNotFound(error))
                throw new NotFoundError('Summoner not found', { cause: error })
            return whenRiotIsDown(context)(error)
        }
    )

    return loadLiveGame(account.puuid, region, context)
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

async function checkPlayerLiveGame(playerId: number) {
    const accounts = await db
        .select({ puuid: summoners.id, region: summoners.region })
        .from(summoners)
        .where(eq(summoners.playerId, playerId))

    const results = await Promise.allSettled(
        accounts.map(account => loadLiveGame(account.puuid, account.region))
    )

    for (const result of results) {
        if (result.status === 'fulfilled' && result.value) return result.value
    }

    const failure = results.find(result => result.status === 'rejected')
    if (failure) throw failure.reason

    return null
}

async function loadLiveGame(
    puuid: string,
    region: string,
    context: LookupContext = { puuid, region }
) {
    const activeGame = await getActiveRankedGame(puuid, region).catch(
        whenRiotIsDown(context)
    )
    if (!activeGame) return null

    const puuids = activeGame.participants.flatMap(p =>
        p.puuid ? [p.puuid] : []
    )
    const knownSummoners = await db
        .select({
            player: {
                id: players.id,
                photo: players.photo,
                role: players.role,
                rosterName: players.rosterName,
                slug: players.slug,
            },
            summoner: {
                gameName: summoners.gameName,
                id: summoners.id,
                leaguePoints: summoners.leaguePoints,
                losses: summoners.losses,
                playerId: summoners.playerId,
                rank: summoners.rank,
                region: summoners.region,
                tagLine: summoners.tagLine,
                wins: summoners.wins,
            },
        })
        .from(summoners)
        .leftJoin(
            players,
            and(eq(summoners.playerId, players.id), isNull(players.deathdate))
        )
        .where(inArray(summoners.id, puuids))
    const summonerMap = new Map(
        knownSummoners.map(row => [row.summoner.id, row])
    )

    const playerIds = knownSummoners.flatMap(row =>
        row.player ? [row.player.id] : []
    )
    const nationalitiesByPlayer = await loadNationalities(db, playerIds)

    const participants = activeGame.participants.map(p => {
        const known = p.puuid ? summonerMap.get(p.puuid) : undefined
        return {
            ...p,
            player: known?.player
                ? {
                      ...known.player,
                      nationalities:
                          nationalitiesByPlayer.get(known.player.id) ?? [],
                  }
                : null,
            summoner: known?.summoner ?? null,
        }
    })

    return {
        ...activeGame,
        participants,
    }
}

function whenRiotIsDown(context: LookupContext) {
    return (error: unknown): never => {
        if (error instanceof RiotResponseError) {
            throw new UpstreamError(
                'Riot answered in an unexpected shape, try again',
                {
                    cause: error,
                    context: { ...context, endpoint: error.endpoint },
                    logMessage: error.message,
                }
            )
        }
        if (!isRiotUnavailable(error)) throw error
        throw new UpstreamError('Riot did not answer, try again', {
            cause: error,
            context,
            log: 'warn',
            logMessage: 'Riot did not answer',
        })
    }
}
