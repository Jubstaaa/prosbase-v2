import { Constants } from 'twisted'
import { getLolApi, getRiotApi, toRegion, toRegionGroup, toAccountRegionGroup } from './client.ts'
import type { RiotAccountResponse, RiotSummonerResponse, RiotLeagueEntry, RiotChallengerLeague, RiotMatchResponse, RiotMatchTimeline, RiotActiveGame } from '@prosbase/types'
import { RANKED_SOLO_QUEUE_ID, SUMMONER_REGIONS } from '@prosbase/types'
import { isRiotNotFound } from './errors.ts'

export { isRiotNotFound, riotErrorStatus } from './errors.ts'

const API_TIMEOUT = 15000

// twisted calls fetch with no signal and exposes no request options, so a timeout cannot be
// handed to the request itself. Every call is raced against a timer instead, which releases
// the caller but leaves the abandoned request to end on its own.
function withTimeout<T>(promise: Promise<T>, ms = API_TIMEOUT): Promise<T> {
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`API timeout after ${ms}ms`)), ms)
        promise.then(
            (val) => { clearTimeout(timer); resolve(val) },
            (err) => { clearTimeout(timer); reject(err) },
        )
    })
}

export async function getAccountByRiotId(
    gameName: string,
    tagLine: string,
    region = 'euw1',
): Promise<RiotAccountResponse> {
    const api = getRiotApi()
    const { response } = await withTimeout(api.Account.getByRiotId(gameName, tagLine, toAccountRegionGroup(region)))
    return response as RiotAccountResponse
}

export async function getAccountByPuuid(
    puuid: string,
    region = 'euw1',
): Promise<RiotAccountResponse> {
    const api = getRiotApi()
    const { response } = await withTimeout(api.Account.getByPUUID(puuid, toAccountRegionGroup(region)))
    return response as RiotAccountResponse
}

// The region the account plays on now. summoner-v4 keeps answering on the old platform
// after a region transfer, so it cannot tell where an account moved; this endpoint can.
export async function getActiveRegion(puuid: string, region: string): Promise<string | null> {
    const api = getRiotApi()
    const { response } = await withTimeout(api.Account.getActiveRegion(puuid, Constants.Games.LOL, toAccountRegionGroup(region)))
    return SUMMONER_REGIONS.find((entry) => entry.region === response.region)?.code ?? null
}

export async function getSummonerByPuuid(
    puuid: string,
    region: string,
): Promise<RiotSummonerResponse> {
    const api = getLolApi()
    const { response } = await withTimeout(api.Summoner.getByPUUID(puuid, toRegion(region)))
    return response as unknown as RiotSummonerResponse
}

export async function getLeagueEntriesByPuuid(
    puuid: string,
    region: string,
): Promise<RiotLeagueEntry[]> {
    const api = getLolApi()
    const { response } = await withTimeout(api.League.byPUUID(puuid, toRegion(region)))
    return response as unknown as RiotLeagueEntry[]
}

export async function getChallengerLeague(
    region: string,
): Promise<RiotChallengerLeague> {
    const api = getLolApi()
    const { response } = await withTimeout(api.League.getChallengerLeaguesByQueue(
        Constants.Queues.RANKED_SOLO_5x5,
        toRegion(region),
    ))
    return response as unknown as RiotChallengerLeague
}

export async function getGrandmasterLeague(
    region: string,
): Promise<RiotChallengerLeague> {
    const api = getLolApi()
    const { response } = await withTimeout(api.League.getGrandMasterLeagueByQueue(
        Constants.Queues.RANKED_SOLO_5x5,
        toRegion(region),
    ))
    return response as unknown as RiotChallengerLeague
}

export async function getMasterLeague(
    region: string,
): Promise<RiotChallengerLeague> {
    const api = getLolApi()
    const { response } = await withTimeout(api.League.getMasterLeagueByQueue(
        Constants.Queues.RANKED_SOLO_5x5,
        toRegion(region),
    ))
    return response as unknown as RiotChallengerLeague
}

export async function getMatchIdsByPuuid(
    puuid: string,
    region: string,
    count = 20,
): Promise<string[]> {
    const api = getLolApi()
    const sevenDaysAgo = Math.floor((Date.now() - 7 * 24 * 60 * 60 * 1000) / 1000)
    const { response } = await withTimeout(api.MatchV5.list(puuid, toRegionGroup(region), {
        queue: RANKED_SOLO_QUEUE_ID,
        count,
        startTime: sevenDaysAgo,
    }))
    return response
}

export async function getMatchById(
    matchId: string,
    region: string,
): Promise<RiotMatchResponse> {
    const api = getLolApi()
    const { response } = await withTimeout(api.MatchV5.get(matchId, toRegionGroup(region)))
    return response as unknown as RiotMatchResponse
}

export async function getMatchTimeline(
    matchId: string,
    region: string,
): Promise<RiotMatchTimeline> {
    const api = getLolApi()
    const { response } = await withTimeout(api.MatchV5.timeline(matchId, toRegionGroup(region)))
    return response as unknown as RiotMatchTimeline
}

export async function getActiveGame(
    puuid: string,
    region: string,
): Promise<RiotActiveGame | null> {
    const api = getLolApi()
    try {
        const result = await withTimeout(api.SpectatorV5.activeGame(puuid, toRegion(region)))
        return 'response' in result ? result.response as unknown as RiotActiveGame : null
    } catch (error) {
        if (isRiotNotFound(error)) return null
        throw error
    }
}
