import type { RiotMatchResponse, RiotMatchTimeline, Region } from '@prosbase/types'
import { getRoutingRegion, RANKED_SOLO_QUEUE_ID } from '@prosbase/types'
import { fetchWithRateLimit } from '../rate-limiter.ts'

export async function getMatchIdsByPuuid(
    puuid: string,
    region: Region,
    apiKey: string,
    count = 5,
): Promise<string[]> {
    const routing = getRoutingRegion(region)
    const url = `https://${routing}.api.riotgames.com/lol/match/v5/matches/by-puuid/${puuid}/ids?queue=${RANKED_SOLO_QUEUE_ID}&count=${count}`
    const response = await fetchWithRateLimit(url, apiKey)

    if (!response.ok) {
        throw new Error(`Match IDs not found: ${puuid} (${response.status})`)
    }

    return response.json()
}

export async function getMatchById(
    matchId: string,
    region: Region,
    apiKey: string,
): Promise<RiotMatchResponse> {
    const routing = getRoutingRegion(region)
    const url = `https://${routing}.api.riotgames.com/lol/match/v5/matches/${matchId}`
    const response = await fetchWithRateLimit(url, apiKey)

    if (!response.ok) {
        throw new Error(`Match not found: ${matchId} (${response.status})`)
    }

    return response.json()
}

export async function getMatchTimeline(
    matchId: string,
    region: Region,
    apiKey: string,
): Promise<RiotMatchTimeline> {
    const routing = getRoutingRegion(region)
    const url = `https://${routing}.api.riotgames.com/lol/match/v5/matches/${matchId}/timeline`
    const response = await fetchWithRateLimit(url, apiKey)

    if (!response.ok) {
        throw new Error(`Match timeline not found: ${matchId} (${response.status})`)
    }

    return response.json()
}
