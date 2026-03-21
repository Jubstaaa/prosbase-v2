import type { RiotLeagueEntry, RiotChallengerLeague } from '@prosbase/types'
import { fetchWithRateLimit } from '../rate-limiter.ts'

export async function getLeagueEntriesByPuuid(
    puuid: string,
    region: string,
    apiKey: string,
): Promise<RiotLeagueEntry[]> {
    const url = `https://${region}.api.riotgames.com/lol/league/v4/entries/by-puuid/${puuid}`
    const response = await fetchWithRateLimit(url, apiKey)

    if (!response.ok) {
        throw new Error(`League entries not found: ${puuid} (${response.status})`)
    }

    return response.json()
}

export async function getChallengerLeague(
    region: string,
    apiKey: string,
    queue = 'RANKED_SOLO_5x5',
): Promise<RiotChallengerLeague> {
    const url = `https://${region}.api.riotgames.com/lol/league/v4/challengerleagues/by-queue/${queue}`
    const response = await fetchWithRateLimit(url, apiKey)

    if (!response.ok) {
        throw new Error(`Challenger league not found: ${region} (${response.status})`)
    }

    return response.json()
}

export async function getGrandmasterLeague(
    region: string,
    apiKey: string,
    queue = 'RANKED_SOLO_5x5',
): Promise<RiotChallengerLeague> {
    const url = `https://${region}.api.riotgames.com/lol/league/v4/grandmasterleagues/by-queue/${queue}`
    const response = await fetchWithRateLimit(url, apiKey)

    if (!response.ok) {
        throw new Error(`Grandmaster league not found: ${region} (${response.status})`)
    }

    return response.json()
}

export async function getMasterLeague(
    region: string,
    apiKey: string,
    queue = 'RANKED_SOLO_5x5',
): Promise<RiotChallengerLeague> {
    const url = `https://${region}.api.riotgames.com/lol/league/v4/masterleagues/by-queue/${queue}`
    const response = await fetchWithRateLimit(url, apiKey)

    if (!response.ok) {
        throw new Error(`Master league not found: ${region} (${response.status})`)
    }

    return response.json()
}

export async function getSummonerBySummonerId(
    summonerId: string,
    region: string,
    apiKey: string,
): Promise<{ puuid: string; profileIconId: number; summonerLevel: number }> {
    const url = `https://${region}.api.riotgames.com/lol/summoner/v4/summoners/${summonerId}`
    const response = await fetchWithRateLimit(url, apiKey)

    if (!response.ok) {
        throw new Error(`Summoner not found: ${summonerId} (${response.status})`)
    }

    return response.json()
}
