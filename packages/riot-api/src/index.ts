import type {
    RiotAccountResponse,
    RiotChallengerLeague,
    RiotLeagueEntry,
    RiotMatchTimeline,
    RiotSummonerResponse,
} from '@prosbase/shared/api'

import {
    RANKED_SOLO_QUEUE_ID,
    type RegionCode,
    SUMMONER_REGIONS,
} from '@prosbase/shared/constants'
import { TimeoutError, withTimeout } from 'es-toolkit'
import { Constants } from 'twisted'

import {
    getLolApi,
    getRiotApi,
    toAccountRegionGroup,
    toRegion,
    toRegionGroup,
} from './client.ts'
import { isRiotNotFound, parseRiotResponse } from './errors.ts'
import {
    activeGameQueueSchema,
    activeGameSchema,
    matchSchema,
    type RiotActiveGame,
    type RiotMatch,
} from './schemas.ts'

export { RIOT_CONCURRENCY } from './client.ts'
export {
    isRiotNotFound,
    isRiotUnavailable,
    riotErrorStatus,
    RiotResponseError,
} from './errors.ts'
export type { RiotActiveGame, RiotMatch } from './schemas.ts'

const API_TIMEOUT = 15000

export async function getAccountByPuuid(
    puuid: string,
    region = 'euw1'
): Promise<RiotAccountResponse> {
    const api = getRiotApi()
    const { response } = await riotCall('Account.getByPUUID', () =>
        api.Account.getByPUUID(puuid, toAccountRegionGroup(region))
    )
    return response
}

export async function getAccountByRiotId(
    gameName: string,
    tagLine: string,
    region = 'euw1'
): Promise<RiotAccountResponse> {
    const api = getRiotApi()
    const { response } = await riotCall('Account.getByRiotId', () =>
        api.Account.getByRiotId(gameName, tagLine, toAccountRegionGroup(region))
    )
    return response
}

export async function getActiveRankedGame(
    puuid: string,
    region: string
): Promise<null | RiotActiveGame> {
    const api = getLolApi()
    try {
        const result = await riotCall('SpectatorV5.activeGame', () =>
            api.SpectatorV5.activeGame(puuid, toRegion(region))
        )
        if (!('response' in result)) return null
        const { gameQueueConfigId } = parseRiotResponse(
            activeGameQueueSchema,
            result.response,
            'spectator-v5'
        )
        if (gameQueueConfigId !== RANKED_SOLO_QUEUE_ID) return null
        return parseRiotResponse(
            activeGameSchema,
            result.response,
            'spectator-v5'
        )
    } catch (error) {
        if (isRiotNotFound(error)) return null
        throw error
    }
}

export async function getActiveRegion(
    puuid: string,
    region: string
): Promise<null | RegionCode> {
    const api = getRiotApi()
    const { response } = await riotCall('Account.getActiveRegion', () =>
        api.Account.getActiveRegion(
            puuid,
            Constants.Games.LOL,
            toAccountRegionGroup(region)
        )
    )
    return (
        SUMMONER_REGIONS.find(entry => entry.region === response.region)
            ?.code ?? null
    )
}

export async function getChallengerLeague(
    region: string
): Promise<RiotChallengerLeague> {
    const api = getLolApi()
    const { response } = await riotCall(
        'League.getChallengerLeaguesByQueue',
        () =>
            api.League.getChallengerLeaguesByQueue(
                Constants.Queues.RANKED_SOLO_5x5,
                toRegion(region)
            )
    )
    return response
}

export async function getGrandmasterLeague(
    region: string
): Promise<RiotChallengerLeague> {
    const api = getLolApi()
    const { response } = await riotCall(
        'League.getGrandMasterLeagueByQueue',
        () =>
            api.League.getGrandMasterLeagueByQueue(
                Constants.Queues.RANKED_SOLO_5x5,
                toRegion(region)
            )
    )
    return response
}

export async function getLeagueEntriesByPuuid(
    puuid: string,
    region: string
): Promise<RiotLeagueEntry[]> {
    const api = getLolApi()
    const { response } = await riotCall('League.byPUUID', () =>
        api.League.byPUUID(puuid, toRegion(region))
    )
    return response
}

export async function getMasterLeague(
    region: string
): Promise<RiotChallengerLeague> {
    const api = getLolApi()
    const { response } = await riotCall('League.getMasterLeagueByQueue', () =>
        api.League.getMasterLeagueByQueue(
            Constants.Queues.RANKED_SOLO_5x5,
            toRegion(region)
        )
    )
    return response
}

export async function getMatchById(
    matchId: string,
    region: string
): Promise<RiotMatch> {
    const api = getLolApi()
    const { response } = await riotCall('MatchV5.get', () =>
        api.MatchV5.get(matchId, toRegionGroup(region))
    )
    return parseRiotResponse(matchSchema, response, 'match-v5')
}

export async function getMatchIdsByPuuid(
    puuid: string,
    region: string,
    count = 20
): Promise<string[]> {
    const api = getLolApi()
    const sevenDaysAgo = Math.floor(
        (Date.now() - 7 * 24 * 60 * 60 * 1000) / 1000
    )
    const { response } = await riotCall('MatchV5.list', () =>
        // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment -- twisted types the query as a field-only DTO class it does not export
        api.MatchV5.list(puuid, toRegionGroup(region), {
            count,
            queue: RANKED_SOLO_QUEUE_ID,
            startTime: sevenDaysAgo,
        })
    )
    return response
}

export async function getMatchTimeline(
    matchId: string,
    region: string
): Promise<RiotMatchTimeline> {
    const api = getLolApi()
    const { response } = await riotCall('MatchV5.timeline', () =>
        api.MatchV5.timeline(matchId, toRegionGroup(region))
    )
    return response
}

export async function getSummonerByPuuid(
    puuid: string,
    region: string
): Promise<RiotSummonerResponse> {
    const api = getLolApi()
    const { response } = await riotCall('Summoner.getByPUUID', () =>
        api.Summoner.getByPUUID(puuid, toRegion(region))
    )
    return response
}

async function riotCall<T>(
    name: string,
    request: () => Promise<T>
): Promise<T> {
    try {
        return await withTimeout(request, API_TIMEOUT)
    } catch (error) {
        if (error instanceof TimeoutError)
            throw new TimeoutError(
                `Riot ${name} timed out after ${API_TIMEOUT} ms`
            )
        throw error
    }
}
