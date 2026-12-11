import { type PlatformId, SUMMONER_REGIONS } from '@prosbase/shared/constants'
import { Constants, LolApi, RiotApi } from 'twisted'

const { Regions, regionToRegionGroup, regionToRegionGroupForAccountAPI } =
    Constants

type TwistedRegion = (typeof Regions)[keyof typeof Regions]

const TWISTED_REGION: Record<PlatformId, TwistedRegion> = {
    br1: Regions.BRAZIL,
    eun1: Regions.EU_EAST,
    euw1: Regions.EU_WEST,
    jp1: Regions.JAPAN,
    kr: Regions.KOREA,
    la1: Regions.LAT_NORTH,
    la2: Regions.LAT_SOUTH,
    me1: Regions.MIDDLE_EAST,
    na1: Regions.AMERICA_NORTH,
    oc1: Regions.OCEANIA,
    ph2: Regions.SINGAPORE,
    ru: Regions.RUSSIA,
    sg2: Regions.SINGAPORE,
    th2: Regions.SINGAPORE,
    tr1: Regions.TURKEY,
    tw2: Regions.TAIWAN,
    vn2: Regions.VIETNAM,
}
export const RIOT_CONCURRENCY = 20

let _lolApi: LolApi | null = null
let _riotApi: null | RiotApi = null

export function getLolApi(): LolApi {
    _lolApi ??= new LolApi({
        concurrency: RIOT_CONCURRENCY,
        key: getApiKey(),
        rateLimitRetry: true,
        rateLimitRetryAttempts: 1,
    })
    return _lolApi
}

export function getRiotApi(): RiotApi {
    _riotApi ??= new RiotApi({
        concurrency: RIOT_CONCURRENCY,
        key: getApiKey(),
    })
    return _riotApi
}

function getApiKey(): string {
    const key = process.env.RIOT_API_KEY
    if (!key) throw new Error('RIOT_API_KEY is not set')
    return key
}

const REGION_BY_KEY = new Map<string, TwistedRegion>(
    SUMMONER_REGIONS.flatMap(({ code, region: platformId }) => [
        [code.toLowerCase(), TWISTED_REGION[platformId]],
        [platformId, TWISTED_REGION[platformId]],
    ])
)

export function toAccountRegionGroup(
    region: string
): ReturnType<typeof regionToRegionGroupForAccountAPI> {
    return regionToRegionGroupForAccountAPI(toRegion(region))
}

export function toRegion(region: string): TwistedRegion {
    const mapped = REGION_BY_KEY.get(region.toLowerCase())
    if (!mapped) throw new Error(`Unknown Riot region "${region}"`)
    return mapped
}

export function toRegionGroup(
    region: string
): ReturnType<typeof regionToRegionGroup> {
    return regionToRegionGroup(toRegion(region))
}
