import type { RiotActiveGame } from '@prosbase/types'
import { fetchWithRateLimit } from '../rate-limiter.ts'

export async function getActiveGame(
    puuid: string,
    region: string,
    apiKey: string,
): Promise<RiotActiveGame | null> {
    const url = `https://${region}.api.riotgames.com/lol/spectator/v5/active-games/by-summoner/${puuid}`
    const response = await fetchWithRateLimit(url, apiKey)

    if (response.status === 404) {
        return null
    }

    if (!response.ok) {
        throw new Error(`Spectator error: ${puuid} (${response.status})`)
    }

    return response.json()
}
