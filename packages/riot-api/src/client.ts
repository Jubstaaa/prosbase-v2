import { LolApi, RiotApi, Constants } from 'twisted'
import { SUMMONER_REGIONS, type PlatformId } from '@prosbase/shared'

const { Regions, regionToRegionGroup, regionToRegionGroupForAccountAPI } = Constants

type TwistedRegion = (typeof Regions)[keyof typeof Regions]

// Keyed by every platform the site lists, so adding one to SUMMONER_REGIONS without a host
// here fails type-check. ph2 and th2 are served by the Singapore host.
const TWISTED_REGION: Record<PlatformId, TwistedRegion> = {
    br1: Regions.BRAZIL,
    eun1: Regions.EU_EAST,
    euw1: Regions.EU_WEST,
    jp1: Regions.JAPAN,
    kr: Regions.KOREA,
    la1: Regions.LAT_NORTH,
    la2: Regions.LAT_SOUTH,
    na1: Regions.AMERICA_NORTH,
    oc1: Regions.OCEANIA,
    ru: Regions.RUSSIA,
    tr1: Regions.TURKEY,
    vn2: Regions.VIETNAM,
    tw2: Regions.TAIWAN,
    sg2: Regions.SINGAPORE,
    ph2: Regions.SINGAPORE,
    th2: Regions.SINGAPORE,
    me1: Regions.MIDDLE_EAST,
}

let _lolApi: LolApi | null = null
let _riotApi: RiotApi | null = null

function getApiKey(): string {
    const key = process.env.RIOT_API_KEY
    if (!key) throw new Error('RIOT_API_KEY is not set')
    return key
}

export function getLolApi(): LolApi {
    if (!_lolApi) {
        _lolApi = new LolApi({
            key: getApiKey(),
            rateLimitRetry: true,
            rateLimitRetryAttempts: 1,
        })
    }
    return _lolApi
}

export function getRiotApi(): RiotApi {
    if (!_riotApi) {
        _riotApi = new RiotApi({ key: getApiKey() })
    }
    return _riotApi
}

// Callers pass either the site's code (EUW) or the platform id (euw1), in any case.
const REGION_BY_KEY = new Map<string, TwistedRegion>(
    SUMMONER_REGIONS.flatMap(({ code, region: platformId }) => [
        [code.toLowerCase(), TWISTED_REGION[platformId]],
        [platformId, TWISTED_REGION[platformId]],
    ]),
)

// No fallback: a region we do not know must fail here, not quietly query another server.
export function toRegion(region: string) {
    const mapped = REGION_BY_KEY.get(region.toLowerCase())
    if (!mapped) throw new Error(`Unknown Riot region "${region}"`)
    return mapped
}

export function toRegionGroup(region: string) {
    return regionToRegionGroup(toRegion(region))
}

export function toAccountRegionGroup(region: string) {
    return regionToRegionGroupForAccountAPI(toRegion(region))
}
