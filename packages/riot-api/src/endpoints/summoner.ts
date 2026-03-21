import type { RiotSummonerResponse } from '@prosbase/types'
import { fetchWithRateLimit } from '../rate-limiter.ts'

export async function getSummonerByPuuid(
    puuid: string,
    region: string,
    apiKey: string,
): Promise<RiotSummonerResponse> {
    const url = `https://${region}.api.riotgames.com/lol/summoner/v4/summoners/by-puuid/${puuid}`
    const response = await fetchWithRateLimit(url, apiKey)

    if (!response.ok) {
        throw new Error(`Summoner not found: ${puuid} (${response.status})`)
    }

    return response.json()
}
