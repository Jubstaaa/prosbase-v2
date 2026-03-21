import type { RiotAccountResponse } from '@prosbase/types'
import { getRoutingRegion } from '@prosbase/types'
import type { Region } from '@prosbase/types'
import { fetchWithRateLimit } from '../rate-limiter.ts'

export async function getAccountByRiotId(
    gameName: string,
    tagLine: string,
    apiKey: string,
    region: Region = 'euw1',
): Promise<RiotAccountResponse> {
    const routing = getRoutingRegion(region)
    const url = `https://${routing}.api.riotgames.com/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(gameName)}/${encodeURIComponent(tagLine)}`
    const response = await fetchWithRateLimit(url, apiKey)

    if (!response.ok) {
        throw new Error(`Account not found: ${gameName}#${tagLine} (${response.status})`)
    }

    return response.json()
}

export async function getAccountByPuuid(
    puuid: string,
    apiKey: string,
    region: Region = 'euw1',
): Promise<RiotAccountResponse> {
    const routing = getRoutingRegion(region)
    const url = `https://${routing}.api.riotgames.com/riot/account/v1/accounts/by-puuid/${puuid}`
    const response = await fetchWithRateLimit(url, apiKey)

    if (!response.ok) {
        throw new Error(`Account not found for puuid: ${puuid} (${response.status})`)
    }

    return response.json()
}
